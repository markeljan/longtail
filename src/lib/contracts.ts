/**
 * Shared domain contracts for Launchpad Survival (Solana × CoinGecko API).
 *
 * Intentionally runtime-agnostic (no `server-only`, `node:sqlite`, or fetch imports)
 * so pure scoring modules, storage adapters, server pages, and client components
 * can share a single canonical set of types and launchpad metadata.
 */

export type ApiTier = "public" | "demo" | "analyst";

export type DataSourceTag =
  | "coingecko-pro"
  | "coingecko-public"
  | "geckoterminal-public";

export type LaunchpadVenueType = "bonding_curve" | "graduated_amm";

export type LaunchpadSlug =
  | "pump-fun"
  | "pumpswap"
  | "raydium-launchlab"
  | "letsbonk-fun"
  | "meteora-dbc"
  | "bags-fm"
  | "moonshot"
  | "moonit"
  | "stonkfun"
  | "boop-fun"
  | "daos-fun"
  | "virtuals-solana"
  | "printr-v2";

export interface LaunchpadDefinition {
  slug: LaunchpadSlug;
  dexId: string;
  name: string;
  shortName: string;
  venueType: LaunchpadVenueType;
  description: string;
  accentColor: string;
  graduationDexId?: string;
  parentLaunchpadSlug?: LaunchpadSlug;
  mintSuffix?: string;
}

/**
 * Verified active Solana launchpads observed in CoinGecko / GeckoTerminal
 * `GET /networks/solana/dexes` and per-DEX pool probes (see docs/api-matrix.md).
 */
export const SOLANA_LAUNCHPADS: readonly LaunchpadDefinition[] = [
  {
    slug: "pump-fun",
    dexId: "pump-fun",
    name: "Pump.fun",
    shortName: "Pump.fun",
    venueType: "bonding_curve",
    description:
      "Solana's largest bonding-curve token launchpad; tokens graduate to PumpSwap upon curve completion.",
    accentColor: "#10b981",
    graduationDexId: "pumpswap",
    mintSuffix: "pump",
  },
  {
    slug: "pumpswap",
    dexId: "pumpswap",
    name: "PumpSwap (Pump.fun Graduated)",
    shortName: "PumpSwap",
    venueType: "graduated_amm",
    description:
      "Native AMM destination for graduated Pump.fun tokens, tracking post-graduation survival and retention.",
    accentColor: "#34d399",
    parentLaunchpadSlug: "pump-fun",
    mintSuffix: "pump",
  },
  {
    slug: "raydium-launchlab",
    dexId: "raydium-launchlab",
    name: "Raydium Launchlab",
    shortName: "Launchlab",
    venueType: "bonding_curve",
    description:
      "Raydium's native Solana token launchpad with direct Raydium AMM migration paths.",
    accentColor: "#38bdf8",
  },
  {
    slug: "letsbonk-fun",
    dexId: "letsbonk-fun",
    name: "letsbonk.fun",
    shortName: "letsbonk",
    venueType: "bonding_curve",
    description:
      "BONK-ecosystem Solana launchpad pairing launches against SOL, BONK, and USD1.",
    accentColor: "#f59e0b",
    mintSuffix: "bonk",
  },
  {
    slug: "meteora-dbc",
    dexId: "meteora-dbc",
    name: "Meteora DBC",
    shortName: "Meteora DBC",
    venueType: "bonding_curve",
    description:
      "Meteora Dynamic Bonding Curve infrastructure powering multi-frontend launches that migrate to Meteora DAMM V2.",
    accentColor: "#a78bfa",
    graduationDexId: "meteora-damm-v2",
  },
  {
    slug: "bags-fm",
    dexId: "bags-fm",
    name: "Bags.fm",
    shortName: "Bags.fm",
    venueType: "bonding_curve",
    description:
      "Creator-fee Solana launchpad issuing BAGS-suffixed mints with creator royalty mechanics.",
    accentColor: "#22d3ee",
    mintSuffix: "BAGS",
  },
  {
    slug: "moonshot",
    dexId: "moonshot",
    name: "Moonshot",
    shortName: "Moonshot",
    venueType: "bonding_curve",
    description:
      "DEX Screener-integrated Solana launchpad with SOL and USDC bonding-curve launches.",
    accentColor: "#f472b6",
    mintSuffix: "moon",
  },
  {
    slug: "moonit",
    dexId: "moonit",
    name: "Moonit",
    shortName: "Moonit",
    venueType: "bonding_curve",
    description:
      "Solana meme-token bonding curve venue issuing moon-suffixed mints.",
    accentColor: "#fb7185",
    mintSuffix: "moon",
  },
  {
    slug: "stonkfun",
    dexId: "stonkfun",
    name: "StonkFun",
    shortName: "StonkFun",
    venueType: "bonding_curve",
    description:
      "Solana launchpad pairing token curves against STONK and SOL.",
    accentColor: "#fbbf24",
  },
  {
    slug: "boop-fun",
    dexId: "boop-fun",
    name: "Boop.fun",
    shortName: "Boop.fun",
    venueType: "bonding_curve",
    description:
      "Solana token launchpad issuing boop-suffixed mints (historically active cohort).",
    accentColor: "#c084fc",
    mintSuffix: "boop",
  },
  {
    slug: "daos-fun",
    dexId: "daos-fun",
    name: "Daos.fun",
    shortName: "Daos.fun",
    venueType: "bonding_curve",
    description:
      "Solana fund/DAO token launchpad issuing daos-suffixed mints.",
    accentColor: "#60a5fa",
    mintSuffix: "daos",
  },
  {
    slug: "virtuals-solana",
    dexId: "virtuals-solana",
    name: "Virtuals (Solana)",
    shortName: "Virtuals",
    venueType: "bonding_curve",
    description:
      "AI-agent token launchpad on Solana quoting against VIRTUAL.",
    accentColor: "#2dd4bf",
    mintSuffix: "virt",
  },
  {
    slug: "printr-v2",
    dexId: "printr-v2",
    name: "Printr V2",
    shortName: "Printr V2",
    venueType: "bonding_curve",
    description:
      "Solana bonding-curve launchpad issuing brrr-suffixed mints.",
    accentColor: "#f97316",
    mintSuffix: "brrr",
  },
] as const;

/**
 * Additional Solana launchpad DEX IDs returned by `/networks/solana/dexes`
 * that currently returned 0 pools in live probes (tracked transparently).
 */
export const INACTIVE_SOLANA_LAUNCHPADS: readonly {
  dexId: string;
  name: string;
}[] = [
  { dexId: "heaven", name: "Heaven" },
  { dexId: "clanker-solana", name: "Clanker (Solana)" },
  { dexId: "wavebreak", name: "Wavebreak" },
  { dexId: "token-mill", name: "Token Mill" },
  { dexId: "memefun", name: "Meme.fun" },
] as const;

export const LAUNCHPAD_BY_SLUG: Readonly<Record<LaunchpadSlug, LaunchpadDefinition>> =
  Object.fromEntries(
    SOLANA_LAUNCHPADS.map((lp) => [lp.slug, lp]),
  ) as Record<LaunchpadSlug, LaunchpadDefinition>;

export function isLaunchpadSlug(value: string): value is LaunchpadSlug {
  return Object.prototype.hasOwnProperty.call(LAUNCHPAD_BY_SLUG, value);
}

export function getLaunchpadByDexId(dexId: string): LaunchpadDefinition | null {
  return SOLANA_LAUNCHPADS.find((lp) => lp.dexId === dexId) ?? null;
}

export interface AnalystGateFeature {
  id:
    | "megafilter_cohorts"
    | "top_holders_table"
    | "holders_history_chart"
    | "onchain_categories"
    | "extended_ohlcv_history";
  label: string;
  endpoint: string;
  available: boolean;
  impact: string;
}

export interface TierCapabilityReport {
  tier: ApiTier;
  keyConfigured: boolean;
  onchainHost: string;
  marketHost: string;
  features: AnalystGateFeature[];
}

export function buildTierCapabilityReport(tier: ApiTier): TierCapabilityReport {
  const analystUnlocked = tier === "analyst";
  const keyConfigured = tier !== "public";
  return {
    tier,
    keyConfigured,
    onchainHost: analystUnlocked
      ? "https://pro-api.coingecko.com/api/v3/onchain"
      : tier === "demo"
        ? "https://api.coingecko.com/api/v3/onchain"
        : "https://api.geckoterminal.com/api/v2",
    marketHost: analystUnlocked
      ? "https://pro-api.coingecko.com/api/v3"
      : "https://api.coingecko.com/api/v3",
    features: [
      {
        id: "megafilter_cohorts",
        label: "Megafilter Cohort Sweeps",
        endpoint: "GET /onchain/pools/megafilter",
        available: analystUnlocked,
        impact: analystUnlocked
          ? "Unbiased server-side cohort slicing by pool creation age, liquidity, and DEX across Solana."
          : "Pending Analyst key: current sync uses per-DEX pools + new_pools (top/recent pools per launchpad rather than exhaustive age-window sweeps).",
      },
      {
        id: "top_holders_table",
        label: "Top-40 Wallet Concentration & PnL",
        endpoint: "GET /onchain/networks/solana/tokens/{address}/top_holders",
        available: analystUnlocked,
        impact: analystUnlocked
          ? "Individual top-40 holder addresses, labels, USD balances, and optional PnL."
          : "Pending Analyst key: token views use aggregate holder count and top-10/11-20/21-40 distribution buckets from /tokens/{address}/info.",
      },
      {
        id: "holders_history_chart",
        label: "Historical Holder Count Curve",
        endpoint: "GET /onchain/networks/solana/tokens/{address}/holders_chart",
        available: analystUnlocked,
        impact: analystUnlocked
          ? "7-day, 30-day, and max holder growth/attrition time series."
          : "Pending Analyst key: single point-in-time holder count is captured per snapshot.",
      },
      {
        id: "onchain_categories",
        label: "Onchain Launchpad Categories",
        endpoint: "GET /onchain/categories",
        available: analystUnlocked,
        impact: analystUnlocked
          ? "CoinGecko onchain category taxonomy and category-filtered pools."
          : "Pending Analyst key: launchpads are separated directly via verified Solana DEX IDs.",
      },
      {
        id: "extended_ohlcv_history",
        label: "Deep OHLCV (>6 months)",
        endpoint: "GET /onchain/networks/solana/pools/{address}/ohlcv/day",
        available: analystUnlocked,
        impact: analystUnlocked
          ? "Full historical candles back to Sept 2021 at 500 req/min."
          : "Pending Analyst key: daily/hourly OHLCV covers up to 6 months on keyless GeckoTerminal rate limits.",
      },
    ],
  };
}

export interface OhlcvCandle {
  timestampSec: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
}

export interface TopHolderEntry {
  rank: number;
  address: string;
  label: string | null;
  percentage: number | null;
  valueUsd: number | null;
  explorerUrl: string | null;
  realizedPnlUsd?: number | null;
  unrealizedPnlUsd?: number | null;
  averageBuyPriceUsd?: number | null;
  totalBuyCount?: number | null;
  totalSellCount?: number | null;
}

export interface TokenSecurityAndHolders {
  holdersCount: number | null;
  top10HolderPct: number | null;
  holders11To20Pct: number | null;
  holders21To40Pct: number | null;
  holdersRestPct: number | null;
  holdersLastUpdated: string | null;
  mintAuthority: "yes" | "no" | null;
  freezeAuthority: "yes" | "no" | null;
  developerAddress: string | null;
  developerHoldingPct: number | null;
  gtScore: number | null;
  gtVerified: boolean | null;
  isHoneypot: string | null;
  isNsfw: boolean | null;
  graduationPct: number | null;
  graduationCompleted: boolean | null;
  graduationCompletedAt: string | null;
  migratedDestinationPoolAddress: string | null;
  coingeckoCoinId: string | null;
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  discordUrl: string | null;
  description: string | null;
  /** Strictly Analyst-key-gated (`top_holders`); null when unavailable. */
  topHoldersDetailed: TopHolderEntry[] | null;
}

export interface TokenPoolRecord {
  tokenAddress: string;
  poolAddress: string;
  launchpadSlug: LaunchpadSlug;
  dexId: string;
  name: string;
  symbol: string;
  poolName: string;
  imageUrl: string | null;
  quoteTokenSymbol: string;
  poolCreatedAt: string;
  snapshotAt: string;
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  /** Uses marketCapUsd when non-null, otherwise fdvUsd. */
  effectiveValuationUsd: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  volume6hUsd: number | null;
  volume1hUsd: number | null;
  txBuys24h: number;
  txSells24h: number;
  uniqueTraders24h: number | null;
  priceChange24hPct: number | null;
  lockedLiquidityPct: number | null;
  securityAndHolders: TokenSecurityAndHolders | null;
  dataSource: DataSourceTag;
}

export interface TokenSnapshotPoint {
  tokenAddress: string;
  poolAddress: string;
  capturedAt: string;
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  txBuys24h: number;
  txSells24h: number;
  uniqueTraders24h: number | null;
}

export type OutcomeClass = "dead" | "zombie" | "surviving" | "thriving";

/**
 * Single source of truth for the outcome-class thresholds used by
 * `classifyOutcome` (src/lib/scoring/formula.ts) and every piece of UI copy
 * that states them. Change a number here and the classifier and the text move together.
 */
export const OUTCOME_THRESHOLDS = {
  /** Snapshot liveness (`isAliveNow`). */
  alive: { minReserveUsd: 1_000, minVolume24hUsd: 100, minTx24h: 3 },
  /** Dead when reserve < minReserveUsd, OR (volume < minVolume24hUsd AND tx <= maxTx24h), OR score < minScore. */
  dead: { minReserveUsd: 1_000, minVolume24hUsd: 100, maxTx24h: 2, minScore: 15 },
  thriving: { minScore: 70, minReserveUsd: 25_000, minVolume24hUsd: 10_000 },
  surviving: { minScore: 45, minReserveUsd: 5_000, minVolume24hUsd: 500 },
} as const;

/** "$1K", "$25K", "$500", "$2.5K" — compact USD for threshold copy. */
export function formatThresholdUsd(value: number): string {
  if (value >= 1_000_000) return `$${value / 1_000_000}M`;
  if (value >= 1_000) return `$${value / 1_000}K`;
  return `$${value}`;
}

const T = OUTCOME_THRESHOLDS;
const usd = formatThresholdUsd;

/** Plain-English threshold sentences generated from OUTCOME_THRESHOLDS. */
export const OUTCOME_THRESHOLD_TEXT: Readonly<Record<OutcomeClass, string>> = {
  thriving: `Not dead, score >= ${T.thriving.minScore}, liquidity >= ${usd(T.thriving.minReserveUsd)} and 24h volume >= ${usd(T.thriving.minVolume24hUsd)}.`,
  surviving: `Not dead or thriving, score >= ${T.surviving.minScore}, liquidity >= ${usd(T.surviving.minReserveUsd)} and 24h volume >= ${usd(T.surviving.minVolume24hUsd)}.`,
  zombie: `Not dead, but short of the surviving bar (score >= ${T.surviving.minScore}, liquidity >= ${usd(T.surviving.minReserveUsd)}, 24h volume >= ${usd(T.surviving.minVolume24hUsd)}).`,
  dead: `Liquidity < ${usd(T.dead.minReserveUsd)}, OR 24h volume < ${usd(T.dead.minVolume24hUsd)} with <= ${T.dead.maxTx24h} trades, OR score < ${T.dead.minScore}.`,
};

export const ALIVE_DEFINITION_TEXT = `A token is alive at snapshot time if liquidity >= ${usd(T.alive.minReserveUsd)} AND (24h volume >= ${usd(T.alive.minVolume24hUsd)} OR 24h trades >= ${T.alive.minTx24h}).`;

export interface OutcomeClassMeta {
  key: OutcomeClass;
  label: string;
  shortLabel: string;
  description: string;
  colorHex: string;
}

export const OUTCOME_CLASS_META: Readonly<Record<OutcomeClass, OutcomeClassMeta>> = {
  thriving: {
    key: "thriving",
    label: "Thriving",
    shortLabel: "Thriving",
    description:
      `Strong liquidity depth and sustained trading. ${OUTCOME_THRESHOLD_TEXT.thriving}`,
    colorHex: "#4aba6a",
  },
  surviving: {
    key: "surviving",
    label: "Surviving",
    shortLabel: "Surviving",
    description:
      `Meaningful tradable liquidity and volume beyond launch hype. ${OUTCOME_THRESHOLD_TEXT.surviving}`,
    colorHex: "#4a90b8",
  },
  zombie: {
    key: "zombie",
    label: "Zombie",
    shortLabel: "Zombie",
    description:
      `Residual liquidity or trickle trades. ${OUTCOME_THRESHOLD_TEXT.zombie}`,
    colorHex: "#d98a22",
  },
  dead: {
    key: "dead",
    label: "Dead",
    shortLabel: "Dead",
    description:
      `Drained, untraded or collapsed. ${OUTCOME_THRESHOLD_TEXT.dead}`,
    colorHex: "#d13b30",
  },
};

export type ScoreComponentKey =
  | "liquidity"
  | "valuation"
  | "volume"
  | "drawdown"
  | "holdersSecurity";

export interface ScoreComponentBreakdown {
  key: ScoreComponentKey;
  label: string;
  rawValueLabel: string;
  available: boolean;
  baseWeight: number;
  effectiveWeight: number;
  subScore: number | null;
  weightedContribution: number;
  missingReason?: string;
}

export interface ScoredTokenOutcome {
  tokenAddress: string;
  poolAddress: string;
  launchpadSlug: LaunchpadSlug;
  /** UTC YYYY-MM-DD derived from poolCreatedAt */
  cohortDay: string;
  /** UTC Monday YYYY-MM-DD representing the launch cohort week */
  cohortWeek: string;
  ageDays: number;
  outcomeClass: OutcomeClass;
  /** Deterministic 0-100 composite success score */
  score: number;
  components: ScoreComponentBreakdown[];
  reweighted: boolean;
  peakPriceUsd: number | null;
  launchPriceUsd: number | null;
  athDrawdownPct: number | null;
  returnSinceLaunchPct: number | null;
  peakValuationUsd: number | null;
  /** Null when token is younger than the horizon; never fabricated */
  survived1d: boolean | null;
  survived7d: boolean | null;
  survived30d: boolean | null;
  /** Estimated days from launch to last active candle for dead tokens with OHLCV */
  estimatedDaysToDeath: number | null;
  hitMcap100k: boolean;
  hitMcap1m: boolean;
  hitMcap10m: boolean;
  scoredAt: string;
}

export interface TokenWithOutcome extends TokenPoolRecord {
  outcome: ScoredTokenOutcome;
}

export interface ScoringFormulaComponentSpec {
  key: ScoreComponentKey;
  label: string;
  baseWeight: number;
  optional: boolean;
  description: string;
  benchmarks: string;
}

export interface ScoringFormulaSpec {
  version: string;
  scale: { min: number; max: number };
  survivalDefinition: {
    minReserveUsd: number;
    minVolume24hUsd: number;
    minTx24h: number;
    summary: string;
  };
  outcomeThresholds: {
    thriving: string;
    surviving: string;
    zombie: string;
    dead: string;
  };
  reweightingPolicy: string;
  components: ScoringFormulaComponentSpec[];
}

export interface SurvivalHorizonStat {
  eligibleCount: number;
  survivedCount: number;
  /** Null when eligibleCount === 0 (never fabricated) */
  ratePct: number | null;
}

export interface LaunchpadLeaderboardRow {
  launchpadSlug: LaunchpadSlug;
  launchpadName: string;
  shortName: string;
  venueType: LaunchpadVenueType;
  accentColor: string;
  totalTokens: number;
  survival1d: SurvivalHorizonStat;
  survival7d: SurvivalHorizonStat;
  survival30d: SurvivalHorizonStat;
  medianScore: number | null;
  medianOutcomeClass: OutcomeClass | null;
  outcomeCounts: Record<OutcomeClass, number>;
  milestoneShare100kPct: number | null;
  milestoneShare1mPct: number | null;
  milestoneShare10mPct: number | null;
  medianDaysToDeath: number | null;
  medianReserveUsd: number | null;
  medianVolume24hUsd: number | null;
  graduationRatePct: number | null;
  graduationSampleCount: number;
}

export interface CohortPoint {
  cohortKey: string;
  granularity: "day" | "week";
  launchpadSlug: LaunchpadSlug | "all";
  tokenCount: number;
  survival1d: SurvivalHorizonStat;
  survival7d: SurvivalHorizonStat;
  survival30d: SurvivalHorizonStat;
  medianScore: number | null;
  outcomeCounts: Record<OutcomeClass, number>;
  totalReserveUsd: number;
  totalVolume24hUsd: number;
}

export interface WeeklyInsightNote {
  generatedAt: string;
  asOfDate: string;
  headline: string;
  summaryParagraph: string;
  bullets: string[];
  dataCaveats: string[];
  statsSnapshot: {
    totalTokens: number;
    activeLaunchpads: number;
    solPriceUsd: number | null;
    topSurvivalLaunchpad: string | null;
    overallSurvival1dPct: number | null;
    overallSurvival7dPct: number | null;
    overallSurvival30dPct: number | null;
    medianScoreOverall: number | null;
  };
}

export interface SyncRunRecord {
  id?: number;
  startedAt: string;
  finishedAt: string;
  tier: ApiTier;
  status: "success" | "partial" | "error";
  tokensSynced: number;
  ohlcvPoolsSynced: number;
  tokenInfosSynced: number;
  launchpadsCovered: LaunchpadSlug[];
  solPriceUsd: number | null;
  notes: string | null;
}

export interface TokenQueryFilter {
  launchpadSlug?: LaunchpadSlug;
  outcomeClass?: OutcomeClass;
  cohortWeek?: string;
  limit?: number;
  offset?: number;
}

export interface CacheEntryRecord {
  cacheKey: string;
  payloadJson: string;
  fetchedAt: string;
  expiresAt: string;
}

/**
 * Swappable persistence boundary.
 * Backed by local SQLite (`node:sqlite`) now; async signatures allow dropping in
 * hosted Postgres without changing any caller in `scripts/` or `src/app/`.
 */
export interface StorageAdapter {
  init(): Promise<void>;
  close(): Promise<void>;
  upsertTokenPools(records: TokenPoolRecord[]): Promise<void>;
  insertSnapshots(snapshots: TokenSnapshotPoint[]): Promise<void>;
  upsertOhlcvCandles(
    poolAddress: string,
    timeframe: "day" | "hour",
    candles: OhlcvCandle[],
  ): Promise<void>;
  upsertScoredOutcomes(outcomes: ScoredTokenOutcome[]): Promise<void>;
  recordSyncRun(run: SyncRunRecord): Promise<void>;
  setMetadata(key: string, value: string): Promise<void>;
  getMetadata(key: string): Promise<string | null>;
  getTokenPool(tokenAddress: string): Promise<TokenPoolRecord | null>;
  listTokenPools(filter?: {
    launchpadSlug?: LaunchpadSlug;
    limit?: number;
    offset?: number;
  }): Promise<TokenPoolRecord[]>;
  getTokenWithOutcome(tokenAddress: string): Promise<TokenWithOutcome | null>;
  listTokensWithOutcomes(filter?: TokenQueryFilter): Promise<TokenWithOutcome[]>;
  getOhlcvCandles(
    poolAddress: string,
    timeframe: "day" | "hour",
  ): Promise<OhlcvCandle[]>;
  /** Number of stored candles per pool address for one timeframe. */
  countOhlcvCandlesByPool(timeframe: "day" | "hour"): Promise<Map<string, number>>;
  getSnapshots(tokenAddress: string): Promise<TokenSnapshotPoint[]>;
  getLatestSyncRun(dataOnly?: boolean): Promise<SyncRunRecord | null>;
  listRecentSyncRuns(limit?: number): Promise<SyncRunRecord[]>;
  getCacheEntry(cacheKey: string): Promise<CacheEntryRecord | null>;
  setCacheEntry(
    cacheKey: string,
    payloadJson: string,
    fetchedAt: string,
    expiresAt: string,
  ): Promise<void>;
  upsertTokenHoldersChart?(
    tokenAddress: string,
    days: "7" | "30" | "max",
    points: HolderChartPoint[],
    fetchedAt: string,
  ): Promise<void>;
  getTokenHoldersChart?(
    tokenAddress: string,
    days: "7" | "30" | "max",
  ): Promise<{ points: HolderChartPoint[]; fetchedAt: string } | null>;
  upsertTokenTopTraders?(
    tokenAddress: string,
    traders: TokenTopTraderEntry[],
    fetchedAt: string,
  ): Promise<void>;
  getTokenTopTraders?(
    tokenAddress: string,
  ): Promise<{ traders: TokenTopTraderEntry[]; fetchedAt: string } | null>;
  searchTokens?(query: string, limit?: number): Promise<TokenDirectoryEntry[]>;
}

/**
 * Page-level server view-model DTOs shared between Coordinator wiring (`src/lib/app-data.ts`)
 * and `@web` App Router pages & OG share card routes.
 */
import type {
  CopycatSwarm,
  LaunchpadTrenchRow,
  TrenchDaySummary,
  TrenchToken,
  TrenchVerdict,
} from "./scoring/trench";

export interface TokenDirectoryEntry {
  tokenAddress: string;
  symbol: string;
  name: string;
  launchpadSlug: LaunchpadSlug;
  outcomeClass: OutcomeClass;
  verdict: TrenchVerdict;
  score: number;
  reserveUsd: number;
}

export interface DashboardPageData {
  asOfIso: string | null;
  solPriceUsd: number | null;
  tierReport: TierCapabilityReport;
  latestSync: SyncRunRecord | null;
  totalTokens: number;
  activeLaunchpadCount: number;
  overallOutcomeCounts: Record<OutcomeClass, number>;
  overallSurvival1d: SurvivalHorizonStat;
  overallSurvival7d: SurvivalHorizonStat;
  overallSurvival30d: SurvivalHorizonStat;
  overallMedianScore: number | null;
  leaderboard: LaunchpadLeaderboardRow[];
  weeklyCohorts: CohortPoint[];
  dailyCohorts: CohortPoint[];
  formulaSpec: ScoringFormulaSpec;
  weeklyNote: WeeklyInsightNote;
  topThrivingTokens: TokenWithOutcome[];
  notableDeadTokens: TokenWithOutcome[];
  tokenDirectory: TokenDirectoryEntry[];
  trenchTokens: TrenchToken[];
  trenchSummary: TrenchDaySummary;
  copycatSwarms: CopycatSwarm[];
  launchpadTrenchRows: LaunchpadTrenchRow[];
}

export interface LaunchpadPageData {
  launchpad: LaunchpadDefinition;
  asOfIso: string | null;
  solPriceUsd: number | null;
  tierReport: TierCapabilityReport;
  summary: LaunchpadLeaderboardRow;
  weeklyCohorts: CohortPoint[];
  dailyCohorts: CohortPoint[];
  tokens: TokenWithOutcome[];
  trenchTokens: TrenchToken[];
  trenchSummary: TrenchDaySummary;
  copycatSwarms: CopycatSwarm[];
  formulaSpec: ScoringFormulaSpec;
  tokenDirectory: TokenDirectoryEntry[];
}

export interface TokenPageData {
  token: TokenWithOutcome;
  trenchToken: TrenchToken;
  cloneSiblings: TrenchToken[];
  launchpad: LaunchpadDefinition;
  asOfIso: string | null;
  solPriceUsd: number | null;
  tierReport: TierCapabilityReport;
  dailyOhlcv: OhlcvCandle[];
  hourlyOhlcv: OhlcvCandle[];
  snapshots: TokenSnapshotPoint[];
  holdersChart?: HolderChartPoint[];
  topTraders?: TokenTopTraderEntry[];
  liveTrades?: PoolTradeEntry[];
  formulaSpec: ScoringFormulaSpec;
  tokenDirectory: TokenDirectoryEntry[];
}

export interface PoolTradeEntry {
  id: string;
  blockNumber: number | null;
  blockTimestamp: string;
  timestampSec: number;
  txHash: string;
  walletAddress: string;
  kind: "buy" | "sell";
  volumeUsd: number;
  priceUsd: number | null;
  tokenAmount: number;
  isAnomalous: boolean;
  x4o2Identity?: X4o2TraderIdentity | null;
}

export interface TrenchMapNode {
  tokenAddress: string;
  poolAddress: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  launchpadSlug: LaunchpadSlug;
  launchpadName: string;
  verdict: TrenchVerdict;
  verdictReason: string;
  score: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  effectiveMcapUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number | null;
  tx24h: number;
  buys24h: number;
  sells24h: number;
  poolCreatedAt: string | null;
  graduationPct: number | null;
  copyClusterSymbol: string | null;
  copyClusterSize: number;
  isCopycat: boolean;
}

export interface LaunchpadOgData {
  launchpad: LaunchpadDefinition;
  summary: LaunchpadLeaderboardRow;
  trenchSummary: TrenchDaySummary;
  asOfDate: string;
  tier: ApiTier;
}

export interface CohortOgData {
  cohort: CohortPoint;
  trenchSummary: TrenchDaySummary;
  asOfDate: string;
  tier: ApiTier;
  topLaunchpads: Array<{
    name: string;
    tokenCount: number;
    survival7dPct: number | null;
    medianScore: number | null;
    survivorsCount: number;
    rugsCount: number;
    survivalRatePct: number;
  }>;
}

// ============================================================================
// Trench Wrapped, CoinGecko Analyst Wallet/Trader & Optional x4o2 Contracts
// ============================================================================

export type WrappedPeriod = "daily" | "weekly" | "monthly";

export const WRAPPED_PERIOD_DAYS: Readonly<Record<WrappedPeriod, number>> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

export function isWrappedPeriod(value: string): value is WrappedPeriod {
  return value === "daily" || value === "weekly" || value === "monthly";
}

/** Valid Solana base58 public key check (32-44 chars, base58 alphabet). */
export function isValidSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value.trim());
}

export interface WalletTokenPnlStat {
  network: string;
  tokenAddress: string;
  name: string;
  symbol: string;
  decimals: number | null;
  realizedPnlUsd: number | null;
  unrealizedPnlUsd: number | null;
  averageBuyPriceUsd: number | null;
  averageSellPriceUsd: number | null;
  totalBuyCount: number;
  totalSellCount: number;
  totalBuyTokenAmount: number | null;
  totalSellTokenAmount: number | null;
  totalBuyUsd: number | null;
  totalSellUsd: number | null;
}

export interface WalletPnlRecord {
  walletAddress: string;
  totalRealizedPnlUsd: number | null;
  totalUnrealizedPnlUsd: number | null;
  totalTokens: number;
  tokenStats: WalletTokenPnlStat[];
  fetchedAt: string;
}

export interface WalletBalanceItem {
  network: string;
  tokenAddress: string;
  tokenType: string;
  name: string;
  symbol: string;
  decimals: number | null;
  balance: number;
  priceUsd: number | null;
  valueUsd: number | null;
  priceChange24hPct: number | null;
  totalReserveUsd: number | null;
}

export interface WalletBalancesRecord {
  walletAddress: string;
  totalValueUsd: number | null;
  totalHoldings: number;
  balances: WalletBalanceItem[];
  fetchedAt: string;
}

export interface WalletTradeRecord {
  id: string;
  poolAddress: string;
  poolDex: string;
  blockNumber: number | null;
  blockTimestamp: string;
  txHash: string;
  txFromAddress: string;
  kind: "buy" | "sell";
  fromTokenAddress: string;
  toTokenAddress: string;
  fromTokenAmount: number;
  toTokenAmount: number;
  priceFromUsd: number | null;
  priceToUsd: number | null;
  volumeUsd: number;
  isAnomalous: boolean;
}

export interface WalletTradesPage {
  trades: WalletTradeRecord[];
  nextCursor: string | null;
}

export interface TokenTopTraderEntry {
  address: string;
  realizedPnlUsd: number | null;
  unrealizedPnlUsd: number | null;
  tokenBalance: number | null;
  averageBuyPriceUsd: number | null;
  averageSellPriceUsd: number | null;
  totalBuyCount: number;
  totalSellCount: number;
  totalBuyTokenAmount: number | null;
  totalSellTokenAmount: number | null;
  totalBuyUsd: number | null;
  totalSellUsd: number | null;
  explorerUrl: string | null;
  x4o2Identity?: X4o2TraderIdentity | null;
}

export interface HolderChartPoint {
  timestampIso: string;
  timestampSec: number;
  holdersCount: number;
}

export interface SolMarketChartPoint {
  timestampMs: number;
  priceUsd: number;
}

export interface SolMarketChart {
  days: number;
  points: SolMarketChartPoint[];
  returnPct24h: number | null;
  returnPct7d: number | null;
  returnPct30d: number | null;
  fetchedAt: string;
}

export interface OnchainCategoryEntry {
  id: string;
  name: string;
  description: string | null;
  volume24hUsd: number | null;
  volumeChange24hPct: number | null;
  fdvUsd: number | null;
}

export interface BatchTokenPriceEntry {
  tokenAddress: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  totalReserveUsd: number | null;
}

export interface X4o2TraderIdentity {
  walletAddress: string;
  handle: string;
  avatarUrl: string | null;
  source: "fomo" | "pump";
  rank: number | null;
  thesis: string | null;
  followersCount: number | null;
  profileUrl: string | null;
  bannerUrl?: string | null;
  bio?: string | null;
}

export interface TradeChartMarker {
  timestampSec: number;
  priceUsd: number;
  kind: "buy" | "sell";
  volumeUsd: number;
  txHash: string;
  label?: string;
  isRival?: boolean;
}

export type TrenchGrade = "S" | "A" | "B" | "C" | "D" | "KIA";

export type TrenchArchetypeId =
  | "sniper"
  | "trench_legend"
  | "diamond_hands"
  | "paper_hands"
  | "exit_liquidity"
  | "degen_scalper"
  | "trench_tourist";

export interface TrenchArchetypeInfo {
  id: TrenchArchetypeId;
  callsign: string;
  grade: TrenchGrade;
  tagline: string;
  reason: string;
  ruleSummary: string;
}

export interface MatchedTokenTradeSummary {
  tokenAddress: string;
  symbol: string;
  name: string;
  imageUrl?: string | null;
  poolAddress: string | null;
  poolDex: string | null;
  buyCount: number;
  sellCount: number;
  buyUsd: number;
  sellUsd: number;
  matchedCostUsd: number;
  matchedProceedsUsd: number;
  matchedPnlUsd: number;
  unmatchedSellUsd: number;
  avgBuyPriceUsd: number | null;
  avgSellPriceUsd: number | null;
  firstTradeAt: string;
  lastTradeAt: string;
  markers: TradeChartMarker[];
  /** Cross-referenced survival status from CoinGecko / DB */
  currentReserveUsd: number | null;
  currentPriceUsd: number | null;
  priceChange24hPct: number | null;
  verdict: TrenchVerdict | null;
  aliveNow: boolean | null;
}

export interface WalletSurvivalExposure {
  tokensEvaluated: number;
  aliveCount: number;
  deadOrDrainedCount: number;
  ruggedOrCrashedCount: number;
  survivalRatePct: number | null;
}

export interface WalletPeriodStats {
  period: WrappedPeriod;
  windowLabel: string;
  windowStartIso: string;
  windowEndIso: string;
  tradeCount: number;
  uniqueTokensTraded: number;
  matchedCloses: number;
  matchedCostUsd: number;
  matchedPnlUsd: number;
  matchedReturnPct: number | null;
  totalVolumeUsd: number;
  winCount: number;
  lossCount: number;
  winRatePct: number | null;
  unmatchedSellUsd: number;
  usedLifetimeCostBasisFallback: boolean;
  truncatedTape: boolean;
  tradesFetched: number;
  bestTrade: MatchedTokenTradeSummary | null;
  worstTrade: MatchedTokenTradeSummary | null;
  tokenSummaries: MatchedTokenTradeSummary[];
  topDexes: Array<{ dex: string; tradeCount: number; volumeUsd: number }>;
  solBenchmarkReturnPct: number | null;
  survivalExposure: WalletSurvivalExposure;
}

export interface WalletBagItem {
  tokenAddress: string;
  symbol: string;
  name: string;
  imageUrl?: string | null;
  balance: number;
  priceUsd: number | null;
  valueUsd: number | null;
  priceChange24hPct: number | null;
  reserveUsd: number | null;
  status: "active" | "thin" | "dead" | "major";
  verdict: TrenchVerdict | null;
}

export interface FeaturedTradeChartReceipt {
  tokenAddress: string;
  symbol: string;
  name: string;
  imageUrl?: string | null;
  poolAddress: string | null;
  timeframe: "hour" | "day";
  candles: OhlcvCandle[];
  holdersChart: HolderChartPoint[];
  walletMarkers: TradeChartMarker[];
  avgBuyPriceUsd: number | null;
  avgSellPriceUsd: number | null;
  topTraderComparison: {
    address: string;
    realizedPnlUsd: number | null;
    avgBuyPriceUsd: number | null;
    avgSellPriceUsd: number | null;
    totalBuyCount: number;
    totalSellCount: number;
    isZeroBuyInsider: boolean;
  } | null;
}

export interface ReadyDayEntry {
  /** UTC date key `YYYY-MM-DD`. */
  date: string;
  tokenCount: number;
  survivorsCount: number;
  rugsCount: number;
  copycatsCount: number;
}

/** Validates a calendar UTC day string `YYYY-MM-DD`. */
export function isIsoDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(ms)) return false;
  return new Date(ms).toISOString().slice(0, 10) === value;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Formats `2026-12-09` → `Dec 9, 2026` deterministically in UTC. */
export function formatIsoDayLabel(isoDay: string): string {
  if (!isIsoDay(isoDay)) return isoDay;
  const [y, m, d] = isoDay.split("-").map(Number);
  return `${SHORT_MONTHS[(m ?? 1) - 1]} ${d}, ${y}`;
}

export interface WalletWrappedData {
  walletAddress: string;
  period: WrappedPeriod;
  selectedDay?: string | null;
  readyDays?: ReadyDayEntry[];
  asOfIso: string;
  analystKeyAvailable: boolean;
  x4o2Identity: X4o2TraderIdentity | null;
  allTimePnl: {
    totalRealizedPnlUsd: number | null;
    totalUnrealizedPnlUsd: number | null;
    totalTokens: number;
    topTokens: WalletTokenPnlStat[];
  };
  portfolio: {
    totalValueUsd: number | null;
    totalHoldings: number;
    activeValueUsd: number;
    deadOrThinValueUsd: number;
    deadOrThinCount: number;
    bags: WalletBagItem[];
  };
  periodStats: WalletPeriodStats;
  archetype: TrenchArchetypeInfo;
  bestTradeChart: FeaturedTradeChartReceipt | null;
  worstTradeChart: FeaturedTradeChartReceipt | null;
  solChart: SolMarketChart | null;
  xShareText: string;
  caveats: string[];
}

export interface TraderBoardRow {
  rank: number;
  walletAddress: string;
  x4o2Identity: X4o2TraderIdentity | null;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number | null;
  totalVolumeUsd: number;
  buyCount: number;
  sellCount: number;
  tokensTraded: number;
  bestTokenSymbol: string;
  bestTokenAddress: string;
  worstTokenSymbol: string | null;
  worstTokenAddress: string | null;
  isZeroBuyInsider: boolean;
  isSuspectedBot: boolean;
  botReason: string | null;
  source: "coingecko" | "coingecko+x4o2";
}

export interface TraderBoardSnapshot {
  period: WrappedPeriod;
  selectedDay?: string | null;
  readyDays?: ReadyDayEntry[];
  asOfIso: string;
  windowLabel: string;
  scopeDescription: string;
  seedTokenCount: number;
  candidateWalletCount: number;
  filteredBotCount: number;
  insiderCount: number;
  winners: TraderBoardRow[];
  losers: TraderBoardRow[];
}

export interface FeaturedTokenSpotlight {
  tokenAddress: string;
  poolAddress: string;
  symbol: string;
  name: string;
  imageUrl?: string | null;
  launchpadSlug: LaunchpadSlug;
  launchpadName: string;
  verdict: TrenchVerdict;
  verdictReason: string;
  score: number;
  reserveUsd: number;
  volume24hUsd: number;
  fdvUsd: number | null;
  athDrawdownPct: number | null;
  priceChange24hPct: number | null;
  holdersCount: number | null;
  ohlcv: OhlcvCandle[];
  holdersChart: HolderChartPoint[];
  topTrader: TokenTopTraderEntry | null;
}

export interface MarketWrappedData {
  period: WrappedPeriod;
  selectedDay?: string | null;
  readyDays?: ReadyDayEntry[];
  asOfIso: string | null;
  solPriceUsd: number | null;
  tierReport: TierCapabilityReport;
  periodWindowLabel: string;
  periodTokenCount: number;
  allTrackedTokenCount: number;
  periodSummary: TrenchDaySummary;
  allTimeSummary: TrenchDaySummary;
  launchpadTrenchRows: LaunchpadTrenchRow[];
  leaderboard: LaunchpadLeaderboardRow[];
  weeklyCohorts: CohortPoint[];
  dailyCohorts: CohortPoint[];
  copycatSwarms: CopycatSwarm[];
  featuredSurvivor: FeaturedTokenSpotlight | null;
  featuredCasualty: FeaturedTokenSpotlight | null;
  solChart: SolMarketChart | null;
  onchainCategories: OnchainCategoryEntry[];
  traderBoard: TraderBoardSnapshot | null;
  sampleWallets: Array<{
    address: string;
    label: string;
    sublabel: string;
    pnlUsd: number | null;
    kind: "winner" | "loser" | "active";
    avatarUrl?: string | null;
    source?: "fomo" | "pump" | null;
  }>;
  topTokensPreview: TrenchToken[];
  trenchMapTokens?: TrenchMapNode[];
  formulaSpec: ScoringFormulaSpec;
}

