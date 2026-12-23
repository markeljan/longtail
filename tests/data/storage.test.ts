import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  parseOnchainCategories,
  parseOhlcvResponse,
  parsePoolListToTokenRecords,
  parsePoolToTokenRecord,
  parseSolMarketChart,
  parseTokenHoldersChart,
  parseTokenInfoResponse,
  parseTokenTopTraders,
  RawOhlcvResponseSchema,
  RawPoolListResponseSchema,
  RawSinglePoolResponseSchema,
  RawTokenInfoResponseSchema,
} from "@/lib/coingecko";
import type { ScoredTokenOutcome, TokenSnapshotPoint } from "@/lib/contracts";
import { createSqliteStorage } from "@/lib/storage";
import categories from "../../fixtures/coingecko/cg-onchain-categories.json";
import solChart from "../../fixtures/coingecko/cg-sol-market-chart.json";
import holdersChart7d from "../../fixtures/coingecko/cg-token-holders-chart-7d.json";
import holdersChart30d from "../../fixtures/coingecko/cg-token-holders-chart.json";
import topTraders from "../../fixtures/coingecko/cg-token-top-traders.json";
import topHolders from "../../fixtures/coingecko/cg-top-holders-pnl.json";
import { runSync, selectEnrichmentSample } from "../../scripts/sync";

const FIXTURES_DIR = path.resolve(process.cwd(), "fixtures", "coingecko");

describe("overhaul storage", () => {
  test("round-trips recorded holder charts and top traders independently", async () => {
    const storage = createSqliteStorage(":memory:");
    const address = holdersChart30d.meta.token.address;
    const points30d = parseTokenHoldersChart(holdersChart30d);
    const points7d = parseTokenHoldersChart(holdersChart7d);
    const traders = parseTokenTopTraders(topTraders);
    const fetchedAt = topHolders.data.attributes.last_updated_at;

    try {
      expect(await storage.getTokenHoldersChart(address, "30")).toBeNull();
      expect(await storage.getTokenTopTraders(address)).toBeNull();
      await storage.upsertTokenHoldersChart(address, "30", points30d, fetchedAt);
      await storage.upsertTokenHoldersChart(address, "7", points7d, fetchedAt);
      await storage.upsertTokenTopTraders(address, traders, fetchedAt);
      expect(await storage.getTokenHoldersChart(address, "30")).toEqual({ points: points30d, fetchedAt });
      expect(await storage.getTokenHoldersChart(address, "7")).toEqual({ points: points7d, fetchedAt });
      expect(await storage.getTokenTopTraders(address)).toEqual({ traders, fetchedAt });

      const older = points30d[0].timestampIso;
      await storage.upsertTokenHoldersChart(address, "30", points30d.slice(0, 1), older);
      await storage.upsertTokenTopTraders(address, traders.slice(0, 1), older);
      expect(await storage.getTokenHoldersChart(address, "30")).toEqual({ points: points30d, fetchedAt });
      expect(await storage.getTokenTopTraders(address)).toEqual({ traders, fetchedAt });
    } finally {
      await storage.close();
    }
  });

  test("fixture sync persists new data and ranks literal case-insensitive token search matches", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "longtail-overhaul-sync-"));
    const dbPath = path.join(tmpDir, "sync.db");
    const storage = createSqliteStorage(dbPath);

    try {
      const summary = await runSync({ fromFixtures: true, rescoreOnly: false, dbPath });
      expect(summary.status).toBe("success");
      const chartJson = await storage.getMetadata("sol_market_chart_30d");
      expect(JSON.parse(chartJson!)).toMatchObject({
        points: parseSolMarketChart(solChart)?.points,
        returnPct30d: parseSolMarketChart(solChart)?.returnPct30d,
      });
      const categoriesJson = await storage.getMetadata("onchain_categories");
      expect(JSON.parse(categoriesJson!)).toEqual(parseOnchainCategories(categories));
      const address = holdersChart30d.meta.token.address;
      expect((await storage.getTokenHoldersChart(address, "30"))?.points).toEqual(parseTokenHoldersChart(holdersChart30d));
      expect((await storage.getTokenTopTraders(address))?.traders).toEqual(parseTokenTopTraders(topTraders));

      const token = (await storage.searchTokens("CLAUDIA"))[0];
      expect(token.symbol.toLowerCase()).toContain("claudia");
      const casing = await storage.searchTokens(token.tokenAddress.toLowerCase());
      expect(casing.map((entry) => entry.tokenAddress)).toContain(token.tokenAddress);
      const name = await storage.searchTokens(token.name.toUpperCase());
      expect(name.map((entry) => entry.tokenAddress)).toContain(token.tokenAddress);
      expect(await storage.searchTokens("%_%")).toEqual([]);
      const results = await storage.searchTokens("pump");
      expect(results).toHaveLength(10);
      expect(results).toEqual([...results].sort((a, b) => b.score - a.score || b.reserveUsd - a.reserveUsd));
      expect(await storage.searchTokens("pump", 1)).toEqual(results.slice(0, 1));
    } finally {
      await storage.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("small enrichment samples prioritize both global volume and reserve", () => {
    const snapshotAt = topHolders.data.attributes.last_updated_at;
    const rawPools = RawPoolListResponseSchema.parse(readFixture("gt-dex-pump-fun-pools.json"));
    const otherPools = RawPoolListResponseSchema.parse(readFixture("gt-dex-pumpswap-pools.json"));
    const opts = { dataSource: "geckoterminal-public", snapshotAt } as const;
    const tokens = [
      ...parsePoolListToTokenRecords(rawPools, opts),
      ...parsePoolListToTokenRecords(otherPools, opts),
    ];
    const byVolume = [...tokens].sort((a, b) => b.volume24hUsd - a.volume24hUsd || b.reserveUsd - a.reserveUsd);
    const byReserve = [...tokens].sort((a, b) => b.reserveUsd - a.reserveUsd || b.volume24hUsd - a.volume24hUsd);
    const picked = selectEnrichmentSample(tokens, 2);
    expect(picked).toHaveLength(2);
    expect(picked[0]).toBe(byVolume[0]);
    expect(picked).toContain(byReserve[0]);
  });
});

function readFixture(fileName: string): unknown {
  return JSON.parse(
    fs.readFileSync(path.join(FIXTURES_DIR, fileName), "utf8"),
  ) as unknown;
}

describe("storage/sqlite", () => {
  test("persists tokens, idempotent snapshots, OHLCV, outcomes, sync_runs, metadata, and cache across Bun and Node", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "launchpad-storage-"));
    const dbPath = path.join(tmpDir, "nested", "test-survival.db");

    try {
      const storage = createSqliteStorage(dbPath);
      await storage.init();

      const rawPool = RawSinglePoolResponseSchema.parse(
        readFixture("gt-pool-graduated-pumpswap.json"),
      );
      const claudiaInfo = parseTokenInfoResponse(
        RawTokenInfoResponseSchema.parse(
          readFixture("gt-token-info-graduated.json"),
        ),
      );
      const claudiaRecord = parsePoolToTokenRecord(
        rawPool.data,
        rawPool.included,
        {
          dataSource: "geckoterminal-public",
          snapshotAt: "2026-12-01T23:00:00Z",
          securityAndHolders: claudiaInfo,
        },
      );
      expect(claudiaRecord).not.toBeNull();
      const token = claudiaRecord!;

      await storage.upsertTokenPools([token]);

      // Re-upserting with null securityAndHolders preserves previously enriched info.
      await storage.upsertTokenPools([{ ...token, securityAndHolders: null }]);
      const fetchedToken = await storage.getTokenPool(token.tokenAddress);
      expect(fetchedToken?.securityAndHolders?.holdersCount).toBe(18063);
      expect(fetchedToken?.lockedLiquidityPct).toBe(100);

      // Snapshots are idempotent on (tokenAddress, capturedAt).
      const snap1: TokenSnapshotPoint = {
        tokenAddress: token.tokenAddress,
        poolAddress: token.poolAddress,
        capturedAt: "2026-12-01T23:00:00Z",
        priceUsd: token.priceUsd,
        fdvUsd: token.fdvUsd,
        marketCapUsd: token.marketCapUsd,
        reserveUsd: token.reserveUsd,
        volume24hUsd: token.volume24hUsd,
        txBuys24h: token.txBuys24h,
        txSells24h: token.txSells24h,
        uniqueTraders24h: token.uniqueTraders24h,
      };
      await storage.insertSnapshots([snap1, snap1]);
      await storage.insertSnapshots([
        { ...snap1, capturedAt: "2026-12-02T00:00:00Z", reserveUsd: 560000 },
      ]);
      const snapshots = await storage.getSnapshots(token.tokenAddress);
      expect(snapshots).toHaveLength(2);
      expect(snapshots[1]?.reserveUsd).toBe(560000);

      // OHLCV candles upsert and read back sorted ascending.
      const candles = parseOhlcvResponse(
        RawOhlcvResponseSchema.parse(
          readFixture("gt-ohlcv-day-graduated.json"),
        ),
      );
      await storage.upsertOhlcvCandles(token.poolAddress, "day", candles);
      await storage.upsertOhlcvCandles(token.poolAddress, "day", candles);
      const storedCandles = await storage.getOhlcvCandles(
        token.poolAddress,
        "day",
      );
      expect(storedCandles).toHaveLength(56);
      expect(storedCandles[0]?.timestampSec).toBe(1791331200);

      // Per-pool candle counts (used to gate the headline top survivor).
      const dayCounts = await storage.countOhlcvCandlesByPool("day");
      expect(dayCounts.get(token.poolAddress)).toBe(56);
      const hourCounts = await storage.countOhlcvCandlesByPool("hour");
      expect(hourCounts.has(token.poolAddress)).toBe(false);

      // Scored outcomes preserve nullable survival booleans cleanly.
      const outcome: ScoredTokenOutcome = {
        tokenAddress: token.tokenAddress,
        poolAddress: token.poolAddress,
        launchpadSlug: token.launchpadSlug,
        cohortDay: "2026-10-07",
        cohortWeek: "2026-10-05",
        ageDays: 55.9,
        outcomeClass: "thriving",
        score: 91.5,
        components: [
          {
            key: "liquidity",
            label: "Liquidity Depth",
            rawValueLabel: "$555.0k",
            available: true,
            baseWeight: 0.25,
            effectiveWeight: 0.25,
            subScore: 95,
            weightedContribution: 23.75,
          },
        ],
        reweighted: false,
        peakPriceUsd: 0.02393,
        launchPriceUsd: 0.000049,
        athDrawdownPct: -45.3,
        returnSinceLaunchPct: 26400,
        peakValuationUsd: 23930000,
        survived1d: true,
        survived7d: true,
        survived30d: null,
        estimatedDaysToDeath: null,
        hitMcap100k: true,
        hitMcap1m: true,
        hitMcap10m: true,
        scoredAt: "2026-12-01T23:00:00Z",
      };
      await storage.upsertScoredOutcomes([outcome]);

      const withOutcome = await storage.getTokenWithOutcome(token.tokenAddress);
      expect(withOutcome?.outcome.score).toBeCloseTo(91.5);
      expect(withOutcome?.outcome.survived1d).toBe(true);
      expect(withOutcome?.outcome.survived30d).toBeNull();

      const filtered = await storage.listTokensWithOutcomes({
        launchpadSlug: "pumpswap",
        outcomeClass: "thriving",
        cohortWeek: "2026-10-05",
        limit: 10,
        offset: 0,
      });
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.symbol).toBe("CLAUDIA");

      const emptyFilter = await storage.listTokensWithOutcomes({
        launchpadSlug: "pump-fun",
      });
      expect(emptyFilter).toHaveLength(0);

      // Sync runs, metadata, and API cache.
      await storage.recordSyncRun({
        startedAt: "2026-12-01T23:00:00Z",
        finishedAt: "2026-12-01T23:01:00Z",
        tier: "public",
        status: "success",
        tokensSynced: 1,
        ohlcvPoolsSynced: 1,
        tokenInfosSynced: 1,
        launchpadsCovered: ["pumpswap"],
        solPriceUsd: 72.23,
        notes: "unit test sync",
      });
      const latestRun = await storage.getLatestSyncRun();
      expect(latestRun?.solPriceUsd).toBe(72.23);
      expect(latestRun?.launchpadsCovered).toEqual(["pumpswap"]);
      expect(await storage.listRecentSyncRuns(5)).toHaveLength(1);
      await storage.recordSyncRun({
        ...latestRun!,
        id: undefined,
        startedAt: "2026-12-02T23:00:00Z",
        finishedAt: "2026-12-02T23:01:00Z",
        status: "error",
        tokensSynced: 0,
        ohlcvPoolsSynced: 0,
        tokenInfosSynced: 0,
        notes: "failed sync",
      });
      expect((await storage.getLatestSyncRun())?.status).toBe("error");
      expect((await storage.getLatestSyncRun(true))?.finishedAt).toBe("2026-12-01T23:01:00Z");

      await storage.setMetadata("sol_price_usd", "72.23");
      expect(await storage.getMetadata("sol_price_usd")).toBe("72.23");
      expect(await storage.getMetadata("missing_key")).toBeNull();

      await storage.setCacheEntry(
        "test:key",
        JSON.stringify({ ok: true }),
        "2026-12-01T23:00:00Z",
        "2026-12-01T23:05:00Z",
      );
      const cacheEntry = await storage.getCacheEntry("test:key");
      expect(cacheEntry?.payloadJson).toBe('{"ok":true}');

      await storage.close();

      // Verify the exact SQLite DB written under Bun is readable from Node.js node:sqlite.
      const nodeOutput = execFileSync(
        "node",
        [
          "-e",
          `const { DatabaseSync } = require("node:sqlite");
           const db = new DatabaseSync(process.argv[1], { readOnly: true });
           const row = db.prepare("SELECT t.symbol, o.outcome_class, o.survived_30d FROM tokens t JOIN scored_outcomes o ON t.token_address = o.token_address").get();
           console.log(JSON.stringify(row));
           db.close();`,
          dbPath,
        ],
        { encoding: "utf8" },
      ).trim();

      expect(JSON.parse(nodeOutput)).toEqual({
        symbol: "CLAUDIA",
        outcome_class: "thriving",
        survived_30d: null,
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("runSync supports --from-fixtures and --rescore-only idempotently", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "launchpad-sync-"));
    const dbPath = path.join(tmpDir, "sync-test.db");

    try {
      const firstRun = await runSync({
        fromFixtures: true,
        rescoreOnly: false,
        limitLaunchpads: 4,
        dbPath,
      });
      expect(firstRun.status).toBe("success");
      expect(firstRun.tokensSynced).toBeGreaterThan(50);
      expect(firstRun.ohlcvPoolsSynced).toBeGreaterThan(0);
      expect(firstRun.solPriceUsd).toBe(72.23);

      const rescoreRun = await runSync({
        fromFixtures: false,
        rescoreOnly: true,
        dbPath,
      });
      expect(rescoreRun.status).toBe("success");
      expect(rescoreRun.tokensSynced).toBe(firstRun.tokensSynced);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
