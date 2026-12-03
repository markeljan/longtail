import { describe, expect, test } from "bun:test";

import type { TokenWithOutcome } from "../../src/lib/contracts";
import {
  buildCopycatSwarms,
  buildLaunchpadTrenchRows,
  buildTrenchDaySummary,
  classifyTrenchTokens,
  normalizeTickerSymbol,
  scoreTokenOutcome,
} from "../../src/lib/scoring";
import { loadPoolListFixture } from "./fixture-loader";

const AS_OF = "2026-12-01T18:00:00.000Z";

function loadFixtureTokens(): TokenWithOutcome[] {
  const files = [
    "gt-dex-pumpswap-pools.json",
    "gt-dex-pump-fun-pools.json",
    "gt-dex-raydium-launchlab-pools.json",
    "gt-dex-letsbonk-fun-pools.json",
    "gt-dex-bags-fm-pools.json",
    "gt-dex-boop-fun-pools.json",
  ];

  const byAddr = new Map<string, TokenWithOutcome>();
  for (const filename of files) {
    const records = loadPoolListFixture(filename, AS_OF);
    for (const pool of records) {
      if (byAddr.has(pool.tokenAddress)) continue;
      const outcome = scoreTokenOutcome(pool, [], AS_OF);
      byAddr.set(pool.tokenAddress, { ...pool, outcome });
    }
  }
  return [...byAddr.values()];
}

const REAL_TOKENS = loadFixtureTokens();

describe("Trench Forensic Classifier (real CoinGecko/GeckoTerminal fixtures)", () => {
  test("normalizeTickerSymbol strips $ prefixes and punctuation consistently", () => {
    expect(normalizeTickerSymbol("$SFC")).toBe("SFC");
    expect(normalizeTickerSymbol("  w hpd! ")).toBe("WHPD");
    expect(normalizeTickerSymbol("$$Buffett-Inu")).toBe("BUFFETTINU");
  });

  test("classifies every real token deterministically with exact 5-bucket sum and 24 hourly buckets", () => {
    const first = classifyTrenchTokens(REAL_TOKENS, AS_OF);
    const second = classifyTrenchTokens(REAL_TOKENS, AS_OF);

    expect(first).toHaveLength(REAL_TOKENS.length);
    expect(first).toEqual(second);

    const summary = buildTrenchDaySummary(first, {
      scopeLabel: "All Solana Trenches",
      asOfIso: AS_OF,
    });

    const bucketSum =
      summary.counts.survivor +
      summary.counts.rug +
      summary.counts.copycat +
      summary.counts.dead +
      summary.counts.zombie;
    expect(bucketSum).toBe(REAL_TOKENS.length);
    expect(summary.totalTokens).toBe(REAL_TOKENS.length);

    expect(summary.hourlyBuckets).toHaveLength(24);
    const hourlyTotal = summary.hourlyBuckets.reduce((s, b) => s + b.total, 0);
    expect(hourlyTotal).toBe(REAL_TOKENS.length);

    // Every classified token carries a non-empty plain-English reason and valid minute [0..1439]
    for (const token of first) {
      expect(token.verdictReason.length).toBeGreaterThan(8);
      expect(token.hourUtc).toBeGreaterThanOrEqual(0);
      expect(token.hourUtc).toBeLessThanOrEqual(23);
      expect(token.minuteOfDayUtc).toBeGreaterThanOrEqual(0);
      expect(token.minuteOfDayUtc).toBeLessThanOrEqual(1439);
    }

    // Recap mentions CoinGecko & GeckoTerminal attribution
    expect(summary.xRecapText).toContain("CoinGecko");
    expect(summary.xRecapText).toContain("GeckoTerminal");
  });

  test("identifies duplicate ticker copycat swarms and preserves original vs clone rank", () => {
    const classified = classifyTrenchTokens(REAL_TOKENS, AS_OF);
    const swarms = buildCopycatSwarms(classified);

    // Build synthetic pair from two real fixture tokens sharing a symbol to verify clone ranking deterministically
    const baseA = REAL_TOKENS[0];
    const baseB = REAL_TOKENS[1];
    const syntheticDupes: TokenWithOutcome[] = [
      {
        ...baseA,
        symbol: "TESTCLONE",
        poolCreatedAt: "2026-12-01T02:00:00.000Z",
        reserveUsd: 1500,
        volume24hUsd: 120,
        priceChange24hPct: -10,
        outcome: { ...baseA.outcome, outcomeClass: "zombie", score: 30, athDrawdownPct: -20 },
      },
      {
        ...baseB,
        symbol: "$testclone",
        poolCreatedAt: "2026-12-01T02:15:00.000Z",
        reserveUsd: 1200,
        volume24hUsd: 80,
        priceChange24hPct: -12,
        outcome: { ...baseB.outcome, outcomeClass: "zombie", score: 28, athDrawdownPct: -15 },
      },
    ];

    const dupClassified = classifyTrenchTokens(syntheticDupes, AS_OF);
    const dupSwarms = buildCopycatSwarms(dupClassified);
    expect(dupSwarms).toHaveLength(1);
    expect(dupSwarms[0].count).toBe(2);
    expect(dupSwarms[0].tokens[0].copyCluster?.isOriginal).toBe(true);
    expect(dupSwarms[0].tokens[0].copyCluster?.cloneRank).toBe(1);
    expect(dupSwarms[0].tokens[1].copyCluster?.isOriginal).toBe(false);
    expect(dupSwarms[0].tokens[1].copyCluster?.cloneRank).toBe(2);
    expect(dupSwarms[0].tokens[1].verdict).toBe("copycat");
    expect(dupSwarms[0].tokens[1].verdictReason).toContain("Clone #2");

    // Fixture swarms array is properly sorted descending by count
    for (let i = 1; i < swarms.length; i++) {
      expect(swarms[i - 1].count).toBeGreaterThanOrEqual(swarms[i].count);
    }
  });

  test("flags drained high-volume or severe-dump pools as rugs without mislabeling survivors", () => {
    const sample = REAL_TOKENS[0];
    const drainedRug: TokenWithOutcome = {
      ...sample,
      tokenAddress: "RugMint11111111111111111111111111111111111",
      symbol: "RUGME",
      reserveUsd: 12,
      volume24hUsd: 250_000,
      txBuys24h: 1200,
      txSells24h: 1800,
      priceChange24hPct: -99.4,
      outcome: { ...sample.outcome, outcomeClass: "dead", score: 8 },
    };
    const healthySurvivor: TokenWithOutcome = {
      ...sample,
      tokenAddress: "SurvMint2222222222222222222222222222222222",
      symbol: "SURV",
      reserveUsd: 450_000,
      volume24hUsd: 600_000,
      priceChange24hPct: 18.5,
      outcome: { ...sample.outcome, outcomeClass: "thriving", score: 92 },
    };

    const out = classifyTrenchTokens([drainedRug, healthySurvivor], AS_OF);
    const rugOut = out.find((t) => t.symbol === "RUGME")!;
    const survOut = out.find((t) => t.symbol === "SURV")!;

    expect(rugOut.verdict).toBe("rug");
    expect(rugOut.isRug).toBe(true);
    expect(rugOut.verdictReason).toContain("drained");

    expect(survOut.verdict).toBe("survivor");
    expect(survOut.isRug).toBe(false);
  });

  test("buildLaunchpadTrenchRows aggregates every launchpad accurately", () => {
    const classified = classifyTrenchTokens(REAL_TOKENS, AS_OF);
    const rows = buildLaunchpadTrenchRows(classified);

    expect(rows.length).toBeGreaterThanOrEqual(5);
    const totalFromRows = rows.reduce((sum, r) => sum + r.totalTokens, 0);
    expect(totalFromRows).toBe(REAL_TOKENS.length);
  });
});
