import "server-only";

import { detectApiTier } from "./coingecko";
import {
  LAUNCHPAD_BY_SLUG,
  type CohortOgData,
  type DashboardPageData,
  type LaunchpadLeaderboardRow,
  type LaunchpadOgData,
  type LaunchpadPageData,
  type LaunchpadSlug,
  type ScoringFormulaSpec,
  type TokenDirectoryEntry,
  type TokenPageData,
  type TokenWithOutcome,
  buildTierCapabilityReport,
} from "./contracts";
import {
  SCORING_FORMULA_SPEC,
  buildCohortSeries,
  buildLaunchpadLeaderboard,
  computeMedian,
  computeSurvivalHorizonStat,
  generateWeeklyInsightNote,
  summarizeOverallOutcomeCounts,
} from "./scoring";
import { getStorage } from "./storage";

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

import type { SimTokenPayload } from "./sim/contracts";

function toSimulationTokens(
  tokens: readonly TokenWithOutcome[],
): SimTokenPayload[] {
  return tokens.map((t) => {
    const lp = LAUNCHPAD_BY_SLUG[t.launchpadSlug];
    return {
      tokenAddress: t.tokenAddress,
      poolAddress: t.poolAddress,
      launchpadSlug: t.launchpadSlug,
      launchpadName: lp?.shortName ?? t.launchpadSlug,
      symbol: t.symbol,
      name: t.name,
      imageUrl: t.imageUrl,
      outcomeClass: t.outcome.outcomeClass,
      score: t.outcome.score,
      reserveUsd: t.reserveUsd,
      volume24hUsd: t.volume24hUsd,
      effectiveValuationUsd: t.effectiveValuationUsd,
      peakValuationUsd: t.outcome.peakValuationUsd,
      athDrawdownPct: t.outcome.athDrawdownPct,
      txTotal24h: t.txBuys24h + t.txSells24h,
      ageDays: t.outcome.ageDays,
      estimatedDaysToDeath: t.outcome.estimatedDaysToDeath,
      cohortDay: t.outcome.cohortDay,
      cohortWeek: t.outcome.cohortWeek,
      holdersCount: t.securityAndHolders?.holdersCount ?? null,
      hasTop40Holders:
        Array.isArray(t.securityAndHolders?.topHoldersDetailed) &&
        t.securityAndHolders.topHoldersDetailed.length > 0,
      graduationCompleted: t.securityAndHolders?.graduationCompleted ?? null,
    };
  });
}

function toTokenDirectory(tokens: readonly TokenWithOutcome[]): TokenDirectoryEntry[] {
  return [...tokens]
    .sort((a, b) => {
      if (b.outcome.score !== a.outcome.score) {
        return b.outcome.score - a.outcome.score;
      }
      return b.reserveUsd - a.reserveUsd;
    })
    .map((t) => ({
      tokenAddress: t.tokenAddress,
      symbol: t.symbol,
      name: t.name,
      launchpadSlug: t.launchpadSlug,
      outcomeClass: t.outcome.outcomeClass,
      score: t.outcome.score,
      reserveUsd: t.reserveUsd,
    }));
}

export function getScoringFormulaSpec(): ScoringFormulaSpec {
  return SCORING_FORMULA_SPEC;
}

export async function getDashboardData(): Promise<DashboardPageData> {
  const storage = await getReadyStorage();
  const [latestSync, tokens] = await Promise.all([
    storage.getLatestSyncRun(),
    storage.listTokensWithOutcomes(),
  ]);

  const tier = detectApiTier();
  const tierReport = buildTierCapabilityReport(tier);
  const solPriceUsd = await resolveSolPriceUsd(storage, latestSync?.solPriceUsd);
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
    tokenDirectory: toTokenDirectory(tokens),
    simulationTokens: toSimulationTokens(tokens),
  };
}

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

export async function getLaunchpadPageData(
  slug: LaunchpadSlug,
): Promise<LaunchpadPageData | null> {
  const launchpad = LAUNCHPAD_BY_SLUG[slug];
  if (!launchpad) return null;

  const storage = await getReadyStorage();
  const [latestSync, allTokens] = await Promise.all([
    storage.getLatestSyncRun(),
    storage.listTokensWithOutcomes(),
  ]);

  const tokens = allTokens.filter((t) => t.launchpadSlug === slug);
  const tier = detectApiTier();
  const tierReport = buildTierCapabilityReport(tier);
  const solPriceUsd = await resolveSolPriceUsd(storage, latestSync?.solPriceUsd);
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
    formulaSpec: SCORING_FORMULA_SPEC,
    tokenDirectory: toTokenDirectory(allTokens),
  };
}

export async function getTokenPageData(
  address: string,
): Promise<TokenPageData | null> {
  const storage = await getReadyStorage();
  const token = await storage.getTokenWithOutcome(address);
  if (!token) return null;

  const launchpad = LAUNCHPAD_BY_SLUG[token.launchpadSlug];
  if (!launchpad) return null;

  const [latestSync, allTokens, dailyOhlcv, hourlyOhlcv, snapshots] =
    await Promise.all([
      storage.getLatestSyncRun(),
      storage.listTokensWithOutcomes(),
      storage.getOhlcvCandles(token.poolAddress, "day"),
      storage.getOhlcvCandles(token.poolAddress, "hour"),
      storage.getSnapshots(token.tokenAddress),
    ]);

  const tier = detectApiTier();
  const tierReport = buildTierCapabilityReport(tier);
  const solPriceUsd = await resolveSolPriceUsd(storage, latestSync?.solPriceUsd);

  return {
    token,
    launchpad,
    asOfIso: latestSync?.finishedAt ?? token.snapshotAt,
    solPriceUsd,
    tierReport,
    dailyOhlcv,
    hourlyOhlcv,
    snapshots,
    formulaSpec: SCORING_FORMULA_SPEC,
    tokenDirectory: toTokenDirectory(allTokens),
  };
}

export async function getLaunchpadOgData(
  slug: LaunchpadSlug,
): Promise<LaunchpadOgData | null> {
  const page = await getLaunchpadPageData(slug);
  if (!page) return null;
  return {
    launchpad: page.launchpad,
    summary: page.summary,
    asOfDate: page.asOfIso?.slice(0, 10) ?? "No snapshot",
    tier: page.tierReport.tier,
  };
}

export async function getCohortOgData(
  cohortKey: string,
): Promise<CohortOgData | null> {
  const storage = await getReadyStorage();
  const [latestSync, tokens] = await Promise.all([
    storage.getLatestSyncRun(),
    storage.listTokensWithOutcomes(),
  ]);

  if (tokens.length === 0) return null;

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

  const cohortTokens = tokens.filter((t) =>
    cohort.granularity === "week"
      ? t.outcome.cohortWeek === cohort.cohortKey
      : t.outcome.cohortDay === cohort.cohortKey,
  );

  const cohortLeaderboard = buildLaunchpadLeaderboard(cohortTokens);
  const topLaunchpads = cohortLeaderboard.slice(0, 4).map((row) => ({
    name: row.shortName,
    tokenCount: row.totalTokens,
    survival7dPct: row.survival7d.ratePct,
    medianScore: row.medianScore,
  }));

  const asOfIso = latestSync?.finishedAt ?? tokens[0].snapshotAt;
  const tier = detectApiTier();

  return {
    cohort,
    asOfDate: asOfIso.slice(0, 10),
    tier,
    topLaunchpads,
  };
}
