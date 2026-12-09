import "server-only";

import { cache } from "react";
import { detectApiTier } from "./coingecko";
import {
  LAUNCHPAD_BY_SLUG,
  type CohortOgData,
  type DashboardPageData,
  type LaunchpadLeaderboardRow,
  type LaunchpadOgData,
  type LaunchpadPageData,
  type LaunchpadSlug,
  type MarketWrappedData,
  type ScoringFormulaSpec,
  type SyncRunRecord,
  type TokenDirectoryEntry,
  type TokenPageData,
  type TokenWithOutcome,
  type TraderBoardSnapshot,
  type WalletWrappedData,
  type WrappedPeriod,
  buildTierCapabilityReport,
} from "./contracts";
import {
  ALL_TRENCHES_SCOPE_LABEL,
  SCORING_FORMULA_SPEC,
  buildCohortSeries,
  buildCopycatSwarms,
  buildLaunchpadLeaderboard,
  buildLaunchpadTrenchRows,
  buildTrenchDaySummary,
  classifyTrenchTokens,
  computeMedian,
  computeSurvivalHorizonStat,
  generateWeeklyInsightNote,
  summarizeOverallOutcomeCounts,
  type TrenchToken,
} from "./scoring";
import { getStorage, isPostgresConfigured } from "./storage";

const CORE_SNAPSHOT_TTL_MS = 5 * 60_000;

interface CoreSnapshot {
  latestSync: SyncRunRecord | null;
  tokens: TokenWithOutcome[];
  dailyCandleCountByPool: Map<string, number>;
  solPriceUsd: number | null;
  fetchedAtMs: number;
}

let cachedCoreSnapshot: CoreSnapshot | null = null;
let inflightCoreSnapshot: Promise<CoreSnapshot> | null = null;

export function invalidateAppDataCache(): void {
  cachedCoreSnapshot = null;
  inflightCoreSnapshot = null;
}

async function getReadyStorage() {
  const storage = getStorage();
  await storage.init();
  return storage;
}

async function resolveSolPriceUsd(
  storage: Awaited<ReturnType<typeof getReadyStorage>>,
  syncSolPrice: number | null | undefined,
): Promise<number | null> {
  if (typeof syncSolPrice === "number" && Number.isFinite(syncSolPrice)) {
    return syncSolPrice;
  }
  const meta = await storage.getMetadata("sol_price_usd");
  if (!meta) return null;
  const parsed = Number(meta);
  return Number.isFinite(parsed) ? parsed : null;
}

async function loadCoreSnapshot(): Promise<CoreSnapshot> {
  const useMemoryTtl =
    process.env.NODE_ENV === "production" || isPostgresConfigured();
  const now = Date.now();
  if (
    useMemoryTtl &&
    cachedCoreSnapshot &&
    now - cachedCoreSnapshot.fetchedAtMs < CORE_SNAPSHOT_TTL_MS
  ) {
    return cachedCoreSnapshot;
  }
  if (inflightCoreSnapshot) {
    return inflightCoreSnapshot;
  }
  inflightCoreSnapshot = (async () => {
    const storage = await getReadyStorage();
    const [latestSync, tokens, dailyCandleCountByPool] = await Promise.all([
      storage.getLatestSyncRun(),
      storage.listTokensWithOutcomes(),
      storage.countOhlcvCandlesByPool("day"),
    ]);
    const solPriceUsd = await resolveSolPriceUsd(
      storage,
      latestSync?.solPriceUsd,
    );
    const snapshot: CoreSnapshot = {
      latestSync,
      tokens,
      dailyCandleCountByPool,
      solPriceUsd,
      fetchedAtMs: Date.now(),
    };
    if (useMemoryTtl) {
      cachedCoreSnapshot = snapshot;
    }
    return snapshot;
  })().finally(() => {
    inflightCoreSnapshot = null;
  });
  return inflightCoreSnapshot;
}

export async function getSitemapTokens(
  limit = 80,
): Promise<Array<{ tokenAddress: string; snapshotAt: string | null }>> {
  const { tokens } = await loadCoreSnapshot();
  return tokens.slice(0, limit).map((t) => ({
    tokenAddress: t.tokenAddress,
    snapshotAt: t.snapshotAt ?? null,
  }));
}

function toTokenDirectory(
  trenchTokens: readonly TrenchToken[],
): TokenDirectoryEntry[] {
  return [...trenchTokens]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.reserveUsd - a.reserveUsd;
    })
    .map((t) => ({
      tokenAddress: t.tokenAddress,
      symbol: t.symbol,
      name: t.name,
      launchpadSlug: t.launchpadSlug,
      outcomeClass: t.outcomeClass,
      verdict: t.verdict,
      score: t.score,
      reserveUsd: t.reserveUsd,
    }));
}

export function getScoringFormulaSpec(): ScoringFormulaSpec {
  return SCORING_FORMULA_SPEC;
}

export const getDashboardData = cache(
  async (): Promise<DashboardPageData> => {
    const { latestSync, tokens, dailyCandleCountByPool, solPriceUsd } =
      await loadCoreSnapshot();

    const tier = detectApiTier();
    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso =
      latestSync?.finishedAt ??
      (tokens.length > 0 ? tokens[0].snapshotAt : null);

  const outcomes = tokens.map((t) => t.outcome);
  const overallOutcomeCounts = summarizeOverallOutcomeCounts(tokens);
  const overallSurvival1d = computeSurvivalHorizonStat(outcomes, "1d");
  const overallSurvival7d = computeSurvivalHorizonStat(outcomes, "7d");
  const overallSurvival30d = computeSurvivalHorizonStat(outcomes, "30d");
  const overallMedianScore = computeMedian(outcomes.map((o) => o.score));

  const leaderboard = buildLaunchpadLeaderboard(tokens);
  const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" });
  const dailyCohorts = buildCohortSeries(tokens, { granularity: "day" });

  const weeklyNote = generateWeeklyInsightNote({
    tokens,
    leaderboard,
    weeklyCohorts,
    tierReport,
    solPriceUsd,
    asOfIso: asOfIso ?? new Date().toISOString(),
  });

  const trenchTokens = classifyTrenchTokens(tokens, asOfIso, {
    dailyCandleCountByPool,
  });
  const copycatSwarms = buildCopycatSwarms(trenchTokens);
  const launchpadTrenchRows = buildLaunchpadTrenchRows(trenchTokens);
  const trenchSummary = buildTrenchDaySummary(trenchTokens, {
    scopeLabel: ALL_TRENCHES_SCOPE_LABEL,
    asOfIso,
  });

  const topThrivingTokens = tokens
    .filter((t) => t.outcome.outcomeClass === "thriving")
    .sort((a, b) => {
      if (b.outcome.score !== a.outcome.score) {
        return b.outcome.score - a.outcome.score;
      }
      return b.reserveUsd - a.reserveUsd;
    })
    .slice(0, 6);

  const notableDeadTokens = tokens
    .filter((t) => t.outcome.outcomeClass === "dead")
    .sort((a, b) => {
      const aPeak = a.outcome.peakValuationUsd ?? a.effectiveValuationUsd ?? 0;
      const bPeak = b.outcome.peakValuationUsd ?? b.effectiveValuationUsd ?? 0;
      if (bPeak !== aPeak) return bPeak - aPeak;
      return b.volume24hUsd - a.volume24hUsd;
    })
    .slice(0, 6);

  return {
    asOfIso,
    solPriceUsd,
    tierReport,
    latestSync,
    totalTokens: tokens.length,
    activeLaunchpadCount: leaderboard.length,
    overallOutcomeCounts,
    overallSurvival1d,
    overallSurvival7d,
    overallSurvival30d,
    overallMedianScore,
    leaderboard,
    weeklyCohorts,
    dailyCohorts,
    formulaSpec: SCORING_FORMULA_SPEC,
    weeklyNote,
    topThrivingTokens,
    notableDeadTokens,
    tokenDirectory: toTokenDirectory(trenchTokens),
    simulationTokens: trenchTokens,
    trenchTokens,
    trenchSummary,
    copycatSwarms,
    launchpadTrenchRows,
  };
});

function emptyLeaderboardRow(slug: LaunchpadSlug): LaunchpadLeaderboardRow {
  const lp = LAUNCHPAD_BY_SLUG[slug];
  return {
    launchpadSlug: slug,
    launchpadName: lp.name,
    shortName: lp.shortName,
    venueType: lp.venueType,
    accentColor: lp.accentColor,
    totalTokens: 0,
    survival1d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    survival7d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    survival30d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    medianScore: null,
    medianOutcomeClass: null,
    outcomeCounts: { dead: 0, zombie: 0, surviving: 0, thriving: 0 },
    milestoneShare100kPct: null,
    milestoneShare1mPct: null,
    milestoneShare10mPct: null,
    medianDaysToDeath: null,
    medianReserveUsd: null,
    medianVolume24hUsd: null,
    graduationRatePct: null,
    graduationSampleCount: 0,
  };
}

export const getLaunchpadPageData = cache(
  async (slug: LaunchpadSlug): Promise<LaunchpadPageData | null> => {
    const launchpad = LAUNCHPAD_BY_SLUG[slug];
    if (!launchpad) return null;

    const {
      latestSync,
      tokens: allTokens,
      dailyCandleCountByPool,
      solPriceUsd,
    } = await loadCoreSnapshot();

    const tokens = allTokens.filter((t) => t.launchpadSlug === slug);
    const tier = detectApiTier();
    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso =
      latestSync?.finishedAt ??
      (tokens.length > 0 ? tokens[0].snapshotAt : null);

  const board = buildLaunchpadLeaderboard(tokens);
  const summary =
    board.find((row) => row.launchpadSlug === slug) ??
    emptyLeaderboardRow(slug);

  const weeklyCohorts = buildCohortSeries(tokens, {
    granularity: "week",
    launchpadSlug: slug,
  });
  const dailyCohorts = buildCohortSeries(tokens, {
    granularity: "day",
    launchpadSlug: slug,
  });

  // Classify across allTokens first so cross-launchpad clones (e.g. $PQC, $QI)
  // preserve their true global clone swarm context!
  const allTrenchTokens = classifyTrenchTokens(allTokens, asOfIso, {
    dailyCandleCountByPool,
  });
  const sectorTrenchTokens = allTrenchTokens.filter(
    (t) => t.launchpadSlug === slug,
  );
  const copycatSwarms = buildCopycatSwarms(sectorTrenchTokens);
  const trenchSummary = buildTrenchDaySummary(sectorTrenchTokens, {
    scopeLabel: launchpad.name,
    asOfIso,
  });

  const sortedTokens = [...tokens].sort((a, b) => {
    if (b.outcome.score !== a.outcome.score) {
      return b.outcome.score - a.outcome.score;
    }
    return b.reserveUsd - a.reserveUsd;
  });

  return {
    launchpad,
    asOfIso,
    solPriceUsd,
    tierReport,
    summary,
    weeklyCohorts,
    dailyCohorts,
    tokens: sortedTokens,
    trenchTokens: sectorTrenchTokens,
    trenchSummary,
    copycatSwarms,
    formulaSpec: SCORING_FORMULA_SPEC,
    tokenDirectory: toTokenDirectory(allTrenchTokens),
  };
});

export const getTokenPageData = cache(
  async (address: string): Promise<TokenPageData | null> => {
    const {
      latestSync,
      tokens: allTokens,
      dailyCandleCountByPool,
      solPriceUsd,
    } = await loadCoreSnapshot();
    const storage = await getReadyStorage();
    const token =
      allTokens.find((t) => t.tokenAddress === address) ??
      (await storage.getTokenWithOutcome(address));
    if (!token) return null;

    const launchpad = LAUNCHPAD_BY_SLUG[token.launchpadSlug];
    if (!launchpad) return null;

    const [dailyOhlcv, hourlyOhlcv, snapshots] = await Promise.all([
      storage.getOhlcvCandles(token.poolAddress, "day"),
      storage.getOhlcvCandles(token.poolAddress, "hour"),
      storage.getSnapshots(token.tokenAddress),
    ]);

    const tier = detectApiTier();
    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso = latestSync?.finishedAt ?? token.snapshotAt;

  const classifyOptions = { dailyCandleCountByPool };
  const allTrenchTokens = classifyTrenchTokens(
    allTokens,
    asOfIso,
    classifyOptions,
  );
  const trenchToken =
    allTrenchTokens.find((t) => t.tokenAddress === token.tokenAddress) ??
    classifyTrenchTokens([token], asOfIso, classifyOptions)[0];

  const cloneSiblings = trenchToken.copyCluster
    ? allTrenchTokens.filter(
        (t) =>
          t.tokenAddress !== trenchToken.tokenAddress &&
          t.copyCluster?.normalizedSymbol ===
            trenchToken.copyCluster?.normalizedSymbol,
      )
    : [];

  return {
    token,
    trenchToken,
    cloneSiblings,
    launchpad,
    asOfIso,
    solPriceUsd,
    tierReport,
    dailyOhlcv,
    hourlyOhlcv,
    snapshots,
    formulaSpec: SCORING_FORMULA_SPEC,
    tokenDirectory: toTokenDirectory(allTrenchTokens),
  };
});

export async function getLaunchpadOgData(
  slug: LaunchpadSlug,
): Promise<LaunchpadOgData | null> {
  const page = await getLaunchpadPageData(slug);
  if (!page) return null;
  return {
    launchpad: page.launchpad,
    summary: page.summary,
    trenchSummary: page.trenchSummary,
    asOfDate: page.asOfIso?.slice(0, 10) ?? "No snapshot",
    tier: page.tierReport.tier,
  };
}

export const getCohortOgData = cache(
  async (cohortKey: string): Promise<CohortOgData | null> => {
    const { latestSync, tokens, dailyCandleCountByPool } =
      await loadCoreSnapshot();

  if (tokens.length === 0) return null;

  const asOfIso = latestSync?.finishedAt ?? tokens[0].snapshotAt;
  const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" });
  const dailyCohorts = buildCohortSeries(tokens, { granularity: "day" });

  const cohort =
    cohortKey === "latest"
      ? (weeklyCohorts[weeklyCohorts.length - 1] ??
        dailyCohorts[dailyCohorts.length - 1] ??
        null)
      : (weeklyCohorts.find((c) => c.cohortKey === cohortKey) ??
        dailyCohorts.find((c) => c.cohortKey === cohortKey) ??
        null);

  if (!cohort) return null;

  const allTrenchTokens = classifyTrenchTokens(tokens, asOfIso, {
    dailyCandleCountByPool,
  });
  const trenchSummary = buildTrenchDaySummary(allTrenchTokens, {
    scopeLabel: ALL_TRENCHES_SCOPE_LABEL,
    asOfIso,
  });
  const trenchRows = buildLaunchpadTrenchRows(allTrenchTokens);
  const trenchBySlug = new Map(trenchRows.map((r) => [r.launchpadSlug, r]));

  const cohortTokens = tokens.filter((t) =>
    cohort.granularity === "week"
      ? t.outcome.cohortWeek === cohort.cohortKey
      : t.outcome.cohortDay === cohort.cohortKey,
  );

  const cohortLeaderboard = buildLaunchpadLeaderboard(cohortTokens);
  const topLaunchpads = cohortLeaderboard.slice(0, 4).map((row) => {
    const tr = trenchBySlug.get(row.launchpadSlug);
    return {
      name: row.shortName,
      tokenCount: tr?.totalTokens ?? row.totalTokens,
      survival7dPct: row.survival7d.ratePct,
      medianScore: row.medianScore,
      survivorsCount: tr?.survivorsCount ?? 0,
      rugsCount: tr?.rugsCount ?? 0,
      survivalRatePct: tr?.survivalRatePct ?? 0,
    };
  });

  const tier = detectApiTier();

  return {
    cohort,
    trenchSummary,
    asOfDate: asOfIso.slice(0, 10),
    tier,
    topLaunchpads,
  };
});

/**
 * Overhaul app-data entrypoints wired during Coordinator integration
 * (signature-locked here so parallel UI & analytics worktrees typecheck cleanly).
 */
export async function getMarketWrappedData(
  period: WrappedPeriod = "weekly",
): Promise<MarketWrappedData> {
  const dash = await getDashboardData();
  return {
    period,
    asOfIso: dash.asOfIso,
    solPriceUsd: dash.solPriceUsd,
    tierReport: dash.tierReport,
    periodWindowLabel: dash.trenchSummary.windowLabel,
    periodTokenCount: dash.totalTokens,
    allTrackedTokenCount: dash.totalTokens,
    periodSummary: dash.trenchSummary,
    allTimeSummary: dash.trenchSummary,
    launchpadTrenchRows: dash.launchpadTrenchRows,
    leaderboard: dash.leaderboard,
    weeklyCohorts: dash.weeklyCohorts,
    dailyCohorts: dash.dailyCohorts,
    copycatSwarms: dash.copycatSwarms,
    featuredSurvivor: null,
    featuredCasualty: null,
    solChart: null,
    onchainCategories: [],
    traderBoard: null,
    sampleWallets: [],
    topTokensPreview: dash.trenchTokens.slice(0, 40),
    formulaSpec: dash.formulaSpec,
  };
}

export async function getWalletWrappedData(
  _walletAddress: string,
  _period: WrappedPeriod = "weekly",
): Promise<WalletWrappedData | null> {
  void _walletAddress;
  void _period;
  return null;
}

export async function getTraderBoardData(
  _period: WrappedPeriod = "weekly",
): Promise<TraderBoardSnapshot | null> {
  void _period;
  return null;
}
