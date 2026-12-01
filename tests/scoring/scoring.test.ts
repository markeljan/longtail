import { describe, expect, test } from "bun:test";
import {
  buildTierCapabilityReport,
  type OhlcvCandle,
  type TokenPoolRecord,
  type TokenWithOutcome,
} from "../../src/lib/contracts";
import {
  SCORING_FORMULA_SPEC,
  buildCohortSeries,
  buildLaunchpadLeaderboard,
  computeMedian,
  computeSurvivalHorizonStat,
  generateWeeklyInsightNote,
  getUtcCohortDay,
  getUtcCohortWeek,
  isAliveNow,
  scoreTokenOutcome,
  summarizeOverallOutcomeCounts,
} from "../../src/lib/scoring";
import {
  loadOhlcvFixture,
  loadPoolListFixture,
  loadSinglePoolFixture,
  loadTokenInfoFixture,
} from "./fixture-loader";

const SNAPSHOT_ISO = "2026-12-01T23:00:00Z";

function attachSecurityInfo(
  record: TokenPoolRecord,
  securityFilename: string,
): TokenPoolRecord {
  return {
    ...record,
    securityAndHolders: loadTokenInfoFixture(securityFilename),
  };
}

describe("SCORING_FORMULA_SPEC", () => {
  test("defines 5 transparent components whose base weights sum to 100", () => {
    expect(SCORING_FORMULA_SPEC.components).toHaveLength(5);
    const totalBaseWeight = SCORING_FORMULA_SPEC.components.reduce(
      (sum, c) => sum + c.baseWeight,
      0,
    );
    expect(totalBaseWeight).toBe(100);

    const optionalKeys = SCORING_FORMULA_SPEC.components
      .filter((c) => c.optional)
      .map((c) => c.key)
      .sort();
    expect(optionalKeys).toEqual(["drawdown", "holdersSecurity"]);
  });
});

describe("scoreTokenOutcome against real CoinGecko/GeckoTerminal fixtures", () => {
  test("scores graduated PumpSwap token CLAUDIA as thriving with all 5/5 components", () => {
    const pumpswapPools = loadPoolListFixture(
      "gt-dex-pumpswap-pools.json",
      SNAPSHOT_ISO,
    );
    const claudiaRaw = pumpswapPools.find((p) => p.symbol === "CLAUDIA");
    expect(claudiaRaw).toBeDefined();

    const claudia = attachSecurityInfo(claudiaRaw!, "gt-token-info-graduated.json");
    const claudiaOhlcv = loadOhlcvFixture("gt-ohlcv-day-graduated.json");
    expect(claudiaOhlcv.length).toBe(56);

    const outcome = scoreTokenOutcome(claudia, claudiaOhlcv, SNAPSHOT_ISO);

    expect(outcome.reweighted).toBe(false);
    expect(outcome.components).toHaveLength(5);
    expect(outcome.components.every((c) => c.available && c.subScore !== null)).toBe(
      true,
    );

    const effectiveWeightSum = outcome.components.reduce(
      (sum, c) => sum + c.effectiveWeight,
      0,
    );
    expect(Math.abs(effectiveWeightSum - 100)).toBeLessThanOrEqual(0.01);

    expect(outcome.outcomeClass).toBe("thriving");
    expect(outcome.score).toBeGreaterThanOrEqual(75);
    expect(outcome.score).toBeLessThanOrEqual(100);

    // 55+ days old as of 2026-12-01 (created 2026-10-07)
    expect(outcome.ageDays).toBeGreaterThan(50);
    expect(outcome.survived1d).toBe(true);
    expect(outcome.survived7d).toBe(true);
    expect(outcome.survived30d).toBe(true);
    expect(outcome.estimatedDaysToDeath).toBeNull();

    // OHLCV ATH drawdown & launch return
    expect(outcome.peakPriceUsd).toBeGreaterThan(claudia.priceUsd!);
    expect(outcome.launchPriceUsd).toBeLessThan(claudia.priceUsd!);
    expect(outcome.athDrawdownPct).toBeLessThan(0);
    expect(outcome.athDrawdownPct).toBeGreaterThan(-60);
    expect(outcome.returnSinceLaunchPct).toBeGreaterThan(10_000);

    // Valuation milestones
    expect(outcome.hitMcap100k).toBe(true);
    expect(outcome.hitMcap1m).toBe(true);
    expect(outcome.hitMcap10m).toBe(true);
    expect(outcome.cohortDay).toBe("2026-10-07");
    expect(outcome.cohortWeek).toBe("2026-10-05"); // Monday of 2026-10-07 (Wednesday)
  });

  test("scores bonding-curve Pump.fun token $Fusion with 8d OHLCV and 75.13% graduation", () => {
    const fusion = loadSinglePoolFixture(
      "gt-pool-bonding-pumpfun.json",
      SNAPSHOT_ISO,
      loadTokenInfoFixture("gt-token-info-bonding.json"),
    );
    const fusionOhlcv = loadOhlcvFixture("gt-ohlcv-day-bonding.json");
    expect(fusionOhlcv.length).toBe(8);

    const outcome = scoreTokenOutcome(fusion, fusionOhlcv, SNAPSHOT_ISO);

    expect(outcome.reweighted).toBe(false);
    expect(outcome.components.every((c) => c.available)).toBe(true);
    expect(isAliveNow(fusion)).toBe(true);

    // Created 2026-11-24T15:41:16Z -> ~7.3 days old on 2026-12-01T23:00:00Z
    expect(outcome.ageDays).toBeGreaterThan(7);
    expect(outcome.ageDays).toBeLessThan(8);
    expect(outcome.survived1d).toBe(true);
    expect(outcome.survived7d).toBe(true);
    expect(outcome.survived30d).toBeNull();

    // Reserve is $4,726.13 (< $5,000 surviving threshold) -> zombie even though alive
    expect(outcome.outcomeClass).toBe("zombie");
    expect(outcome.athDrawdownPct).toBeLessThan(0);
    expect(outcome.returnSinceLaunchPct).toBeGreaterThan(100);
    expect(outcome.hitMcap100k).toBe(false);
  });

  test("penalizes drained Pump.fun pool MOGYEAR (reserve $0) as dead without wash-volume inflation", () => {
    const pumpFunPools = loadPoolListFixture(
      "gt-dex-pump-fun-pools.json",
      SNAPSHOT_ISO,
    );
    const mogyear = pumpFunPools.find((p) => p.symbol === "MOGYEAR");
    expect(mogyear).toBeDefined();
    expect(mogyear!.reserveUsd).toBe(0);
    expect(mogyear!.volume24hUsd).toBeGreaterThan(40_000);

    const outcome = scoreTokenOutcome(mogyear!, [], SNAPSHOT_ISO);
    expect(outcome.outcomeClass).toBe("dead");
    expect(isAliveNow(mogyear!)).toBe(false);
    expect(outcome.score).toBeLessThan(15);
  });

  test("scores inactive Boop.fun token CRUMZY as dead across 1d/7d/30d horizons", () => {
    const boopPools = loadPoolListFixture(
      "gt-dex-boop-fun-pools.json",
      SNAPSHOT_ISO,
    );
    expect(boopPools).toHaveLength(4);

    const crumzy = attachSecurityInfo(boopPools[0], "gt-token-info-boopfun.json");
    const outcome = scoreTokenOutcome(crumzy, [], SNAPSHOT_ISO);

    expect(crumzy.symbol).toBe("CRUMZY");
    expect(outcome.outcomeClass).toBe("dead");
    expect(isAliveNow(crumzy)).toBe(false);
    expect(outcome.ageDays).toBeGreaterThan(500);
    expect(outcome.survived1d).toBe(false);
    expect(outcome.survived7d).toBe(false);
    expect(outcome.survived30d).toBe(false);
    expect(outcome.estimatedDaysToDeath).toBeNull();

    // When OHLCV candles exist for a dead token, estimatedDaysToDeath uses last active candle >= $100
    const createdSec = Math.floor(Date.parse(crumzy.poolCreatedAt) / 1000);
    const syntheticRealHistory: OhlcvCandle[] = [
      {
        timestampSec: createdSec,
        open: 0.00001,
        high: 0.00002,
        low: 0.000008,
        close: 0.000012,
        volumeUsd: 5_000,
      },
      {
        timestampSec: createdSec + 3 * 86_400,
        open: 0.000012,
        high: 0.000014,
        low: 0.000004,
        close: 0.000005,
        volumeUsd: 250,
      },
      {
        timestampSec: createdSec + 10 * 86_400,
        open: 0.000005,
        high: 0.000005,
        low: 0.000002,
        close: 0.0000025,
        volumeUsd: 12,
      },
    ];
    const outcomeWithOhlcv = scoreTokenOutcome(
      crumzy,
      syntheticRealHistory,
      SNAPSHOT_ISO,
    );
    expect(outcomeWithOhlcv.outcomeClass).toBe("dead");
    expect(outcomeWithOhlcv.estimatedDaysToDeath).toBe(3);
  });

  test("honestly scores partial holdersSecurity fields on Raydium Launchlab token 2011", () => {
    const launchlabPools = loadPoolListFixture(
      "gt-dex-raydium-launchlab-pools.json",
      SNAPSHOT_ISO,
    );
    const token2011Raw = launchlabPools.find((p) => p.symbol === "2011");
    expect(token2011Raw).toBeDefined();

    const token2011 = attachSecurityInfo(
      token2011Raw!,
      "gt-token-info-launchlab.json",
    );
    expect(token2011.securityAndHolders!.mintAuthority).toBeNull();
    expect(token2011.securityAndHolders!.freezeAuthority).toBeNull();
    expect(token2011.securityAndHolders!.developerHoldingPct).toBeNull();
    expect(token2011.securityAndHolders!.holdersCount).toBe(219);

    const outcome = scoreTokenOutcome(token2011, [], SNAPSHOT_ISO);
    const drawdownComp = outcome.components.find((c) => c.key === "drawdown")!;
    const holdersComp = outcome.components.find(
      (c) => c.key === "holdersSecurity",
    )!;

    expect(drawdownComp.available).toBe(false);
    expect(drawdownComp.subScore).toBeNull();
    expect(holdersComp.available).toBe(true);
    expect(holdersComp.subScore).not.toBeNull();
    expect(outcome.reweighted).toBe(true);

    const effectiveWeightSum = outcome.components.reduce(
      (sum, c) => sum + c.effectiveWeight,
      0,
    );
    expect(Math.abs(effectiveWeightSum - 100)).toBeLessThanOrEqual(0.01);
  });

  test("transparently re-weights remaining components to 100% when both OHLCV and security info are missing", () => {
    const letsbonkPools = loadPoolListFixture(
      "gt-dex-letsbonk-fun-pools.json",
      SNAPSHOT_ISO,
    );
    const sample = letsbonkPools[0];
    expect(sample.securityAndHolders).toBeNull();

    const outcome = scoreTokenOutcome(sample, [], SNAPSHOT_ISO);

    expect(outcome.reweighted).toBe(true);
    expect(outcome.peakPriceUsd).toBeNull();
    expect(outcome.launchPriceUsd).toBeNull();
    expect(outcome.athDrawdownPct).toBeNull();
    expect(outcome.returnSinceLaunchPct).toBeNull();
    expect(outcome.peakValuationUsd).toBeNull();

    const drawdown = outcome.components.find((c) => c.key === "drawdown")!;
    const holders = outcome.components.find((c) => c.key === "holdersSecurity")!;
    expect(drawdown.available).toBe(false);
    expect(drawdown.subScore).toBeNull();
    expect(drawdown.effectiveWeight).toBe(0);
    expect(drawdown.missingReason).toBe("OHLCV history not yet synced for this pool");

    expect(holders.available).toBe(false);
    expect(holders.subScore).toBeNull();
    expect(holders.effectiveWeight).toBe(0);
    expect(holders.missingReason).toBe("Token security/holder info unavailable");

    const available = outcome.components.filter((c) => c.available);
    expect(available).toHaveLength(3);
    const weightSum = outcome.components.reduce(
      (sum, c) => sum + c.effectiveWeight,
      0,
    );
    expect(Math.abs(weightSum - 100)).toBeLessThanOrEqual(0.01);
  });
});

describe("UTC cohort bucketing and survival horizon null handling", () => {
  test("computes UTC day and UTC Monday week accurately across Sunday/Monday and timezone boundaries", () => {
    expect(getUtcCohortDay("2026-12-01T23:59:59Z")).toBe("2026-12-01");
    expect(getUtcCohortDay("2026-11-30T22:00:00-05:00")).toBe("2026-12-01");

    // 2026-11-30 is Monday
    expect(getUtcCohortWeek("2026-11-30T00:00:00Z")).toBe("2026-11-30");
    // 2026-12-06 is Sunday -> same week Monday 2026-11-30
    expect(getUtcCohortWeek("2026-12-06T23:59:59Z")).toBe("2026-11-30");
    // 2026-12-07 is next Monday -> 2026-12-07
    expect(getUtcCohortWeek("2026-12-07T00:00:00Z")).toBe("2026-12-07");
    // 2026-03-01 is Sunday across month boundary -> Monday 2026-02-23
    expect(getUtcCohortWeek("2026-03-01T12:00:00Z")).toBe("2026-02-23");
  });

  test("returns ratePct: null when all tokens are younger than the survival horizon", () => {
    const launchlabPools = loadPoolListFixture(
      "gt-dex-raydium-launchlab-pools.json",
      SNAPSHOT_ISO,
    );
    // All 20 pools in gt-dex-raydium-launchlab-pools.json were created on 2026-12-01 UTC (< 24h old!)
    const outcomes = launchlabPools.map((p) =>
      scoreTokenOutcome(p, [], SNAPSHOT_ISO),
    );

    const s1d = computeSurvivalHorizonStat(outcomes, "1d");
    const s7d = computeSurvivalHorizonStat(outcomes, "7d");
    const s30d = computeSurvivalHorizonStat(outcomes, "30d");

    expect(s1d).toEqual({ eligibleCount: 0, survivedCount: 0, ratePct: null });
    expect(s7d).toEqual({ eligibleCount: 0, survivedCount: 0, ratePct: null });
    expect(s30d).toEqual({ eligibleCount: 0, survivedCount: 0, ratePct: null });
  });
});

describe("Leaderboard, cohort aggregations, and weekly insight note", () => {
  function buildRealMultiLaunchpadDataset(): TokenWithOutcome[] {
    const bagsPools = loadPoolListFixture("gt-dex-bags-fm-pools.json", SNAPSHOT_ISO);
    const boopPools = loadPoolListFixture("gt-dex-boop-fun-pools.json", SNAPSHOT_ISO);
    const letsbonkPools = loadPoolListFixture(
      "gt-dex-letsbonk-fun-pools.json",
      SNAPSHOT_ISO,
    );
    const pumpFunPools = loadPoolListFixture(
      "gt-dex-pump-fun-pools.json",
      SNAPSHOT_ISO,
    );
    const pumpswapPools = loadPoolListFixture(
      "gt-dex-pumpswap-pools.json",
      SNAPSHOT_ISO,
    );
    const launchlabPools = loadPoolListFixture(
      "gt-dex-raydium-launchlab-pools.json",
      SNAPSHOT_ISO,
    );

    const fusion = loadSinglePoolFixture(
      "gt-pool-bonding-pumpfun.json",
      SNAPSHOT_ISO,
      loadTokenInfoFixture("gt-token-info-bonding.json"),
    );

    const claudiaOhlcv = loadOhlcvFixture("gt-ohlcv-day-graduated.json");
    const fusionOhlcv = loadOhlcvFixture("gt-ohlcv-day-bonding.json");

    const allRecords: TokenPoolRecord[] = [
      ...pumpFunPools.map((p) =>
        p.poolAddress === fusion.poolAddress ? fusion : p,
      ),
      ...(pumpFunPools.some((p) => p.poolAddress === fusion.poolAddress)
        ? []
        : [fusion]),
      ...pumpswapPools.map((p) =>
        p.symbol === "CLAUDIA"
          ? attachSecurityInfo(p, "gt-token-info-graduated.json")
          : p,
      ),
      ...letsbonkPools.map((p) =>
        p.symbol === "charity"
          ? attachSecurityInfo(p, "gt-token-info-letsbonk.json")
          : p,
      ),
      ...bagsPools.map((p) =>
        p.symbol === "ADA" ? attachSecurityInfo(p, "gt-token-info-bagsfm.json") : p,
      ),
      ...boopPools.map((p, idx) =>
        idx === 0 ? attachSecurityInfo(p, "gt-token-info-boopfun.json") : p,
      ),
      ...launchlabPools.map((p) =>
        p.symbol === "2011"
          ? attachSecurityInfo(p, "gt-token-info-launchlab.json")
          : p,
      ),
    ];

    return allRecords.map((record) => {
      const ohlcv =
        record.symbol === "CLAUDIA"
          ? claudiaOhlcv
          : record.poolAddress === fusion.poolAddress
            ? fusionOhlcv
            : [];
      return {
        ...record,
        outcome: scoreTokenOutcome(record, ohlcv, SNAPSHOT_ISO),
      };
    });
  }

  test("aggregates leaderboard and ascending cohort series across 6 real Solana launchpads", () => {
    const tokens = buildRealMultiLaunchpadDataset();
    expect(tokens.length).toBe(104); // 20 pump-fun (incl. $Fusion) + 20 pumpswap + 20 letsbonk + 20 bags + 4 boop + 20 launchlab

    const leaderboard = buildLaunchpadLeaderboard(tokens);
    expect(leaderboard).toHaveLength(6);

    const slugs = leaderboard.map((r) => r.launchpadSlug);
    expect(slugs).toContain("pump-fun");
    expect(slugs).toContain("pumpswap");
    expect(slugs).toContain("letsbonk-fun");
    expect(slugs).toContain("bags-fm");
    expect(slugs).toContain("boop-fun");
    expect(slugs).toContain("raydium-launchlab");

    // PumpSwap should have higher median score than Boop.fun (which is 100% dead)
    const pumpswapRow = leaderboard.find((r) => r.launchpadSlug === "pumpswap")!;
    const boopRow = leaderboard.find((r) => r.launchpadSlug === "boop-fun")!;
    expect(pumpswapRow.medianScore!).toBeGreaterThan(boopRow.medianScore!);
    expect(boopRow.outcomeCounts.dead).toBe(4);
    expect(boopRow.survival30d).toEqual({
      eligibleCount: 4,
      survivedCount: 0,
      ratePct: 0,
    });
    expect(pumpswapRow.survival30d.eligibleCount).toBe(1); // CLAUDIA is 55+ days old
    expect(pumpswapRow.survival30d.survivedCount).toBe(1);
    expect(pumpswapRow.survival30d.ratePct).toBe(100);

    // Outcome counts across each row sum to totalTokens
    for (const row of leaderboard) {
      const sumCounts =
        row.outcomeCounts.dead +
        row.outcomeCounts.zombie +
        row.outcomeCounts.surviving +
        row.outcomeCounts.thriving;
      expect(sumCounts).toBe(row.totalTokens);
    }

    const withEmpty = buildLaunchpadLeaderboard(tokens, { includeEmpty: true });
    expect(withEmpty.length).toBe(13);

    const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" });
    expect(weeklyCohorts.length).toBeGreaterThan(1);
    for (let i = 1; i < weeklyCohorts.length; i += 1) {
      expect(
        weeklyCohorts[i - 1].cohortKey.localeCompare(weeklyCohorts[i].cohortKey),
      ).toBeLessThan(0);
    }

    const totalWeeklyTokens = weeklyCohorts.reduce(
      (sum, c) => sum + c.tokenCount,
      0,
    );
    expect(totalWeeklyTokens).toBe(tokens.length);

    const overallCounts = summarizeOverallOutcomeCounts(tokens);
    expect(
      overallCounts.dead +
        overallCounts.zombie +
        overallCounts.surviving +
        overallCounts.thriving,
    ).toBe(tokens.length);

    expect(computeMedian([10, 30, 20])).toBe(20);
    expect(computeMedian([10, 20])).toBe(15);
    expect(computeMedian([])).toBeNull();
  });

  test("generates grounded weekly insight note for populated real dataset and public-tier caveats", () => {
    const tokens = buildRealMultiLaunchpadDataset();
    const leaderboard = buildLaunchpadLeaderboard(tokens);
    const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" });
    const publicTier = buildTierCapabilityReport("public");

    const note = generateWeeklyInsightNote({
      tokens,
      leaderboard,
      weeklyCohorts,
      tierReport: publicTier,
      solPriceUsd: 72.23,
      asOfIso: SNAPSHOT_ISO,
    });

    expect(note.asOfDate).toBe("2026-12-01");
    expect(note.generatedAt).toBe(SNAPSHOT_ISO);
    expect(note.bullets.length).toBeGreaterThanOrEqual(4);
    expect(note.bullets.length).toBeLessThanOrEqual(6);
    expect(note.statsSnapshot.totalTokens).toBe(tokens.length);
    expect(note.statsSnapshot.activeLaunchpads).toBe(6);
    expect(note.statsSnapshot.solPriceUsd).toBe(72.23);

    const outcomes = tokens.map((t) => t.outcome);
    const expected1d = computeSurvivalHorizonStat(outcomes, "1d");
    const expected7d = computeSurvivalHorizonStat(outcomes, "7d");
    const expected30d = computeSurvivalHorizonStat(outcomes, "30d");

    expect(note.statsSnapshot.overallSurvival1dPct).toBe(expected1d.ratePct);
    expect(note.statsSnapshot.overallSurvival7dPct).toBe(expected7d.ratePct);
    expect(note.statsSnapshot.overallSurvival30dPct).toBe(expected30d.ratePct);
    expect(note.summaryParagraph).toContain(String(tokens.length));
    expect(note.summaryParagraph).toContain("$72.23");

    const joinedCaveats = note.dataCaveats.join(" ");
    expect(joinedCaveats).toContain("Analyst");
    expect(joinedCaveats).toContain("Megafilter");
  });

  test("generates honest zero-fabrication weekly insight note when dataset is empty", () => {
    const note = generateWeeklyInsightNote({
      tokens: [],
      leaderboard: [],
      weeklyCohorts: [],
      tierReport: buildTierCapabilityReport("public"),
      solPriceUsd: null,
      asOfIso: SNAPSHOT_ISO,
    });

    expect(note.bullets).toEqual([]);
    expect(note.statsSnapshot).toEqual({
      totalTokens: 0,
      activeLaunchpads: 0,
      solPriceUsd: null,
      topSurvivalLaunchpad: null,
      overallSurvival1dPct: null,
      overallSurvival7dPct: null,
      overallSurvival30dPct: null,
      medianScoreOverall: null,
    });
    expect(note.dataCaveats.length).toBeGreaterThanOrEqual(1);
  });

  test("filters daily cohort series by launchpad, sorts leaderboard by medianScore, and omits public caveats on analyst tier", () => {
    const tokens = buildRealMultiLaunchpadDataset();
    const byScore = buildLaunchpadLeaderboard(tokens, { sortBy: "medianScore" });
    for (let i = 1; i < byScore.length; i += 1) {
      expect(byScore[i - 1].medianScore ?? -1).toBeGreaterThanOrEqual(
        byScore[i].medianScore ?? -1,
      );
    }

    const pumpFunDaily = buildCohortSeries(tokens, {
      granularity: "day",
      launchpadSlug: "pump-fun",
    });
    expect(pumpFunDaily.length).toBeGreaterThanOrEqual(1);
    expect(pumpFunDaily.every((c) => c.launchpadSlug === "pump-fun")).toBe(true);
    expect(pumpFunDaily.reduce((s, c) => s + c.tokenCount, 0)).toBe(20);

    const analystNote = generateWeeklyInsightNote({
      tokens,
      leaderboard: byScore,
      weeklyCohorts: buildCohortSeries(tokens, { granularity: "week" }),
      tierReport: buildTierCapabilityReport("analyst"),
      solPriceUsd: 72.23,
      asOfIso: SNAPSHOT_ISO,
    });
    expect(analystNote.dataCaveats.join(" ")).not.toContain(
      "until a CoinGecko Analyst API key is configured",
    );
  });
});
