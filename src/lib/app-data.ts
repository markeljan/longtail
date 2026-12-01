import "server-only";

import {
  LAUNCHPAD_BY_SLUG,
  type CohortOgData,
  type DashboardPageData,
  type LaunchpadOgData,
  type LaunchpadPageData,
  type LaunchpadSlug,
  type ScoringFormulaSpec,
  type TokenPageData,
  buildTierCapabilityReport,
} from "./contracts";

/**
 * Server-side application data loader.
 *
 * Phase 2 Gate stub: returns strictly empty (zero-fabricated) state while
 * `@scoring`, `@data`, and `@web` build in parallel. Replaced at Phase 3
 * integration to read live SQLite snapshots and compute real outcomes.
 */

const PLACEHOLDER_FORMULA: ScoringFormulaSpec = {
  version: "1.0.0",
  scale: { min: 0, max: 100 },
  survivalDefinition: {
    minReserveUsd: 1000,
    minVolume24hUsd: 100,
    minTx24h: 3,
    summary:
      "A token is considered alive at its current age if pool liquidity is >= $1,000 USD and 24h activity is >= $100 USD across >= 3 transactions.",
  },
  outcomeThresholds: {
    thriving: "Score >= 70 with reserve >= $25,000 and 24h volume >= $10,000",
    surviving: "Score >= 45 with reserve >= $5,000 and 24h volume >= $500",
    zombie: "Not dead, but fails surviving liquidity, volume, or composite score thresholds",
    dead: "Reserve < $1,000 OR (24h volume < $100 and 24h transactions <= 2) OR score < 15",
  },
  reweightingPolicy:
    "When optional OHLCV or holder/security fields are absent on the current API tier, unavailable components are excluded and remaining weights are re-normalized proportionally to sum to 100%. No missing value is ever fabricated.",
  components: [],
};

export function getScoringFormulaSpec(): ScoringFormulaSpec {
  return PLACEHOLDER_FORMULA;
}

export async function getDashboardData(): Promise<DashboardPageData> {
  const tierReport = buildTierCapabilityReport("public");
  return {
    asOfIso: null,
    solPriceUsd: null,
    tierReport,
    latestSync: null,
    totalTokens: 0,
    activeLaunchpadCount: 0,
    overallOutcomeCounts: { dead: 0, zombie: 0, surviving: 0, thriving: 0 },
    overallSurvival1d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    overallSurvival7d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    overallSurvival30d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    overallMedianScore: null,
    leaderboard: [],
    weeklyCohorts: [],
    dailyCohorts: [],
    formulaSpec: PLACEHOLDER_FORMULA,
    weeklyNote: {
      generatedAt: new Date(0).toISOString(),
      asOfDate: "No snapshot synced",
      headline: "No Solana launchpad snapshots synced yet",
      summaryParagraph:
        "Run `bun run sync` to ingest real Solana launchpad pool data from CoinGecko / GeckoTerminal into local SQLite.",
      bullets: [],
      dataCaveats: [
        "Database is empty until `bun run sync` has been executed.",
      ],
      statsSnapshot: {
        totalTokens: 0,
        activeLaunchpads: 0,
        solPriceUsd: null,
        topSurvivalLaunchpad: null,
        overallSurvival1dPct: null,
        overallSurvival7dPct: null,
        overallSurvival30dPct: null,
        medianScoreOverall: null,
      },
    },
    topThrivingTokens: [],
    notableDeadTokens: [],
  };
}

export async function getLaunchpadPageData(
  slug: LaunchpadSlug,
): Promise<LaunchpadPageData | null> {
  const launchpad = LAUNCHPAD_BY_SLUG[slug];
  if (!launchpad) return null;
  const tierReport = buildTierCapabilityReport("public");
  return {
    launchpad,
    asOfIso: null,
    tierReport,
    summary: {
      launchpadSlug: slug,
      launchpadName: launchpad.name,
      shortName: launchpad.shortName,
      venueType: launchpad.venueType,
      accentColor: launchpad.accentColor,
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
    },
    weeklyCohorts: [],
    dailyCohorts: [],
    tokens: [],
    formulaSpec: PLACEHOLDER_FORMULA,
  };
}

export async function getTokenPageData(
  _address: string,
): Promise<TokenPageData | null> {
  void _address;
  return null;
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
  _cohortKey: string,
): Promise<CohortOgData | null> {
  void _cohortKey;
  return null;
}
