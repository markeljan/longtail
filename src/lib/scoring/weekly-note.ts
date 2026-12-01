import {
  LAUNCHPAD_BY_SLUG,
  type CohortPoint,
  type LaunchpadLeaderboardRow,
  type SurvivalHorizonStat,
  type TierCapabilityReport,
  type TokenWithOutcome,
  type WeeklyInsightNote,
} from "../contracts";
import {
  computeMedian,
  computeSurvivalHorizonStat,
  summarizeOverallOutcomeCounts,
} from "./aggregations";
import { roundTo } from "./formula";

export interface WeeklyInsightNoteInput {
  tokens: readonly TokenWithOutcome[];
  leaderboard: readonly LaunchpadLeaderboardRow[];
  weeklyCohorts: readonly CohortPoint[];
  tierReport: TierCapabilityReport;
  solPriceUsd: number | null;
  asOfIso: string;
}

function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return `$${value.toFixed(0)}`;
}

function formatHorizonStat(label: string, stat: SurvivalHorizonStat): string {
  if (stat.eligibleCount === 0 || stat.ratePct === null) {
    return `${label}: N/A (0 eligible tokens)`;
  }
  return `${label}: ${stat.ratePct.toFixed(1)}% (${stat.survivedCount}/${stat.eligibleCount})`;
}

function selectTopSurvivalLaunchpad(
  leaderboard: readonly LaunchpadLeaderboardRow[],
): LaunchpadLeaderboardRow | null {
  const populated = leaderboard.filter((r) => r.totalTokens > 0);
  if (populated.length === 0) return null;

  const eligible7d = populated.filter(
    (r) => r.survival7d.eligibleCount > 0 && r.survival7d.ratePct !== null,
  );
  if (eligible7d.length > 0) {
    return [...eligible7d].sort((a, b) => {
      const rateDiff = (b.survival7d.ratePct ?? -1) - (a.survival7d.ratePct ?? -1);
      if (rateDiff !== 0) return rateDiff;
      const eligDiff = b.survival7d.eligibleCount - a.survival7d.eligibleCount;
      if (eligDiff !== 0) return eligDiff;
      return (b.medianScore ?? -1) - (a.medianScore ?? -1);
    })[0];
  }

  const eligible1d = populated.filter(
    (r) => r.survival1d.eligibleCount > 0 && r.survival1d.ratePct !== null,
  );
  if (eligible1d.length > 0) {
    return [...eligible1d].sort((a, b) => {
      const rateDiff = (b.survival1d.ratePct ?? -1) - (a.survival1d.ratePct ?? -1);
      if (rateDiff !== 0) return rateDiff;
      const eligDiff = b.survival1d.eligibleCount - a.survival1d.eligibleCount;
      if (eligDiff !== 0) return eligDiff;
      return (b.medianScore ?? -1) - (a.medianScore ?? -1);
    })[0];
  }

  return null;
}

function buildTierCaveats(
  tierReport: TierCapabilityReport,
  totalTokens: number,
  reweightedCount: number,
): string[] {
  const caveats: string[] = [];

  if (reweightedCount > 0) {
    caveats.push(
      `${reweightedCount} of ${totalTokens} tokens were scored with proportional weight re-normalization because OHLCV candles or security/holder fields were absent; no missing metric was fabricated.`,
    );
  }

  if (tierReport.tier !== "analyst") {
    const gatedLabels = tierReport.features
      .filter((f) => !f.available)
      .map((f) => f.label);
    caveats.push(
      `Running on ${tierReport.tier} API tier (${tierReport.onchainHost}): sample reflects per-DEX pool lists and new_pools rather than exhaustive age-window sweeps. Analyst-gated features (${gatedLabels.join(", ")}) remain disabled until a CoinGecko Analyst API key is configured.`,
    );
  }

  return caveats;
}

/**
 * Generates an editorial, data-journalism weekly insight note derived strictly from
 * computed survival, leaderboard, and cohort statistics.
 */
export function generateWeeklyInsightNote(
  input: WeeklyInsightNoteInput,
): WeeklyInsightNote {
  const { tokens, leaderboard, weeklyCohorts, tierReport, solPriceUsd, asOfIso } =
    input;
  const asOfDate = asOfIso.length >= 10 ? asOfIso.slice(0, 10) : "Unknown date";
  const populatedRows = leaderboard.filter((r) => r.totalTokens > 0);
  const activeLaunchpads = populatedRows.length;

  if (tokens.length === 0) {
    const caveats = [
      "No token pools are currently loaded in storage; survival rates, median scores, and cohort curves remain null until real CoinGecko / GeckoTerminal data is synced.",
      ...buildTierCaveats(tierReport, 0, 0),
    ];
    return {
      generatedAt: asOfIso,
      asOfDate,
      headline: "No Solana launchpad snapshots synced yet",
      summaryParagraph:
        "No Solana launchpad pools are currently stored. Run a sync against CoinGecko / GeckoTerminal to score pools, measure 1d/7d/30d survival horizons, and generate launchpad cohort telemetry.",
      bullets: [],
      dataCaveats: caveats,
      statsSnapshot: {
        totalTokens: 0,
        activeLaunchpads: 0,
        solPriceUsd,
        topSurvivalLaunchpad: null,
        overallSurvival1dPct: null,
        overallSurvival7dPct: null,
        overallSurvival30dPct: null,
        medianScoreOverall: null,
      },
    };
  }

  const outcomes = tokens.map((t) => t.outcome);
  const totalTokens = tokens.length;
  const s1d = computeSurvivalHorizonStat(outcomes, "1d");
  const s7d = computeSurvivalHorizonStat(outcomes, "7d");
  const s30d = computeSurvivalHorizonStat(outcomes, "30d");
  const rawMedianScore = computeMedian(outcomes.map((o) => o.score));
  const medianScoreOverall =
    rawMedianScore === null ? null : roundTo(rawMedianScore, 1);

  const outcomeCounts = summarizeOverallOutcomeCounts(tokens);
  const deadCount = outcomeCounts.dead;
  const zombieCount = outcomeCounts.zombie;
  const survivingCount = outcomeCounts.surviving;
  const thrivingCount = outcomeCounts.thriving;
  const deadOrZombieCount = deadCount + zombieCount;
  const deadOrZombiePct = roundTo((deadOrZombieCount / totalTokens) * 100, 1);
  const healthyPct = roundTo(
    ((survivingCount + thrivingCount) / totalTokens) * 100,
    1,
  );

  const topSurvivalRow = selectTopSurvivalLaunchpad(populatedRows);
  const topSurvivalLaunchpad = topSurvivalRow ? topSurvivalRow.shortName : null;

  const sortedByScore = [...populatedRows].sort(
    (a, b) => (b.medianScore ?? -1) - (a.medianScore ?? -1),
  );
  const bestScoreRow = sortedByScore[0] ?? null;
  const worstScoreRow =
    sortedByScore.length > 1 ? sortedByScore[sortedByScore.length - 1] : null;

  let headline: string;
  if (s7d.eligibleCount > 0 && s7d.ratePct !== null) {
    headline = `${s7d.ratePct.toFixed(1)}% 7-day survival across ${activeLaunchpads} Solana launchpads as ${deadOrZombiePct.toFixed(1)}% of tracked pools stall or die`;
  } else if (s1d.eligibleCount > 0 && s1d.ratePct !== null) {
    headline = `${s1d.ratePct.toFixed(1)}% 24-hour survival across ${totalTokens} tracked Solana pools on ${activeLaunchpads} launchpads`;
  } else {
    headline = `Median score ${medianScoreOverall?.toFixed(1) ?? "N/A"}/100 across ${totalTokens} newly launched Solana pools on ${activeLaunchpads} launchpads`;
  }

  const solClause =
    solPriceUsd !== null && Number.isFinite(solPriceUsd)
      ? ` with SOL spot at $${solPriceUsd.toFixed(2)}`
      : "";

  const summaryParagraph = `Across ${totalTokens} tracked Solana pools spanning ${activeLaunchpads} launchpad venues as of ${asOfDate}${solClause}, the composite median outcome score stands at ${medianScoreOverall?.toFixed(1) ?? "N/A"}/100. Only ${healthyPct.toFixed(1)}% of observed pools (${thrivingCount} thriving, ${survivingCount} surviving) maintain durable depth and trading flow, while ${deadOrZombiePct.toFixed(1)}% (${zombieCount} zombie, ${deadCount} dead) have decayed below survival thresholds.`;

  const bullets: string[] = [];

  // 1. Survival horizons (explicitly omitting claims where eligibleCount === 0)
  bullets.push(
    `Survival horizons — ${formatHorizonStat("1d", s1d)} · ${formatHorizonStat("7d", s7d)} · ${formatHorizonStat("30d", s30d)}.`,
  );

  // 2. Outcome distribution
  bullets.push(
    `Outcome breakdown: ${thrivingCount} thriving (${roundTo((thrivingCount / totalTokens) * 100, 1)}%), ${survivingCount} surviving (${roundTo((survivingCount / totalTokens) * 100, 1)}%), ${zombieCount} zombie (${roundTo((zombieCount / totalTokens) * 100, 1)}%), and ${deadCount} dead (${roundTo((deadCount / totalTokens) * 100, 1)}%).`,
  );

  // 3. Launchpad leader & dispersion
  if (topSurvivalRow) {
    const horizonText =
      topSurvivalRow.survival7d.eligibleCount > 0 &&
      topSurvivalRow.survival7d.ratePct !== null
        ? `${topSurvivalRow.survival7d.ratePct.toFixed(1)}% 7d survival (${topSurvivalRow.survival7d.survivedCount}/${topSurvivalRow.survival7d.eligibleCount})`
        : `${topSurvivalRow.survival1d.ratePct?.toFixed(1) ?? "N/A"}% 1d survival (${topSurvivalRow.survival1d.survivedCount}/${topSurvivalRow.survival1d.eligibleCount})`;
    const contrastText =
      worstScoreRow && worstScoreRow.launchpadSlug !== topSurvivalRow.launchpadSlug
        ? ` versus ${worstScoreRow.shortName} at median score ${worstScoreRow.medianScore?.toFixed(1) ?? "N/A"} (${worstScoreRow.outcomeCounts.dead} dead)`
        : "";
    bullets.push(
      `Launchpad dispersion: ${topSurvivalRow.shortName} leads survival among eligible venues with ${horizonText} and median score ${topSurvivalRow.medianScore?.toFixed(1) ?? "N/A"}/100${contrastText}.`,
    );
  } else if (bestScoreRow) {
    const contrastText =
      worstScoreRow && worstScoreRow.launchpadSlug !== bestScoreRow.launchpadSlug
        ? `, while ${worstScoreRow.shortName} trails at ${worstScoreRow.medianScore?.toFixed(1) ?? "N/A"}/100 across ${worstScoreRow.totalTokens} pools`
        : "";
    bullets.push(
      `Venue dispersion: ${bestScoreRow.shortName} posts the highest median score (${bestScoreRow.medianScore?.toFixed(1) ?? "N/A"}/100 across ${bestScoreRow.totalTokens} pools)${contrastText}; all tracked pools are currently under 24h old for horizon survival checks.`,
    );
  }

  // 4. Milestones & top performer
  const hit100k = outcomes.filter((o) => o.hitMcap100k).length;
  const hit1m = outcomes.filter((o) => o.hitMcap1m).length;
  const hit10m = outcomes.filter((o) => o.hitMcap10m).length;
  const topToken = [...tokens].sort((a, b) => {
    const scoreDiff = b.outcome.score - a.outcome.score;
    if (scoreDiff !== 0) return scoreDiff;
    return b.reserveUsd - a.reserveUsd;
  })[0];
  const topLpName =
    LAUNCHPAD_BY_SLUG[topToken.launchpadSlug]?.shortName ?? topToken.launchpadSlug;
  const milestone10mText = hit10m > 0 ? `, and ${hit10m} (${roundTo((hit10m / totalTokens) * 100, 1)}%) topped $10M` : "";
  bullets.push(
    `Valuation milestones: ${hit100k} of ${totalTokens} tokens (${roundTo((hit100k / totalTokens) * 100, 1)}%) reached $100k+ FDV/MCap, ${hit1m} (${roundTo((hit1m / totalTokens) * 100, 1)}%) crossed $1M+${milestone10mText}; top-scored pool is ${topToken.symbol} on ${topLpName} (${topToken.outcome.score.toFixed(1)}/100, ${formatUsd(topToken.reserveUsd)} reserve).`,
  );

  // 5. Liquidity, volume & time-to-death
  const medianReserve = computeMedian(tokens.map((t) => t.reserveUsd));
  const medianVol = computeMedian(tokens.map((t) => t.volume24hUsd));
  const deathDays = outcomes
    .map((o) => o.estimatedDaysToDeath)
    .filter((v): v is number => v !== null);
  const medianDeathDays = computeMedian(deathDays);
  const totalCohortVolume = weeklyCohorts.reduce(
    (acc, c) => acc + c.totalVolume24hUsd,
    0,
  );
  const deathText =
    medianDeathDays !== null
      ? ` Dead pools with OHLCV history lasted a median ${roundTo(medianDeathDays, 1)} days before sub-$100 daily volume.`
      : "";
  bullets.push(
    `Liquidity & flow: median pool holds ${formatUsd(medianReserve ?? 0)} in reserve with ${formatUsd(medianVol ?? 0)} in 24h volume (${formatUsd(totalCohortVolume)} combined 24h volume across ${weeklyCohorts.length} weekly cohorts).${deathText}`,
  );

  const reweightedCount = outcomes.filter((o) => o.reweighted).length;
  const dataCaveats = [
    `Snapshot covers ${totalTokens} Solana pools across ${activeLaunchpads} launchpads as of ${asOfDate}.`,
    ...buildTierCaveats(tierReport, totalTokens, reweightedCount),
  ];

  return {
    generatedAt: asOfIso,
    asOfDate,
    headline,
    summaryParagraph,
    bullets,
    dataCaveats,
    statsSnapshot: {
      totalTokens,
      activeLaunchpads,
      solPriceUsd,
      topSurvivalLaunchpad,
      overallSurvival1dPct: s1d.ratePct,
      overallSurvival7dPct: s7d.ratePct,
      overallSurvival30dPct: s30d.ratePct,
      medianScoreOverall,
    },
  };
}
