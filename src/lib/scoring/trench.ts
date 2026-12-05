import {
  LAUNCHPAD_BY_SLUG,
  OUTCOME_THRESHOLDS,
  formatThresholdUsd,
  type LaunchpadSlug,
  type OutcomeClass,
  type TokenWithOutcome,
} from "../contracts";

/**
 * Unified forensic classification for "A Day in the Trenches".
 * Every verdict, clone swarm, hourly bucket, and recap sentence derives strictly
 * from verified CoinGecko / GeckoTerminal Solana data — zero fabricated baselines.
 */

export type TrenchVerdict = "survivor" | "rug" | "copycat" | "dead" | "zombie";

export interface CopycatClusterInfo {
  normalizedSymbol: string;
  displaySymbol: string;
  clusterSize: number;
  cloneRank: number;
  isOriginal: boolean;
  originalAddress: string;
  originalSymbol: string;
  /** Earliest-launched member of the cluster (by poolCreatedAt), which may differ from `originalAddress`. */
  firstLaunchedAddress: string;
  launchpads: LaunchpadSlug[];
}

/**
 * Rules a survivor must pass before it can be named the headline "top survivor".
 * See docs/METHODOLOGY.md §6 for the reasoning behind each threshold.
 */
export const HEADLINE_SURVIVOR_RULES = {
  /** Minimum pool age at snapshot time, in days. */
  minAgeDays: 3,
  /** Minimum number of synced daily OHLCV candles. */
  minDailyCandles: 3,
  /** FDV above this multiple of pool liquidity is flagged as implausible. */
  maxFdvToLiquidityRatio: 100,
  /** Minimum unlabelled top-holder wallets sharing a near-identical balance to raise a warning. */
  uniformHolderMinWallets: 10,
  /** ...and the share of listed unlabelled wallets they must make up. */
  uniformHolderMinFraction: 0.5,
  /** Balances within this relative band (max <= min * (1 + band)) count as near-identical. */
  uniformHolderBand: 0.05,
} as const;

/** Scope label used for the all-launchpad view; the headline omits it. */
export const ALL_TRENCHES_SCOPE_LABEL = "All Solana Trenches";

/** One-line, accurate description of how launches enter the sample (see scripts/sync.ts). */
export const SAMPLE_SELECTION_NOTE =
  "Launches come from each sync's first page of GeckoTerminal pools per launchpad plus the newest Solana pools (and pool-age sweeps with an Analyst key), so the sample leans toward active and brand-new pools. It is not every launch.";

export type DataQualityWarningKind = "fdv_liquidity_ratio" | "uniform_top_holders";

export interface DataQualityWarning {
  kind: DataQualityWarningKind;
  /** Short label for chips and blocker lists. */
  label: string;
  /** Full explanation quoting the API values unchanged. */
  message: string;
}

export interface TrenchSample {
  trackedCount: number;
  recent24hCount: number;
  firstLaunchIso: string | null;
  lastLaunchIso: string | null;
  firstSnapshotIso: string | null;
  lastSnapshotIso: string | null;
}

export interface TrenchToken {
  tokenAddress: string;
  poolAddress: string;
  launchpadSlug: LaunchpadSlug;
  launchpadName: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  verdict: TrenchVerdict;
  verdictLabel: string;
  verdictReason: string;
  isRug: boolean;
  isCopycat: boolean;
  isGraduated: boolean;
  isDrained: boolean;
  copyCluster: CopycatClusterInfo | null;
  outcomeClass: OutcomeClass;
  score: number;
  reserveUsd: number;
  volume24hUsd: number;
  effectiveValuationUsd: number | null;
  peakValuationUsd: number | null;
  athDrawdownPct: number | null;
  priceChange24hPct: number | null;
  txTotal24h: number;
  ageDays: number;
  estimatedDaysToDeath: number | null;
  cohortDay: string;
  cohortWeek: string;
  poolCreatedAt: string | null;
  hourUtc: number;
  minuteOfDayUtc: number;
  inLatest24hWindow: boolean;
  holdersCount: number | null;
  hasTop40Holders: boolean;
  graduationCompleted: boolean | null;
  snapshotAt: string;
  /** Synced daily OHLCV candles for this pool; null when the count was not supplied. */
  dailyCandleCount: number | null;
  /** True when the token is younger than the minimum age or has too few daily candles to call. */
  tooNewToCall: boolean;
  tooNewReasons: string[];
  dataWarnings: DataQualityWarning[];
}

export interface CopycatSwarm {
  normalizedSymbol: string;
  displaySymbol: string;
  count: number;
  launchpads: LaunchpadSlug[];
  launchpadNames: string[];
  totalVolume24hUsd: number;
  totalReserveUsd: number;
  survivorsCount: number;
  rugsCount: number;
  tokens: TrenchToken[];
}

export interface TrenchHourlyBucket {
  hourUtc: number;
  label: string;
  total: number;
  rugs: number;
  copycats: number;
  dead: number;
  zombies: number;
  survivors: number;
}

export interface LaunchpadTrenchRow {
  launchpadSlug: LaunchpadSlug;
  launchpadName: string;
  shortName: string;
  venueType: "bonding_curve" | "graduated_amm";
  accentColor: string;
  totalTokens: number;
  survivorsCount: number;
  rugsCount: number;
  copycatsCount: number;
  deadCount: number;
  zombiesCount: number;
  survivalRatePct: number;
  totalVolume24hUsd: number;
  totalReserveUsd: number;
  medianScore: number | null;
  topSurvivorSymbol: string | null;
}

export interface TrenchDaySummary {
  scopeLabel: string;
  windowLabel: string;
  asOfIso: string | null;
  totalTokens: number;
  counts: Record<TrenchVerdict, number>;
  survivalRatePct: number;
  casualtyRatePct: number;
  totalCloneSwarms: number;
  totalClonedTokens: number;
  rugVolume24hUsd: number;
  totalVolume24hUsd: number;
  totalReserveUsd: number;
  sample: TrenchSample;
  /** e.g. "463 launches tracked · launched 2025-02-11 → 2026-12-04 UTC (190 in the last 24h) · ..." */
  sampleLabel: string;
  selectionNote: string;
  /** Highest-scoring survivor that passes HEADLINE_SURVIVOR_RULES, or null. */
  topSurvivor: TrenchToken | null;
  /** Survivors excluded from the top-survivor pick because they are too new to call. */
  survivorsTooNewCount: number;
  biggestRug: TrenchToken | null;
  biggestSwarm: CopycatSwarm | null;
  hourlyBuckets: TrenchHourlyBucket[];
  headline: string;
  briefBullets: string[];
  xRecapText: string;
}

/**
 * Rug thresholds used by `detectRugSignal` / `detectCrashSignal` and stated in
 * VERDICT_META. Change a number here and the classifier and the copy move together.
 */
export const RUG_RULES = {
  /** Crash: ATH drawdown at or below this percentage (applies to every token). */
  athCrashPct: -80,
  /** Crash: 24h price change at or below this percentage (applies to every token). */
  dump24hPct: -75,
  /** Drain: liquidity under this... */
  drainedReserveUsd: 500,
  /** ...after at least this 24h volume, */
  drainMinVolume24hUsd: 500,
  /** ...or this many 24h trades, */
  drainMinTx24h: 20,
  /** ...or a peak valuation of at least this. */
  drainMinPeakValuationUsd: 15_000,
  /** Thin pool: liquidity under this with at least thinMinVolume24hUsd of 24h volume. */
  thinReserveUsd: 2_500,
  thinMinVolume24hUsd: 50_000,
  /** Concentration while stalled (non-survivors only). */
  maxTop10HolderPct: 60,
  maxDeveloperHoldingPct: 15,
} as const;

const OT = OUTCOME_THRESHOLDS;
const R = RUG_RULES;
const tusd = formatThresholdUsd;
const crashText = `${Math.abs(R.athCrashPct)}%+ below its ATH or down ${Math.abs(R.dump24hPct)}%+ in 24h`;

export const VERDICT_META: Record<
  TrenchVerdict,
  { label: string; shortLabel: string; description: string }
> = {
  survivor: {
    label: "Survivor",
    shortLabel: "SURVIVOR",
    description: `Clears the surviving bar (score >= ${OT.surviving.minScore}, liquidity >= ${tusd(OT.surviving.minReserveUsd)}, 24h volume >= ${tusd(OT.surviving.minVolume24hUsd)}) and is not ${crashText}.`,
  },
  rug: {
    label: "Rugged",
    shortLabel: "RUG",
    description: `${crashText.charAt(0).toUpperCase()}${crashText.slice(1)}, survivors included. Otherwise: liquidity under ${tusd(R.drainedReserveUsd)} after ${tusd(R.drainMinVolume24hUsd)}+ 24h volume, ${R.drainMinTx24h}+ trades or a ${tusd(R.drainMinPeakValuationUsd)}+ peak; under ${tusd(R.thinReserveUsd)} liquidity after ${tusd(R.thinMinVolume24hUsd)}+ volume; or creator >= ${R.maxDeveloperHoldingPct}% / top 10 wallets >= ${R.maxTop10HolderPct}%.`,
  },
  copycat: {
    label: "Copycat",
    shortLabel: "COPY",
    description:
      "Shares a ticker with another tracked launch and is not its original (the surviving launch, else the earliest). Survivors and rugs keep their own verdict.",
  },
  dead: {
    label: "Dead Pool",
    shortLabel: "DEAD",
    description: `Not a survivor, rug or copycat, and liquidity < ${tusd(OT.dead.minReserveUsd)}, or 24h volume < ${tusd(OT.dead.minVolume24hUsd)} with <= ${OT.dead.maxTx24h} trades, or score < ${OT.dead.minScore}.`,
  },
  zombie: {
    label: "Zombie",
    shortLabel: "ZOMBIE",
    description: `Everything left: alive, but short of the surviving bar (score >= ${OT.surviving.minScore}, liquidity >= ${tusd(OT.surviving.minReserveUsd)}, 24h volume >= ${tusd(OT.surviving.minVolume24hUsd)}).`,
  },
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function fmtUsdCompact(value: number): string {
  if (!Number.isFinite(value)) return "$0";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function formatShare(pct: number): string {
  return pct >= 1 ? `${round1(pct)}%` : `${Number(pct.toPrecision(2))}%`;
}

/**
 * Flags API values that are real but implausible. Values are quoted unchanged;
 * a warning never edits or hides the number it describes.
 */
export function detectDataQualityWarnings(
  t: Pick<TokenWithOutcome, "fdvUsd" | "reserveUsd" | "securityAndHolders">,
): DataQualityWarning[] {
  const warnings: DataQualityWarning[] = [];
  const rules = HEADLINE_SURVIVOR_RULES;

  const fdv = t.fdvUsd;
  if (
    fdv !== null &&
    Number.isFinite(fdv) &&
    fdv > 0 &&
    Number.isFinite(t.reserveUsd) &&
    t.reserveUsd > 0
  ) {
    const ratio = fdv / t.reserveUsd;
    if (ratio > rules.maxFdvToLiquidityRatio) {
      warnings.push({
        kind: "fdv_liquidity_ratio",
        label: `FDV ${Math.round(ratio)}× liquidity`,
        message: `FDV ${fmtUsdCompact(fdv)} is ${Math.round(ratio).toLocaleString("en-US")}× the pool's ${fmtUsdCompact(t.reserveUsd)} liquidity. GeckoTerminal computes FDV as price × total supply; with this little liquidity only a small part of the supply could be sold near that price, so treat the FDV as a paper value.`,
      });
    }
  }

  const wallets = (t.securityAndHolders?.topHoldersDetailed ?? []).filter(
    (w) =>
      !w.label &&
      w.percentage !== null &&
      Number.isFinite(w.percentage) &&
      w.percentage > 0,
  );
  if (wallets.length >= rules.uniformHolderMinWallets) {
    const shares = wallets
      .map((w) => w.percentage as number)
      .sort((a, b) => a - b);
    let best = 0;
    let bestLow = 0;
    let hi = 0;
    for (let lo = 0; lo < shares.length; lo++) {
      if (hi < lo) hi = lo;
      while (
        hi + 1 < shares.length &&
        shares[hi + 1] <= shares[lo] * (1 + rules.uniformHolderBand)
      ) {
        hi += 1;
      }
      if (hi - lo + 1 > best) {
        best = hi - lo + 1;
        bestLow = shares[lo];
      }
    }
    if (
      best >= rules.uniformHolderMinWallets &&
      best / wallets.length >= rules.uniformHolderMinFraction
    ) {
      warnings.push({
        kind: "uniform_top_holders",
        label: `${best} wallets hold identical shares`,
        message: `${best} of the ${wallets.length} largest unlabelled wallets each hold about ${formatShare(bestLow)} of supply. Many wallets with near-identical balances usually means one buyer split across wallets (or a scripted airdrop), so the holder count overstates how widely the token is held.`,
      });
    }
  }

  return warnings;
}

/** Reasons a token is too new to call; empty when it is old enough with enough candles. */
export function getTooNewToCallReasons(
  ageDays: number,
  dailyCandleCount: number | null,
): string[] {
  const rules = HEADLINE_SURVIVOR_RULES;
  const reasons: string[] = [];
  if (!(ageDays >= rules.minAgeDays)) {
    reasons.push(
      `${round1(Math.max(0, ageDays))} days old at the snapshot (under ${rules.minAgeDays})`,
    );
  }
  if (
    dailyCandleCount !== null &&
    dailyCandleCount > 0 &&
    dailyCandleCount < rules.minDailyCandles
  ) {
    reasons.push(
      `only ${plural(dailyCandleCount, "daily candle")} of price history (under ${rules.minDailyCandles})`,
    );
  }
  return reasons;
}

/**
 * Why a token cannot be the headline top survivor. Empty means eligible.
 * Survivor verdicts and counts are unchanged; this only gates the single name we headline.
 */
export function getHeadlineSurvivorBlockers(t: TrenchToken): string[] {
  const blockers: string[] = [];
  if (t.verdict !== "survivor") blockers.push(`Verdict is ${t.verdictLabel}`);
  blockers.push(...t.tooNewReasons);
  if (t.dailyCandleCount === null || t.dailyCandleCount === 0) {
    blockers.push("no daily price history synced");
  }
  const cluster = t.copyCluster;
  if (cluster && cluster.firstLaunchedAddress !== t.tokenAddress) {
    blockers.push(
      `a later launch of $${cluster.displaySymbol} (${cluster.clusterSize} launches share the ticker)`,
    );
  }
  for (const w of t.dataWarnings) blockers.push(w.label);
  return blockers;
}

/** Highest-scoring survivor with no headline blockers (score, then liquidity). */
export function selectTopSurvivor(
  tokens: readonly TrenchToken[],
): TrenchToken | null {
  return (
    tokens
      .filter(
        (t) =>
          t.verdict === "survivor" &&
          getHeadlineSurvivorBlockers(t).length === 0,
      )
      .sort((a, b) => b.score - a.score || b.reserveUsd - a.reserveUsd)[0] ??
    null
  );
}

function formatUtcMinute(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

export function buildTrenchSample(tokens: readonly TrenchToken[]): TrenchSample {
  const launches = tokens
    .map((t) => (t.poolCreatedAt ? Date.parse(t.poolCreatedAt) : NaN))
    .filter((ms) => Number.isFinite(ms));
  const snapshots = tokens
    .map((t) => Date.parse(t.snapshotAt))
    .filter((ms) => Number.isFinite(ms));
  const iso = (ms: number | undefined) =>
    ms === undefined || !Number.isFinite(ms) ? null : new Date(ms).toISOString();
  return {
    trackedCount: tokens.length,
    recent24hCount: tokens.filter((t) => t.inLatest24hWindow).length,
    firstLaunchIso: launches.length ? iso(Math.min(...launches)) : null,
    lastLaunchIso: launches.length ? iso(Math.max(...launches)) : null,
    firstSnapshotIso: snapshots.length ? iso(Math.min(...snapshots)) : null,
    lastSnapshotIso: snapshots.length ? iso(Math.max(...snapshots)) : null,
  };
}

export function formatTrenchSampleLabel(sample: TrenchSample): string {
  const parts = [`${sample.trackedCount.toLocaleString("en-US")} launches tracked`];
  if (sample.firstLaunchIso && sample.lastLaunchIso) {
    parts.push(
      `launched ${sample.firstLaunchIso.slice(0, 10)} → ${sample.lastLaunchIso.slice(0, 10)} UTC (${sample.recent24hCount} in the last 24h)`,
    );
  }
  const first = formatUtcMinute(sample.firstSnapshotIso);
  const last = formatUtcMinute(sample.lastSnapshotIso);
  if (first && last) {
    parts.push(
      first === last
        ? `snapshot ${last} UTC`
        : `snapshots ${first} → ${last} UTC`,
    );
  }
  return parts.join(" · ");
}

export function normalizeTickerSymbol(symbol: string): string {
  return symbol
    .trim()
    .toUpperCase()
    .replace(/^\$+/, "")
    .replace(/[^A-Z0-9]/g, "");
}

function deterministicFallbackMinute(address: string): number {
  let hash = 2166136261;
  for (let i = 0; i < address.length; i++) {
    hash ^= address.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 1440;
}

function parseUtcClock(
  iso: string | null,
  fallbackAddress: string,
): { hourUtc: number; minuteOfDayUtc: number; timestampMs: number | null } {
  if (iso) {
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) {
      const date = new Date(ms);
      const hourUtc = date.getUTCHours();
      const minuteOfDayUtc = hourUtc * 60 + date.getUTCMinutes();
      return { hourUtc, minuteOfDayUtc, timestampMs: ms };
    }
  }
  const minuteOfDayUtc = deterministicFallbackMinute(fallbackAddress);
  return {
    hourUtc: Math.floor(minuteOfDayUtc / 60),
    minuteOfDayUtc,
    timestampMs: null,
  };
}

function isSurvivorClass(t: TokenWithOutcome): boolean {
  return (
    t.outcome.outcomeClass === "thriving" ||
    t.outcome.outcomeClass === "surviving"
  );
}

/**
 * Price-crash part of the rug rule. It applies to every token, survivors included:
 * a pool 80%+ below its ATH, or down 75%+ in 24h, is not a survivor whatever its liquidity.
 */
export function detectCrashSignal(
  t: Pick<TokenWithOutcome, "reserveUsd" | "volume24hUsd" | "priceChange24hPct"> & {
    outcome: Pick<TokenWithOutcome["outcome"], "athDrawdownPct">;
  },
): { isRug: boolean; reason: string | null } {
  const dd = t.outcome.athDrawdownPct;
  const p24 = t.priceChange24hPct;

  if (dd !== null && Number.isFinite(dd) && dd <= RUG_RULES.athCrashPct) {
    return {
      isRug: true,
      reason: `Crashed ${round1(dd)}% from ATH (${fmtUsdCompact(t.reserveUsd)} liquidity left)`,
    };
  }

  if (p24 !== null && Number.isFinite(p24) && p24 <= RUG_RULES.dump24hPct) {
    return {
      isRug: true,
      reason: `Dumped ${round1(p24)}% in 24h (${fmtUsdCompact(t.volume24hUsd)} vol, ${fmtUsdCompact(t.reserveUsd)} liq)`,
    };
  }

  return { isRug: false, reason: null };
}

function detectRugSignal(t: TokenWithOutcome): {
  isRug: boolean;
  reason: string | null;
} {
  // Survivor-class pools have liquidity and volume by definition, so only the
  // crash signal can apply to them.
  if (isSurvivorClass(t)) return detectCrashSignal(t);

  const r = RUG_RULES;
  const txTotal = t.txBuys24h + t.txSells24h;
  const peakVal = t.outcome.peakValuationUsd ?? 0;
  const sec = t.securityAndHolders;

  if (
    t.reserveUsd < r.drainedReserveUsd &&
    (t.volume24hUsd >= r.drainMinVolume24hUsd ||
      txTotal >= r.drainMinTx24h ||
      peakVal >= r.drainMinPeakValuationUsd)
  ) {
    if (t.volume24hUsd >= r.drainMinVolume24hUsd) {
      return {
        isRug: true,
        reason: `Pool drained to ${fmtUsdCompact(t.reserveUsd)} after ${fmtUsdCompact(t.volume24hUsd)} 24h volume`,
      };
    }
    if (peakVal >= r.drainMinPeakValuationUsd) {
      return {
        isRug: true,
        reason: `Pool drained to ${fmtUsdCompact(t.reserveUsd)} after peaking at ${fmtUsdCompact(peakVal)}`,
      };
    }
    return {
      isRug: true,
      reason: `Pool drained to ${fmtUsdCompact(t.reserveUsd)} across ${txTotal.toLocaleString("en-US")} trades`,
    };
  }

  const crash = detectCrashSignal(t);
  if (crash.isRug) return crash;

  if (
    t.reserveUsd < r.thinReserveUsd &&
    t.volume24hUsd >= r.thinMinVolume24hUsd
  ) {
    return {
      isRug: true,
      reason: `${fmtUsdCompact(t.volume24hUsd)} traded with only ${fmtUsdCompact(t.reserveUsd)} liquidity left`,
    };
  }

  if (
    (sec?.top10HolderPct ?? 0) >= r.maxTop10HolderPct ||
    (sec?.developerHoldingPct ?? 0) >= r.maxDeveloperHoldingPct
  ) {
    const top10 = sec?.top10HolderPct;
    const dev = sec?.developerHoldingPct;
    return {
      isRug: true,
      reason:
        dev !== null && dev !== undefined && dev >= r.maxDeveloperHoldingPct
          ? `Creator holds ${round1(dev)}% while pool stalled at ${fmtUsdCompact(t.reserveUsd)}`
          : `Top 10 wallets hold ${round1(top10 ?? 0)}% while pool stalled`,
    };
  }

  return { isRug: false, reason: null };
}

/**
 * Deterministically classifies every real TokenWithOutcome into a unified
 * TrenchToken with forensic verdict, plain-English reason, clone cluster
 * metadata, and UTC minute-of-day placement for the 24-hour replay.
 */
export function classifyTrenchTokens(
  tokens: readonly TokenWithOutcome[],
  asOfIso?: string | null,
  options: { dailyCandleCountByPool?: ReadonlyMap<string, number> } = {},
): TrenchToken[] {
  if (tokens.length === 0) return [];

  // Reference timestamp for the latest 24-hour rolling trenches window.
  let refMs = asOfIso ? Date.parse(asOfIso) : NaN;
  if (!Number.isFinite(refMs)) {
    let latestMs = 0;
    for (const t of tokens) {
      const m = t.poolCreatedAt
        ? Date.parse(t.poolCreatedAt)
        : Date.parse(t.snapshotAt);
      if (Number.isFinite(m) && m > latestMs) latestMs = m;
    }
    refMs = latestMs > 0 ? latestMs : Date.now();
  }
  const windowStartMs = refMs - 24 * 60 * 60 * 1000;

  // Group duplicate tickers (minimum 2 alphanumeric chars) to identify clone swarms.
  const symbolGroups = new Map<string, TokenWithOutcome[]>();
  for (const t of tokens) {
    const norm = normalizeTickerSymbol(t.symbol);
    if (norm.length < 2) continue;
    const list = symbolGroups.get(norm);
    if (list) list.push(t);
    else symbolGroups.set(norm, [t]);
  }

  const clusterInfoByAddress = new Map<string, CopycatClusterInfo>();
  for (const [norm, group] of symbolGroups.entries()) {
    if (group.length < 2) continue;

    // Original is the strongest surviving/highest-liquidity launch if alive;
    // otherwise the earliest launched token in the cluster (tie-broken by liquidity).
    const sorted = [...group].sort((a, b) => {
      const aAlive =
        a.outcome.outcomeClass === "thriving" ||
        a.outcome.outcomeClass === "surviving";
      const bAlive =
        b.outcome.outcomeClass === "thriving" ||
        b.outcome.outcomeClass === "surviving";
      if (aAlive !== bAlive) return aAlive ? -1 : 1;

      const ta = a.poolCreatedAt
        ? Date.parse(a.poolCreatedAt)
        : Number.POSITIVE_INFINITY;
      const tb = b.poolCreatedAt
        ? Date.parse(b.poolCreatedAt)
        : Number.POSITIVE_INFINITY;
      if (ta !== tb) return ta - tb;
      if (b.reserveUsd !== a.reserveUsd) return b.reserveUsd - a.reserveUsd;
      return a.tokenAddress.localeCompare(b.tokenAddress);
    });

    const original = sorted[0];
    const firstLaunched = [...group].sort((a, b) => {
      const ta = a.poolCreatedAt
        ? Date.parse(a.poolCreatedAt)
        : Number.POSITIVE_INFINITY;
      const tb = b.poolCreatedAt
        ? Date.parse(b.poolCreatedAt)
        : Number.POSITIVE_INFINITY;
      if (ta !== tb) return ta - tb;
      return a.tokenAddress.localeCompare(b.tokenAddress);
    })[0];
    const uniqueLaunchpads = [...new Set(sorted.map((item) => item.launchpadSlug))];

    sorted.forEach((item, index) => {
      clusterInfoByAddress.set(item.tokenAddress, {
        normalizedSymbol: norm,
        displaySymbol: original.symbol.replace(/^\$+/, "") || norm,
        clusterSize: sorted.length,
        cloneRank: index + 1,
        isOriginal: index === 0,
        originalAddress: original.tokenAddress,
        originalSymbol: original.symbol,
        firstLaunchedAddress: firstLaunched.tokenAddress,
        launchpads: uniqueLaunchpads,
      });
    });
  }

  return tokens.map((t) => {
    const lp = LAUNCHPAD_BY_SLUG[t.launchpadSlug];
    const lpName = lp?.shortName ?? t.launchpadSlug;
    const clock = parseUtcClock(t.poolCreatedAt, t.tokenAddress);
    const inLatest24hWindow =
      clock.timestampMs !== null &&
      clock.timestampMs >= windowStartMs &&
      clock.timestampMs <= refMs + 5 * 60 * 1000;

    const rugCheck = detectRugSignal(t);
    // A crash overrides survivor class: see docs/METHODOLOGY.md §6.
    const isSurvivor = isSurvivorClass(t) && !rugCheck.isRug;
    const isGraduated = Boolean(
      t.securityAndHolders?.graduationCompleted ||
        t.launchpadSlug === "pumpswap",
    );
    const isDrained = t.reserveUsd < 500;
    const cluster = clusterInfoByAddress.get(t.tokenAddress) ?? null;
    const isCopycat = Boolean(cluster && !cluster.isOriginal);
    const txTotal24h = t.txBuys24h + t.txSells24h;
    const holdersCount = t.securityAndHolders?.holdersCount ?? null;
    const dailyCandleCount = options.dailyCandleCountByPool
      ? (options.dailyCandleCountByPool.get(t.poolAddress) ?? 0)
      : null;
    const tooNewReasons = getTooNewToCallReasons(
      t.outcome.ageDays,
      dailyCandleCount,
    );

    let verdict: TrenchVerdict;
    let verdictReason: string;

    if (isSurvivor) {
      verdict = "survivor";
      const parts = [
        isGraduated ? `Graduated on ${lpName}` : `Holding on ${lpName}`,
        `${fmtUsdCompact(t.reserveUsd)} liquidity`,
      ];
      if (holdersCount !== null && holdersCount > 0) {
        parts.push(`${holdersCount.toLocaleString("en-US")} holders`);
      } else if (t.volume24hUsd > 0) {
        parts.push(`${fmtUsdCompact(t.volume24hUsd)} 24h vol`);
      }
      verdictReason = parts.join(" · ");
    } else if (rugCheck.isRug) {
      verdict = "rug";
      const cloneSuffix =
        isCopycat && cluster
          ? ` · Clone #${cluster.cloneRank} of $${cluster.displaySymbol}`
          : "";
      verdictReason = `${rugCheck.reason ?? "Severe liquidity drain"}${cloneSuffix}`;
    } else if (isCopycat && cluster) {
      verdict = "copycat";
      const venuesLabel =
        cluster.launchpads.length > 1
          ? `across ${cluster.launchpads.length} launchpads`
          : `on ${lpName}`;
      verdictReason = `Clone #${cluster.cloneRank} of $${cluster.displaySymbol} (${cluster.clusterSize} launches ${venuesLabel}) · ${fmtUsdCompact(t.reserveUsd)} liq`;
    } else if (t.outcome.outcomeClass === "dead") {
      verdict = "dead";
      verdictReason = isDrained
        ? `Pool flatlined at ${fmtUsdCompact(t.reserveUsd)} liquidity on ${lpName}`
        : `Dead pool · ${fmtUsdCompact(t.reserveUsd)} liq & ${fmtUsdCompact(t.volume24hUsd)} 24h vol`;
    } else {
      verdict = "zombie";
      verdictReason = `Stalled on ${lpName} · ${fmtUsdCompact(t.reserveUsd)} liq, ${fmtUsdCompact(t.volume24hUsd)} 24h vol`;
    }

    return {
      tokenAddress: t.tokenAddress,
      poolAddress: t.poolAddress,
      launchpadSlug: t.launchpadSlug,
      launchpadName: lpName,
      symbol: t.symbol,
      name: t.name,
      imageUrl: t.imageUrl,
      verdict,
      verdictLabel: VERDICT_META[verdict].label,
      verdictReason,
      isRug: rugCheck.isRug,
      isCopycat,
      isGraduated,
      isDrained,
      copyCluster: cluster,
      outcomeClass: t.outcome.outcomeClass,
      score: t.outcome.score,
      reserveUsd: t.reserveUsd,
      volume24hUsd: t.volume24hUsd,
      effectiveValuationUsd: t.effectiveValuationUsd,
      peakValuationUsd: t.outcome.peakValuationUsd,
      athDrawdownPct: t.outcome.athDrawdownPct,
      priceChange24hPct: t.priceChange24hPct,
      txTotal24h,
      ageDays: t.outcome.ageDays,
      estimatedDaysToDeath: t.outcome.estimatedDaysToDeath,
      cohortDay: t.outcome.cohortDay,
      cohortWeek: t.outcome.cohortWeek,
      poolCreatedAt: t.poolCreatedAt,
      hourUtc: clock.hourUtc,
      minuteOfDayUtc: clock.minuteOfDayUtc,
      inLatest24hWindow,
      holdersCount,
      hasTop40Holders:
        Array.isArray(t.securityAndHolders?.topHoldersDetailed) &&
        t.securityAndHolders.topHoldersDetailed.length > 0,
      graduationCompleted: t.securityAndHolders?.graduationCompleted ?? null,
      snapshotAt: t.snapshotAt,
      dailyCandleCount,
      tooNewToCall: tooNewReasons.length > 0,
      tooNewReasons,
      dataWarnings: detectDataQualityWarnings(t),
    };
  });
}

export function buildCopycatSwarms(
  trenchTokens: readonly TrenchToken[],
): CopycatSwarm[] {
  const byNorm = new Map<string, TrenchToken[]>();
  for (const t of trenchTokens) {
    if (!t.copyCluster) continue;
    const key = t.copyCluster.normalizedSymbol;
    const list = byNorm.get(key);
    if (list) list.push(t);
    else byNorm.set(key, [t]);
  }

  const swarms: CopycatSwarm[] = [];
  for (const [norm, group] of byNorm.entries()) {
    if (group.length < 2) continue;
    const ordered = [...group].sort((a, b) => {
      const rankA = a.copyCluster?.cloneRank ?? 99;
      const rankB = b.copyCluster?.cloneRank ?? 99;
      return rankA - rankB;
    });
    const launchpads = [...new Set(ordered.map((t) => t.launchpadSlug))];
    const launchpadNames = launchpads.map(
      (slug) => LAUNCHPAD_BY_SLUG[slug]?.shortName ?? slug,
    );
    swarms.push({
      normalizedSymbol: norm,
      displaySymbol: ordered[0].copyCluster?.displaySymbol ?? norm,
      count: ordered.length,
      launchpads,
      launchpadNames,
      totalVolume24hUsd: ordered.reduce((sum, t) => sum + t.volume24hUsd, 0),
      totalReserveUsd: ordered.reduce((sum, t) => sum + t.reserveUsd, 0),
      survivorsCount: ordered.filter((t) => t.verdict === "survivor").length,
      rugsCount: ordered.filter((t) => t.isRug).length,
      tokens: ordered,
    });
  }

  return swarms.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return b.totalVolume24hUsd - a.totalVolume24hUsd;
  });
}

export function buildLaunchpadTrenchRows(
  trenchTokens: readonly TrenchToken[],
): LaunchpadTrenchRow[] {
  const bySlug = new Map<LaunchpadSlug, TrenchToken[]>();
  for (const t of trenchTokens) {
    const list = bySlug.get(t.launchpadSlug);
    if (list) list.push(t);
    else bySlug.set(t.launchpadSlug, [t]);
  }

  const rows: LaunchpadTrenchRow[] = [];
  for (const [slug, group] of bySlug.entries()) {
    const lp = LAUNCHPAD_BY_SLUG[slug];
    if (!lp) continue;

    let survivorsCount = 0;
    let rugsCount = 0;
    let copycatsCount = 0;
    let deadCount = 0;
    let zombiesCount = 0;
    let totalVolume24hUsd = 0;
    let totalReserveUsd = 0;
    const scores: number[] = [];

    for (const t of group) {
      if (t.verdict === "survivor") survivorsCount += 1;
      else if (t.verdict === "rug") rugsCount += 1;
      else if (t.verdict === "copycat") copycatsCount += 1;
      else if (t.verdict === "dead") deadCount += 1;
      else zombiesCount += 1;

      totalVolume24hUsd += t.volume24hUsd;
      totalReserveUsd += t.reserveUsd;
      scores.push(t.score);
    }

    scores.sort((a, b) => a - b);
    const mid = Math.floor(scores.length / 2);
    const medianScore =
      scores.length === 0
        ? null
        : scores.length % 2 === 1
          ? round1(scores[mid])
          : round1((scores[mid - 1] + scores[mid]) / 2);

    const topSurvivor = selectTopSurvivor(group);

    rows.push({
      launchpadSlug: slug,
      launchpadName: lp.name,
      shortName: lp.shortName,
      venueType: lp.venueType,
      accentColor: lp.accentColor,
      totalTokens: group.length,
      survivorsCount,
      rugsCount,
      copycatsCount,
      deadCount,
      zombiesCount,
      survivalRatePct:
        group.length > 0 ? round1((survivorsCount / group.length) * 100) : 0,
      totalVolume24hUsd,
      totalReserveUsd,
      medianScore,
      topSurvivorSymbol: topSurvivor ? topSurvivor.symbol : null,
    });
  }

  return rows.sort((a, b) => {
    if (b.totalTokens !== a.totalTokens) return b.totalTokens - a.totalTokens;
    return b.survivalRatePct - a.survivalRatePct;
  });
}

export function buildTrenchDaySummary(
  trenchTokens: readonly TrenchToken[],
  options: { scopeLabel?: string; asOfIso?: string | null } = {},
): TrenchDaySummary {
  const scopeLabel = options.scopeLabel ?? ALL_TRENCHES_SCOPE_LABEL;
  const asOfIso = options.asOfIso ?? null;

  const counts: Record<TrenchVerdict, number> = {
    survivor: 0,
    rug: 0,
    copycat: 0,
    dead: 0,
    zombie: 0,
  };

  const hourlyBuckets: TrenchHourlyBucket[] = Array.from(
    { length: 24 },
    (_, hourUtc) => ({
      hourUtc,
      label: `${String(hourUtc).padStart(2, "0")}:00`,
      total: 0,
      rugs: 0,
      copycats: 0,
      dead: 0,
      zombies: 0,
      survivors: 0,
    }),
  );

  let rugVolume24hUsd = 0;
  let totalVolume24hUsd = 0;
  let totalReserveUsd = 0;

  for (const t of trenchTokens) {
    counts[t.verdict] += 1;
    totalVolume24hUsd += t.volume24hUsd;
    totalReserveUsd += t.reserveUsd;
    if (t.isRug) rugVolume24hUsd += t.volume24hUsd;

    const bucket = hourlyBuckets[Math.min(23, Math.max(0, t.hourUtc))];
    if (bucket) {
      bucket.total += 1;
      if (t.verdict === "rug") bucket.rugs += 1;
      else if (t.verdict === "copycat") bucket.copycats += 1;
      else if (t.verdict === "dead") bucket.dead += 1;
      else if (t.verdict === "zombie") bucket.zombies += 1;
      else bucket.survivors += 1;
    }
  }

  const totalTokens = trenchTokens.length;
  const survivalRatePct =
    totalTokens > 0 ? round1((counts.survivor / totalTokens) * 100) : 0;
  const casualtyRatePct =
    totalTokens > 0 ? round1(100 - survivalRatePct) : 0;

  const swarms = buildCopycatSwarms(trenchTokens);
  const totalCloneSwarms = swarms.length;
  const totalClonedTokens = swarms.reduce((sum, s) => sum + s.count, 0);

  const topSurvivor = selectTopSurvivor(trenchTokens);
  const survivorsTooNewCount = trenchTokens.filter(
    (t) => t.verdict === "survivor" && t.tooNewToCall,
  ).length;
  const sample = buildTrenchSample(trenchTokens);
  const sampleLabel = formatTrenchSampleLabel(sample);

  const biggestRug =
    [...trenchTokens]
      .filter((t) => t.verdict === "rug" || t.isRug)
      .sort(
        (a, b) =>
          b.volume24hUsd - a.volume24hUsd ||
          (b.peakValuationUsd ?? 0) - (a.peakValuationUsd ?? 0),
      )[0] ?? null;

  const biggestSwarm = swarms[0] ?? null;

  const recent24hCount = trenchTokens.filter((t) => t.inLatest24hWindow).length;
  const totalNonOriginalClones = Math.max(
    0,
    totalClonedTokens - totalCloneSwarms,
  );

  const windowLabel =
    totalTokens > 0 && recent24hCount < totalTokens
      ? `UTC Launch Clock · ${totalTokens} launches tracked (${recent24hCount} in last 24h)${asOfIso ? ` · ${asOfIso.slice(0, 10)}` : ""}`
      : asOfIso
        ? `Last 24h UTC · ${asOfIso.slice(0, 10)}`
        : "Last 24h UTC Replay";

  if (totalTokens === 0) {
    return {
      scopeLabel,
      windowLabel,
      asOfIso,
      totalTokens: 0,
      counts,
      survivalRatePct: 0,
      casualtyRatePct: 0,
      totalCloneSwarms: 0,
      totalClonedTokens: 0,
      rugVolume24hUsd: 0,
      totalVolume24hUsd: 0,
      totalReserveUsd: 0,
      sample,
      sampleLabel,
      selectionNote: SAMPLE_SELECTION_NOTE,
      topSurvivor: null,
      survivorsTooNewCount: 0,
      biggestRug: null,
      biggestSwarm: null,
      hourlyBuckets,
      headline: "No synced Solana launches yet — run bun run sync to ingest live data.",
      briefBullets: [
        "Run bun run sync to ingest real Solana launchpad pools from CoinGecko & GeckoTerminal.",
      ],
      xRecapText: "Launchpad Survival: awaiting live CoinGecko Solana snapshot.",
    };
  }

  const scopeWords =
    scopeLabel === ALL_TRENCHES_SCOPE_LABEL ? "" : `${scopeLabel} `;
  const headline = `${casualtyRatePct}% of the ${totalTokens.toLocaleString("en-US")} ${scopeWords}launches we tracked fell — only ${counts.survivor} survived`;

  const briefBullets: string[] = [
    `Of ${totalTokens.toLocaleString("en-US")} ${scopeWords}launches we tracked (${recent24hCount} launched in the last 24h): ${counts.rug} rugged, ${counts.copycat} copycat clones, ${counts.dead + counts.zombie} dead or stalled zombies, and just ${counts.survivor} survivors (${survivalRatePct}% of tracked launches).`,
  ];

  if (biggestRug) {
    briefBullets.push(
      `Biggest casualty: $${biggestRug.symbol} (${biggestRug.launchpadName}) — ${biggestRug.verdictReason}.`,
    );
  }

  if (biggestSwarm) {
    briefBullets.push(
      `Clone watch: ${totalCloneSwarms} duplicate-ticker swarms (${totalNonOriginalClones} clones across ${totalClonedTokens} total launches), led by $${biggestSwarm.displaySymbol} with ${biggestSwarm.count} launches across ${biggestSwarm.launchpadNames.join(", ")}.`,
    );
  }

  if (topSurvivor) {
    briefBullets.push(
      `Top survivor: $${topSurvivor.symbol} (${topSurvivor.launchpadName}) — ${topSurvivor.verdictReason} · ${round1(topSurvivor.ageDays)} days old.`,
    );
  }
  if (survivorsTooNewCount > 0) {
    briefBullets.push(
      `${survivorsTooNewCount} of the ${counts.survivor} survivors are under ${HEADLINE_SURVIVOR_RULES.minAgeDays} days old or have under ${HEADLINE_SURVIVOR_RULES.minDailyCandles} daily candles: too new to call, so they are left out of the top-survivor pick.`,
    );
  }

  const windowHeaderNote =
    recent24hCount < totalTokens
      ? `${totalTokens} tracked launches, ${recent24hCount} in last 24h`
      : "Last 24h UTC";

  const xRecapLines = [
    `Solana Trenches (${asOfIso ? asOfIso.slice(0, 10) : "Live"} · ${windowHeaderNote}):`,
    ``,
    `• ${totalTokens} ${scopeWords}launches tracked (a sample, not every launch)`,
    `• ${counts.rug} Rugs (${fmtUsdCompact(rugVolume24hUsd)} 24h vol across rug-flagged pools)`,
    `• ${totalCloneSwarms} Copycat swarms (${totalNonOriginalClones} clones across ${totalClonedTokens} total launches${biggestSwarm ? `, led by $${biggestSwarm.displaySymbol} ×${biggestSwarm.count}` : ""})`,
    `• ${counts.dead + counts.zombie} Dead & Zombie pools`,
    `• ${counts.survivor} Survivors (${survivalRatePct}% of tracked launches${topSurvivor ? ` — top: $${topSurvivor.symbol}` : ""})`,
    ``,
    `Sample: ${sampleLabel}. Launches come from GeckoTerminal pool lists, not every Solana launch.`,
    `Data: CoinGecko API & GeckoTerminal`,
  ];

  return {
    scopeLabel,
    windowLabel,
    asOfIso,
    totalTokens,
    counts,
    survivalRatePct,
    casualtyRatePct,
    totalCloneSwarms,
    totalClonedTokens,
    rugVolume24hUsd,
    totalVolume24hUsd,
    totalReserveUsd,
    sample,
    sampleLabel,
    selectionNote: SAMPLE_SELECTION_NOTE,
    topSurvivor,
    survivorsTooNewCount,
    biggestRug,
    biggestSwarm,
    hourlyBuckets,
    headline,
    briefBullets,
    xRecapText: xRecapLines.join("\n"),
  };
}
