import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  parseDexesResponse,
  parseNullableNumber,
  parseOhlcvResponse,
  parsePoolListToTokenRecords,
  parsePoolNameTokens,
  parsePoolToTokenRecord,
  parseTokenInfoResponse,
  parseTopHoldersResponse,
  RawDexesResponseSchema,
  RawOhlcvResponseSchema,
  RawPoolListResponseSchema,
  RawSinglePoolResponseSchema,
  RawTokenInfoResponseSchema,
  RawTopHoldersResponseSchema,
  stripSolanaPrefix,
} from "@/lib/coingecko";

const FIXTURES_DIR = path.resolve(process.cwd(), "fixtures", "coingecko");

function readFixture(fileName: string): unknown {
  return JSON.parse(
    fs.readFileSync(path.join(FIXTURES_DIR, fileName), "utf8"),
  ) as unknown;
}

describe("coingecko/parsers", () => {
  test("parseNullableNumber and helper utilities handle edge cases safely", () => {
    expect(parseNullableNumber("123.45")).toBeCloseTo(123.45);
    expect(parseNullableNumber(" 0.0 ")).toBe(0);
    expect(parseNullableNumber("")).toBeNull();
    expect(parseNullableNumber(null)).toBeNull();
    expect(parseNullableNumber(undefined)).toBeNull();
    expect(parseNullableNumber("not-a-number")).toBeNull();
    expect(parseNullableNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parseNullableNumber(42)).toBe(42);

    expect(stripSolanaPrefix("solana_2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM")).toBe(
      "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM",
    );
    expect(stripSolanaPrefix("rawMintAddress")).toBe("rawMintAddress");

    expect(parsePoolNameTokens("WOGE / SOL")).toEqual({
      baseSymbol: "WOGE",
      quoteSymbol: "SOL",
    });
    expect(parsePoolNameTokens("Kiwi / Bonk")).toEqual({
      baseSymbol: "Kiwi",
      quoteSymbol: "Bonk",
    });
  });

  test("parses real launchpad DEX pool fixtures accurately", () => {
    const pumpFunRaw = RawPoolListResponseSchema.parse(
      readFixture("gt-dex-pump-fun-pools.json"),
    );
    const pumpFunRecords = parsePoolListToTokenRecords(pumpFunRaw, {
      dataSource: "geckoterminal-public",
      snapshotAt: "2026-12-01T23:00:00Z",
    });
    expect(pumpFunRecords).toHaveLength(20);
    expect(pumpFunRecords[0]).toMatchObject({
      tokenAddress: "EqMGN8exwmGMGhkyfj4P2KL7SxyNFPR1LJccpZwJpump",
      poolAddress: "6aG1pa1avEHAzs3wD1k2U4V5cdP5X3esepHexWvZF7BY",
      launchpadSlug: "pump-fun",
      dexId: "pump-fun",
      symbol: "WOGE",
      quoteTokenSymbol: "SOL",
      marketCapUsd: null,
      dataSource: "geckoterminal-public",
    });
    expect(pumpFunRecords[0]?.effectiveValuationUsd).toBeCloseTo(6781.642536);
    expect(pumpFunRecords[0]?.reserveUsd).toBeCloseTo(3876.3537);

    const pumpswapRaw = RawPoolListResponseSchema.parse(
      readFixture("gt-dex-pumpswap-pools.json"),
    );
    const pumpswapRecords = parsePoolListToTokenRecords(pumpswapRaw, {
      dataSource: "geckoterminal-public",
    });
    expect(pumpswapRecords).toHaveLength(20);
    const claudia = pumpswapRecords.find(
      (r) => r.poolAddress === "Fe7bpDYCs74GqiCUF14HwgUMToPKV1d9mDYVX5BTohFr",
    );
    expect(claudia).toBeDefined();
    expect(claudia?.symbol).toBe("CLAUDIA");
    expect(claudia?.launchpadSlug).toBe("pumpswap");
    expect(claudia?.marketCapUsd).toBeCloseTo(11931393.9825414);
    expect(claudia?.effectiveValuationUsd).toBeCloseTo(11931393.9825414);

    const letsbonkRecords = parsePoolListToTokenRecords(
      RawPoolListResponseSchema.parse(readFixture("gt-dex-letsbonk-fun-pools.json")),
      { dataSource: "geckoterminal-public" },
    );
    expect(letsbonkRecords).toHaveLength(20);
    expect(letsbonkRecords[0]?.launchpadSlug).toBe("letsbonk-fun");
    expect(letsbonkRecords[0]?.quoteTokenSymbol).toBe("Bonk");

    const bagsRecords = parsePoolListToTokenRecords(
      RawPoolListResponseSchema.parse(readFixture("gt-dex-bags-fm-pools.json")),
      { dataSource: "geckoterminal-public" },
    );
    expect(bagsRecords).toHaveLength(20);
    expect(bagsRecords[0]?.launchpadSlug).toBe("bags-fm");
    expect(bagsRecords[0]?.symbol).toBe("ADA");

    const boopRecords = parsePoolListToTokenRecords(
      RawPoolListResponseSchema.parse(readFixture("gt-dex-boop-fun-pools.json")),
      { dataSource: "geckoterminal-public" },
    );
    expect(boopRecords).toHaveLength(4);
    expect(boopRecords[0]?.launchpadSlug).toBe("boop-fun");
    expect(boopRecords[0]?.symbol).toBe("CRUMZY");
    expect(boopRecords[0]?.name).toBe("Chaos Cupcake Crumbz");
  });

  test("filters non-launchpad DEX pools and falls back to attributes.name when included is absent", () => {
    const raydiumRaw = RawPoolListResponseSchema.parse(
      readFixture("gt-dex-raydium-pools.json"),
    );
    const raydiumRecords = parsePoolListToTokenRecords(raydiumRaw, {
      dataSource: "geckoterminal-public",
    });
    expect(raydiumRecords).toHaveLength(0);

    const cgNewPoolsRaw = RawPoolListResponseSchema.parse(
      readFixture("cg-onchain-solana-new-pools-probe.json"),
    );
    expect(cgNewPoolsRaw.included).toBeUndefined();
    const cgNewPools = parsePoolListToTokenRecords(cgNewPoolsRaw, {
      dataSource: "coingecko-pro",
    });
    expect(cgNewPools.length).toBeGreaterThan(0);
    expect(cgNewPools[0]?.symbol).toBe("PONZI");
    expect(cgNewPools[0]?.quoteTokenSymbol).toBe("SOL");
    expect(cgNewPools[0]?.dataSource).toBe("coingecko-pro");
  });

  test("parses single pool detail including locked_liquidity_percentage", () => {
    const singleRaw = RawSinglePoolResponseSchema.parse(
      readFixture("gt-pool-graduated-pumpswap.json"),
    );
    const record = parsePoolToTokenRecord(singleRaw.data, singleRaw.included, {
      dataSource: "geckoterminal-public",
    });
    expect(record).not.toBeNull();
    expect(record?.symbol).toBe("CLAUDIA");
    expect(record?.lockedLiquidityPct).toBe(100);
    expect(record?.txBuys24h).toBe(39623);
    expect(record?.txSells24h).toBe(29971);
    expect(record?.uniqueTraders24h).toBe(10639);
  });

  test("parses daily OHLCV candles sorted ascending", () => {
    const ohlcvRaw = RawOhlcvResponseSchema.parse(
      readFixture("gt-ohlcv-day-graduated.json"),
    );
    const candles = parseOhlcvResponse(ohlcvRaw);
    expect(candles).toHaveLength(56);
    for (let i = 1; i < candles.length; i++) {
      expect(candles[i]!.timestampSec).toBeGreaterThan(
        candles[i - 1]!.timestampSec,
      );
    }
    expect(candles[0]?.timestampSec).toBe(1791331200);
    expect(candles[55]?.timestampSec).toBe(1796083200);
    expect(candles[55]?.close).toBeCloseTo(0.013079582643868428);
  });

  test("parses token info for graduated and Launchlab tokens accurately", () => {
    const claudiaInfo = parseTokenInfoResponse(
      RawTokenInfoResponseSchema.parse(
        readFixture("gt-token-info-graduated.json"),
      ),
    );
    expect(claudiaInfo.holdersCount).toBe(18063);
    expect(claudiaInfo.top10HolderPct).toBeCloseTo(20.2133);
    expect(claudiaInfo.holders11To20Pct).toBeCloseTo(10.3119);
    expect(claudiaInfo.holders21To40Pct).toBeCloseTo(13.0023);
    expect(claudiaInfo.holdersRestPct).toBeCloseTo(56.4725);
    expect(claudiaInfo.mintAuthority).toBe("no");
    expect(claudiaInfo.freezeAuthority).toBe("no");
    expect(claudiaInfo.developerHoldingPct).toBe(0);
    expect(claudiaInfo.gtScore).toBeCloseTo(93.24675324675324);
    expect(claudiaInfo.gtVerified).toBe(true);
    expect(claudiaInfo.graduationPct).toBe(100);
    expect(claudiaInfo.graduationCompleted).toBe(true);
    expect(claudiaInfo.migratedDestinationPoolAddress).toBe(
      "Fe7bpDYCs74GqiCUF14HwgUMToPKV1d9mDYVX5BTohFr",
    );
    expect(claudiaInfo.twitterHandle).toBe("SolClaudia_");
    expect(claudiaInfo.topHoldersDetailed).toBeNull();

    const launchlabInfo = parseTokenInfoResponse(
      RawTokenInfoResponseSchema.parse(
        readFixture("gt-token-info-launchlab.json"),
      ),
    );
    expect(launchlabInfo.holdersCount).toBe(219);
    expect(launchlabInfo.top10HolderPct).toBeCloseTo(89.0149);
    expect(launchlabInfo.mintAuthority).toBeNull();
    expect(launchlabInfo.freezeAuthority).toBeNull();
    expect(launchlabInfo.developerAddress).toBeNull();
    expect(launchlabInfo.developerHoldingPct).toBeNull();
    expect(launchlabInfo.graduationPct).toBeCloseTo(12.77);
    expect(launchlabInfo.graduationCompleted).toBe(false);
  });

  test("parses Solana dexes list and top_holders Analyst payload", () => {
    const dexes = parseDexesResponse(
      RawDexesResponseSchema.parse(readFixture("gt-solana-dexes-page1.json")),
    );
    expect(dexes).toHaveLength(40);
    expect(dexes.some((d) => d.id === "pump-fun")).toBe(true);
    expect(dexes.some((d) => d.id === "pumpswap")).toBe(true);

    const topHolders = parseTopHoldersResponse(
      RawTopHoldersResponseSchema.parse({
        data: [
          {
            type: "top_holder",
            attributes: {
              rank: 2,
              address: "WalletB",
              label: null,
              percentage: "4.5",
              value: { usd: "1200.50" },
              explorer_url: "https://solscan.io/account/WalletB",
            },
          },
          {
            type: "top_holder",
            attributes: {
              rank: 1,
              address: "WalletA",
              label: "Raydium Authority",
              percentage: "10.25",
              value_usd: "5500.00",
              explorer_url: "https://solscan.io/account/WalletA",
            },
          },
        ],
      }),
    );
    expect(topHolders).toEqual([
      {
        rank: 1,
        address: "WalletA",
        label: "Raydium Authority",
        percentage: 10.25,
        valueUsd: 5500,
        explorerUrl: "https://solscan.io/account/WalletA",
      },
      {
        rank: 2,
        address: "WalletB",
        label: null,
        percentage: 4.5,
        valueUsd: 1200.5,
        explorerUrl: "https://solscan.io/account/WalletB",
      },
    ]);
  });
});
