import { describe, expect, test } from "bun:test";

import type { TokenWithOutcome, TopHolderEntry } from "../../src/lib/contracts";
import {
  ALL_TRENCHES_SCOPE_LABEL,
  HEADLINE_SURVIVOR_RULES,
  SAMPLE_SELECTION_NOTE,
  buildLaunchpadTrenchRows,
  buildTrenchDaySummary,
  classifyTrenchTokens,
  detectDataQualityWarnings,
  getHeadlineSurvivorBlockers,
  getTooNewToCallReasons,
  scoreTokenOutcome,
} from "../../src/lib/scoring";
import { drawdownBadgeClass } from "../../src/components/Formatters";
import { loadPoolListFixture } from "./fixture-loader";

const AS_OF = "2026-12-04T06:01:00.000Z";

const BASE: TokenWithOutcome = (() => {
  const pool = loadPoolListFixture("gt-dex-pumpswap-pools.json", AS_OF)[0];
  return { ...pool, outcome: scoreTokenOutcome(pool, [], AS_OF) };
})();

function makeToken(
  overrides: Partial<TokenWithOutcome> & {
    tokenAddress: string;
    poolAddress: string;
    symbol: string;
  },
  outcome: Partial<TokenWithOutcome["outcome"]> = {},
): TokenWithOutcome {
  return {
    ...BASE,
    securityAndHolders: null,
    snapshotAt: AS_OF,
    ...overrides,
    outcome: {
      ...BASE.outcome,
      tokenAddress: overrides.tokenAddress,
      poolAddress: overrides.poolAddress,
      ...outcome,
    },
  };
}

function wallets(shares: number[], lpShare?: number): TopHolderEntry[] {
  const list: TopHolderEntry[] = [];
  if (lpShare !== undefined) {
    list.push({
      rank: 1,
      address: "LPWallet1111111111111111111111111111111111",
      label: "LP",
      percentage: lpShare,
      valueUsd: null,
      explorerUrl: null,
    });
  }
  shares.forEach((pct, i) => {
    list.push({
      rank: list.length + 1,
      address: `Wallet${i}`.padEnd(43, "x"),
      label: null,
      percentage: pct,
      valueUsd: null,
      explorerUrl: null,
    });
  });
  return list;
}

function security(
  topHoldersDetailed: TopHolderEntry[] | null,
): NonNullable<TokenWithOutcome["securityAndHolders"]> {
  return {
    ...(BASE.securityAndHolders ?? {
      holdersCount: null,
      top10HolderPct: null,
      holders11To20Pct: null,
      holders21To40Pct: null,
      holdersRestPct: null,
      mintAuthority: null,
      freezeAuthority: null,
      isHoneypot: null,
      developerAddress: null,
      developerHoldingPct: null,
      gtScore: null,
      gtVerified: null,
      graduationPct: null,
      graduationCompleted: null,
      websites: [],
      twitterHandle: null,
      telegramHandle: null,
      description: null,
    }),
    topHoldersDetailed,
  } as NonNullable<TokenWithOutcome["securityAndHolders"]>;
}

// Shaped on production values for $VIDA as synced 2026-12-04 06:01 UTC:
// clone #2 of 2 (first $VIDA launched 2026-12-02T08:17Z), pool created
// 2026-12-03T00:30:05Z, 1 daily candle, FDV $515,686,272 vs $1,559,563 liquidity,
// 39 unlabelled top wallets at ~0.05% each.
const FIRST_VIDA = makeToken(
  {
    tokenAddress: "qLqDFirstVidaMint1111111111111111111111pump",
    poolAddress: "PoolFirstVida11111111111111111111111111111",
    symbol: "VIDA",
    launchpadSlug: "pumpswap",
    poolCreatedAt: "2026-12-02T08:17:09Z",
    reserveUsd: 2_084_958,
    volume24hUsd: 3_000_000,
    fdvUsd: 918_458_576,
    effectiveValuationUsd: 918_458_576,
  },
  { outcomeClass: "thriving", score: 98.7, ageDays: 1.91 },
);
const VIDA = makeToken(
  {
    tokenAddress: "13qp25B4TbLcFeYY1Rs27mug1fYKDmfCqkzfj9uwpump",
    poolAddress: "PoolSecondVida1111111111111111111111111111",
    symbol: "VIDA",
    launchpadSlug: "pumpswap",
    poolCreatedAt: "2026-12-03T00:30:05Z",
    reserveUsd: 1_559_563,
    volume24hUsd: 1_120_000,
    fdvUsd: 515_686_272,
    effectiveValuationUsd: 515_686_272,
    securityAndHolders: security(wallets(Array(39).fill(0.05), 0.18)),
  },
  { outcomeClass: "thriving", score: 99.6, ageDays: 1.23 },
);
// Shaped on production $QI: 56 days old, original of its ticker, FDV 11x liquidity.
const QI = makeToken(
  {
    tokenAddress: "QiMint1111111111111111111111111111111111111",
    poolAddress: "PoolQi1111111111111111111111111111111111111",
    symbol: "QI",
    launchpadSlug: "pumpswap",
    poolCreatedAt: "2026-10-09T04:48:07Z",
    reserveUsd: 142_642,
    volume24hUsd: 60_000,
    fdvUsd: 1_554_566,
    effectiveValuationUsd: 1_554_566,
  },
  { outcomeClass: "thriving", score: 83.1, ageDays: 56.05 },
);
const DEAD = makeToken(
  {
    tokenAddress: "DeadMint111111111111111111111111111111111111",
    poolAddress: "PoolDead111111111111111111111111111111111111",
    symbol: "DEADX",
    poolCreatedAt: "2026-12-03T10:00:00Z",
    reserveUsd: 300,
    volume24hUsd: 20,
    txBuys24h: 0,
    txSells24h: 1,
    priceChange24hPct: -5,
  },
  { outcomeClass: "dead", score: 5, ageDays: 0.8, athDrawdownPct: null },
);

const CANDLES = new Map<string, number>([
  [FIRST_VIDA.poolAddress, 3],
  [VIDA.poolAddress, 1],
  [QI.poolAddress, 57],
]);

describe("too new to call", () => {
  test("flags tokens under the minimum age or with too few daily candles", () => {
    expect(getTooNewToCallReasons(1.23, 1)).toHaveLength(2);
    expect(getTooNewToCallReasons(1.23, null)[0]).toContain("1.2 days old");
    expect(getTooNewToCallReasons(3.15, 2)[0]).toContain("only 2 daily candles");
    expect(getTooNewToCallReasons(HEADLINE_SURVIVOR_RULES.minAgeDays, 3)).toEqual([]);
    // A missing count is "no history", handled as a headline blocker, not "too new".
    expect(getTooNewToCallReasons(10, null)).toEqual([]);
    expect(getTooNewToCallReasons(10, 0)).toEqual([]);
  });
});

describe("data quality warnings", () => {
  test("flags an FDV above 100x liquidity and quotes the API values unchanged", () => {
    const warnings = detectDataQualityWarnings(VIDA);
    const fdv = warnings.find((w) => w.kind === "fdv_liquidity_ratio");
    expect(fdv?.label).toBe("FDV 331× liquidity");
    expect(fdv?.message).toContain("$515.69M");
    expect(fdv?.message).toContain("$1.56M");
    // The token record itself is untouched.
    expect(VIDA.fdvUsd).toBe(515_686_272);
  });

  test("does not flag ordinary FDV-to-liquidity ratios or empty pools", () => {
    expect(detectDataQualityWarnings(QI)).toEqual([]);
    expect(
      detectDataQualityWarnings({ ...QI, fdvUsd: 2_710_413, reserveUsd: 111_838 }),
    ).toEqual([]);
    expect(detectDataQualityWarnings({ ...QI, reserveUsd: 0 })).toEqual([]);
    expect(detectDataQualityWarnings({ ...QI, fdvUsd: null })).toEqual([]);
  });

  test("flags many unlabelled top wallets with near-identical shares, ignoring labelled LP", () => {
    const uniform = detectDataQualityWarnings(VIDA).find(
      (w) => w.kind === "uniform_top_holders",
    );
    expect(uniform?.label).toBe("39 wallets hold identical shares");
    expect(uniform?.message).toContain("39 of the 39");
    expect(uniform?.message).toContain("0.05%");

    // Slight jitter inside the 5% band still counts.
    const jitter = Array.from({ length: 20 }, (_, i) => 0.05 + (i % 3) * 0.0008);
    expect(
      detectDataQualityWarnings({
        ...QI,
        securityAndHolders: security(wallets(jitter)),
      }).some((w) => w.kind === "uniform_top_holders"),
    ).toBe(true);
  });

  test("does not flag a natural holder distribution or too few identical wallets", () => {
    const natural = Array.from({ length: 39 }, (_, i) => 4 / (i + 1));
    expect(
      detectDataQualityWarnings({ ...QI, securityAndHolders: security(wallets(natural)) }),
    ).toEqual([]);
    const fewIdentical = [...Array(9).fill(0.05), ...natural.slice(0, 10)];
    expect(
      detectDataQualityWarnings({
        ...QI,
        securityAndHolders: security(wallets(fewIdentical)),
      }),
    ).toEqual([]);
    // Ten identical wallets among forty is under the 50% share threshold.
    const minority = [...Array(10).fill(0.05), ...natural.slice(0, 30)];
    expect(
      detectDataQualityWarnings({
        ...QI,
        securityAndHolders: security(wallets(minority)),
      }),
    ).toEqual([]);
  });
});

describe("headline top survivor", () => {
  const classified = classifyTrenchTokens([FIRST_VIDA, VIDA, QI, DEAD], AS_OF, {
    dailyCandleCountByPool: CANDLES,
  });
  const byAddr = new Map(classified.map((t) => [t.tokenAddress, t]));

  test("keeps survivor verdicts and counts unchanged", () => {
    expect(byAddr.get(VIDA.tokenAddress)?.verdict).toBe("survivor");
    expect(byAddr.get(VIDA.tokenAddress)?.score).toBe(99.6);
    const summary = buildTrenchDaySummary(classified, { asOfIso: AS_OF });
    expect(summary.counts.survivor).toBe(3);
  });

  test("a one-day-old later clone with one candle and implausible FDV is blocked", () => {
    const vida = byAddr.get(VIDA.tokenAddress)!;
    expect(vida.tooNewToCall).toBe(true);
    expect(vida.dailyCandleCount).toBe(1);
    const blockers = getHeadlineSurvivorBlockers(vida);
    expect(blockers.join(" | ")).toContain("1.2 days old");
    expect(blockers.join(" | ")).toContain("only 1 daily candle");
    expect(blockers.join(" | ")).toContain("a later launch of $VIDA");
    expect(blockers).toContain("FDV 331× liquidity");
    expect(blockers).toContain("39 wallets hold identical shares");
  });

  test("the first launch of a ticker is not blocked as a clone, but can still be too new", () => {
    const first = byAddr.get(FIRST_VIDA.tokenAddress)!;
    const blockers = getHeadlineSurvivorBlockers(first);
    expect(blockers.some((b) => b.includes("later launch"))).toBe(false);
    expect(blockers.some((b) => b.includes("days old"))).toBe(true);
  });

  test("picks the highest-scoring eligible survivor, not the highest score overall", () => {
    const summary = buildTrenchDaySummary(classified, { asOfIso: AS_OF });
    expect(summary.topSurvivor?.symbol).toBe("QI");
    expect(summary.survivorsTooNewCount).toBe(2);
    expect(summary.briefBullets.join("\n")).toContain("Top survivor: $QI");
    expect(summary.briefBullets.join("\n")).toContain("too new to call");
    expect(buildLaunchpadTrenchRows(classified).find((r) => r.launchpadSlug === "pumpswap")?.topSurvivorSymbol).toBe("QI");
  });

  test("returns no top survivor when none qualifies, or when candle counts are unknown", () => {
    const youngOnly = classifyTrenchTokens([FIRST_VIDA, VIDA], AS_OF, {
      dailyCandleCountByPool: CANDLES,
    });
    expect(buildTrenchDaySummary(youngOnly).topSurvivor).toBeNull();

    const noCounts = classifyTrenchTokens([QI], AS_OF);
    expect(noCounts[0].dailyCandleCount).toBeNull();
    expect(getHeadlineSurvivorBlockers(noCounts[0])).toContain(
      "no daily price history synced",
    );
    expect(buildTrenchDaySummary(noCounts).topSurvivor).toBeNull();
  });
});

describe("sample wording", () => {
  const classified = classifyTrenchTokens([FIRST_VIDA, VIDA, QI, DEAD], AS_OF, {
    dailyCandleCountByPool: CANDLES,
  });

  test("headline states the rate is of the tracked launches, with exact numbers", () => {
    const summary = buildTrenchDaySummary(classified, {
      scopeLabel: ALL_TRENCHES_SCOPE_LABEL,
      asOfIso: AS_OF,
    });
    expect(summary.casualtyRatePct).toBe(25);
    expect(summary.headline).toBe(
      "25% of the 4 launches we tracked fell — only 3 survived",
    );
    for (const text of [summary.headline, ...summary.briefBullets, summary.xRecapText]) {
      expect(text).not.toContain("All Solana Trenches");
    }
    expect(summary.xRecapText).toContain("not every launch");
    expect(summary.selectionNote).toBe(SAMPLE_SELECTION_NOTE);
  });

  test("launchpad scope keeps the launchpad name", () => {
    const summary = buildTrenchDaySummary(classified, {
      scopeLabel: "PumpSwap",
      asOfIso: AS_OF,
    });
    expect(summary.headline).toContain("of the 4 PumpSwap launches we tracked");
  });

  test("sample label shows count, launch window and snapshot time", () => {
    const summary = buildTrenchDaySummary(classified, { asOfIso: AS_OF });
    expect(summary.sample.trackedCount).toBe(4);
    expect(summary.sample.firstLaunchIso?.slice(0, 10)).toBe("2026-10-09");
    expect(summary.sample.lastLaunchIso?.slice(0, 10)).toBe("2026-12-03");
    expect(summary.sampleLabel).toBe(
      "4 launches tracked · launched 2026-10-09 → 2026-12-03 UTC (1 in the last 24h) · snapshot 2026-12-04 06:01 UTC",
    );
  });
});

describe("drawdown badge colour", () => {
  test("matches the drawdown value", () => {
    expect(drawdownBadgeClass(0)).toContain("text-text-secondary");
    expect(drawdownBadgeClass(-10)).toContain("text-text-secondary");
    expect(drawdownBadgeClass(-40)).toContain("text-status-zombie");
    expect(drawdownBadgeClass(-95)).toContain("text-status-dead");
  });
});
