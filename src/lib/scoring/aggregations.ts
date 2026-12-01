import {
  LAUNCHPAD_BY_SLUG,
  SOLANA_LAUNCHPADS,
  type CohortPoint,
  type LaunchpadDefinition,
  type LaunchpadLeaderboardRow,
  type LaunchpadSlug,
  type OutcomeClass,
  type ScoredTokenOutcome,
  type SurvivalHorizonStat,
  type TokenWithOutcome,
} from "../contracts";
import { roundTo } from "./formula";

const OUTCOME_RANK: Record<OutcomeClass, number> = {
  dead: 0,
  zombie: 1,
  surviving: 2,
  thriving: 3,
};

/**
 * Computes the arithmetic median of finite numbers, or `null` when empty.
 */
export function computeMedian(values: readonly number[]): number | null {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return null;

  const sorted = [...finite].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function roundIfNonNull(value: number | null, decimals: number): number | null {
  return value === null ? null : roundTo(value, decimals);
}

/**
 * Aggregates survival eligibility and survival rate for a single horizon (`1d`, `7d`, `30d`).
 * Returns `ratePct: null` when `eligibleCount === 0` (never fabricated).
 */
export function computeSurvivalHorizonStat(
  outcomes: readonly ScoredTokenOutcome[],
  horizon: "1d" | "7d" | "30d",
): SurvivalHorizonStat {
  const field =
    horizon === "1d"
      ? "survived1d"
      : horizon === "7d"
        ? "survived7d"
        : "survived30d";

  let eligibleCount = 0;
  let survivedCount = 0;

  for (const outcome of outcomes) {
    const val = outcome[field];
    if (val === null) continue;
    eligibleCount += 1;
    if (val) {
      survivedCount += 1;
    }
  }

  return {
    eligibleCount,
    survivedCount,
    ratePct:
      eligibleCount === 0
        ? null
        : roundTo((survivedCount / eligibleCount) * 100, 1),
  };
}

/**
 * Counts tokens across the four deterministic outcome classes.
 */
export function summarizeOverallOutcomeCounts(
  tokens: readonly TokenWithOutcome[],
): Record<OutcomeClass, number> {
  const counts: Record<OutcomeClass, number> = {
    dead: 0,
    zombie: 0,
    surviving: 0,
    thriving: 0,
  };

  for (const token of tokens) {
    counts[token.outcome.outcomeClass] += 1;
  }

  return counts;
}

function computeMedianOutcomeClass(
  outcomes: readonly ScoredTokenOutcome[],
): OutcomeClass | null {
  if (outcomes.length === 0) return null;
  const sorted = [...outcomes].sort((a, b) => {
    const rankDiff = OUTCOME_RANK[a.outcomeClass] - OUTCOME_RANK[b.outcomeClass];
    if (rankDiff !== 0) return rankDiff;
    return a.score - b.score;
  });
  return sorted[Math.floor((sorted.length - 1) / 2)].outcomeClass;
}

function buildLeaderboardRow(
  launchpad: LaunchpadDefinition,
  group: readonly TokenWithOutcome[],
): LaunchpadLeaderboardRow {
  const totalTokens = group.length;
  const outcomes = group.map((t) => t.outcome);

  const survival1d = computeSurvivalHorizonStat(outcomes, "1d");
  const survival7d = computeSurvivalHorizonStat(outcomes, "7d");
  const survival30d = computeSurvivalHorizonStat(outcomes, "30d");
  const outcomeCounts = summarizeOverallOutcomeCounts(group);

  const medianScore = roundIfNonNull(
    computeMedian(outcomes.map((o) => o.score)),
    1,
  );
  const medianOutcomeClass = computeMedianOutcomeClass(outcomes);

  let count100k = 0;
  let count1m = 0;
  let count10m = 0;
  const daysToDeathValues: number[] = [];
  let graduationSampleCount = 0;
  let graduationCompletedCount = 0;

  for (const token of group) {
    if (token.outcome.hitMcap100k) count100k += 1;
    if (token.outcome.hitMcap1m) count1m += 1;
    if (token.outcome.hitMcap10m) count10m += 1;
    if (token.outcome.estimatedDaysToDeath !== null) {
      daysToDeathValues.push(token.outcome.estimatedDaysToDeath);
    }
    const gradCompleted = token.securityAndHolders?.graduationCompleted;
    if (gradCompleted !== null && gradCompleted !== undefined) {
      graduationSampleCount += 1;
      if (gradCompleted) {
        graduationCompletedCount += 1;
      }
    }
  }

  return {
    launchpadSlug: launchpad.slug,
    launchpadName: launchpad.name,
    shortName: launchpad.shortName,
    venueType: launchpad.venueType,
    accentColor: launchpad.accentColor,
    totalTokens,
    survival1d,
    survival7d,
    survival30d,
    medianScore,
    medianOutcomeClass,
    outcomeCounts,
    milestoneShare100kPct:
      totalTokens === 0 ? null : roundTo((count100k / totalTokens) * 100, 1),
    milestoneShare1mPct:
      totalTokens === 0 ? null : roundTo((count1m / totalTokens) * 100, 1),
    milestoneShare10mPct:
      totalTokens === 0 ? null : roundTo((count10m / totalTokens) * 100, 1),
    medianDaysToDeath: roundIfNonNull(computeMedian(daysToDeathValues), 1),
    medianReserveUsd: roundIfNonNull(
      computeMedian(group.map((t) => t.reserveUsd)),
      2,
    ),
    medianVolume24hUsd: roundIfNonNull(
      computeMedian(group.map((t) => t.volume24hUsd)),
      2,
    ),
    graduationRatePct:
      graduationSampleCount === 0
        ? null
        : roundTo((graduationCompletedCount / graduationSampleCount) * 100, 1),
    graduationSampleCount,
  };
}

export interface LeaderboardOptions {
  includeEmpty?: boolean;
  sortBy?: "totalTokens" | "medianScore";
}

/**
 * Aggregates per-launchpad survival rates, median outcome scores, milestone shares,
 * and liquidity/volume medians with deterministic sorting.
 */
export function buildLaunchpadLeaderboard(
  tokens: readonly TokenWithOutcome[],
  options: LeaderboardOptions = {},
): LaunchpadLeaderboardRow[] {
  const { includeEmpty = false, sortBy = "totalTokens" } = options;
  const bySlug = new Map<LaunchpadSlug, TokenWithOutcome[]>();

  for (const token of tokens) {
    const existing = bySlug.get(token.launchpadSlug);
    if (existing) {
      existing.push(token);
    } else {
      bySlug.set(token.launchpadSlug, [token]);
    }
  }

  const rows: LaunchpadLeaderboardRow[] = [];

  if (includeEmpty) {
    for (const lp of SOLANA_LAUNCHPADS) {
      rows.push(buildLeaderboardRow(lp, bySlug.get(lp.slug) ?? []));
    }
  } else {
    for (const [slug, group] of bySlug.entries()) {
      const lp = LAUNCHPAD_BY_SLUG[slug];
      if (!lp) continue;
      rows.push(buildLeaderboardRow(lp, group));
    }
  }

  rows.sort((a, b) => {
    if (sortBy === "medianScore") {
      const scoreDiff = (b.medianScore ?? -1) - (a.medianScore ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      const countDiff = b.totalTokens - a.totalTokens;
      if (countDiff !== 0) return countDiff;
      return a.launchpadSlug.localeCompare(b.launchpadSlug);
    }

    const countDiff = b.totalTokens - a.totalTokens;
    if (countDiff !== 0) return countDiff;
    const scoreDiff = (b.medianScore ?? -1) - (a.medianScore ?? -1);
    if (scoreDiff !== 0) return scoreDiff;
    return a.launchpadSlug.localeCompare(b.launchpadSlug);
  });

  return rows;
}

export interface CohortSeriesOptions {
  granularity: "day" | "week";
  launchpadSlug?: LaunchpadSlug | "all";
}

/**
 * Aggregates launchpad cohort survival and liquidity metrics bucketed by UTC day or UTC Monday week,
 * sorted ascending by `cohortKey`.
 */
export function buildCohortSeries(
  tokens: readonly TokenWithOutcome[],
  options: CohortSeriesOptions,
): CohortPoint[] {
  const { granularity, launchpadSlug = "all" } = options;
  const filtered =
    launchpadSlug === "all"
      ? tokens
      : tokens.filter((t) => t.launchpadSlug === launchpadSlug);

  const buckets = new Map<string, TokenWithOutcome[]>();

  for (const token of filtered) {
    const key =
      granularity === "day" ? token.outcome.cohortDay : token.outcome.cohortWeek;
    const existing = buckets.get(key);
    if (existing) {
      existing.push(token);
    } else {
      buckets.set(key, [token]);
    }
  }

  const points: CohortPoint[] = [];

  for (const [cohortKey, group] of buckets.entries()) {
    const outcomes = group.map((t) => t.outcome);
    let totalReserveUsd = 0;
    let totalVolume24hUsd = 0;

    for (const token of group) {
      if (Number.isFinite(token.reserveUsd)) {
        totalReserveUsd += token.reserveUsd;
      }
      if (Number.isFinite(token.volume24hUsd)) {
        totalVolume24hUsd += token.volume24hUsd;
      }
    }

    points.push({
      cohortKey,
      granularity,
      launchpadSlug,
      tokenCount: group.length,
      survival1d: computeSurvivalHorizonStat(outcomes, "1d"),
      survival7d: computeSurvivalHorizonStat(outcomes, "7d"),
      survival30d: computeSurvivalHorizonStat(outcomes, "30d"),
      medianScore: roundIfNonNull(
        computeMedian(outcomes.map((o) => o.score)),
        1,
      ),
      outcomeCounts: summarizeOverallOutcomeCounts(group),
      totalReserveUsd: roundTo(totalReserveUsd, 2),
      totalVolume24hUsd: roundTo(totalVolume24hUsd, 2),
    });
  }

  points.sort((a, b) => a.cohortKey.localeCompare(b.cohortKey));
  return points;
}
