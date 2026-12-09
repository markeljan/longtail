/**
 * Trench Wrapped — period trade ledger & FIFO PnL engine.
 *
 * Pure and deterministic: no I/O, no clock reads, no randomness. Every number
 * is derived from the CoinGecko Analyst wallet tape (`/wallets/{addr}/trades`),
 * the wallet's lifetime PnL record (`/wallets/{addr}/pnl`) and the SOL market
 * chart, all passed in by the caller.
 */
import {
  WRAPPED_PERIOD_DAYS,
  type MatchedTokenTradeSummary,
  type SolMarketChart,
  type TradeChartMarker,
  type WalletPeriodStats,
  type WalletPnlRecord,
  type WalletSurvivalExposure,
  type WalletTradeRecord,
  type WrappedPeriod,
} from "../contracts";
import type { TrenchVerdict } from "../scoring/trench";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const SOL_MINT = "11111111111111111111111111111111";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

/** Mints treated as the "money" side of a swap (never as the traded token). */
export const QUOTE_MINTS: ReadonlySet<string> = new Set([
  WSOL_MINT,
  SOL_MINT,
  USDC_MINT,
  USDT_MINT,
]);

export function isQuoteMint(mint: string): boolean {
  return QUOTE_MINTS.has(mint);
}

/**
 * Liquidity thresholds shared by the survival exposure and the bag auditor.
 * A pool with less than `deadReserveUsd` of liquidity cannot absorb a real exit.
 */
export const LIQUIDITY_RULES = {
  deadReserveUsd: 1_000,
  thinReserveUsd: 10_000,
  dustValueUsd: 5,
} as const;

/** Quantity tolerance used when comparing lot sizes (float noise guard). */
const QTY_EPSILON = 1e-12;

const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------

export interface WrappedWindow {
  windowStartIso: string;
  windowEndIso: string;
  windowLabel: string;
  days: number;
}

const MONTHS = [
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
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** `Dec 8, 2026 17:40` in UTC. */
export function formatUtcDateTime(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()} ${pad2(
    d.getUTCHours(),
  )}:${pad2(d.getUTCMinutes())}`;
}

export const WRAPPED_PERIOD_LABELS: Readonly<Record<WrappedPeriod, string>> = {
  daily: "Last 24 hours",
  weekly: "Last 7 days",
  monthly: "Last 30 days",
};

/**
 * Exact trailing UTC window ending at `asOfIso`:
 * daily = 24h, weekly = 7 × 24h, monthly = 30 × 24h.
 */
export function getWrappedWindow(period: WrappedPeriod, asOfIso: string): WrappedWindow {
  const endMs = Date.parse(asOfIso);
  if (!Number.isFinite(endMs)) {
    throw new Error(`getWrappedWindow: invalid asOfIso "${asOfIso}"`);
  }
  const days = WRAPPED_PERIOD_DAYS[period];
  const startMs = endMs - days * DAY_MS;
  return {
    windowStartIso: new Date(startMs).toISOString(),
    windowEndIso: new Date(endMs).toISOString(),
    windowLabel: `${WRAPPED_PERIOD_LABELS[period]}: ${formatUtcDateTime(
      startMs,
    )} – ${formatUtcDateTime(endMs)} UTC`,
    days,
  };
}

// ---------------------------------------------------------------------------
// Trade resolution
// ---------------------------------------------------------------------------

export interface ResolvedTrade {
  trade: WalletTradeRecord;
  timestampMs: number;
  /** The non-quote token whose position changed, or null for quote↔quote swaps. */
  tokenAddress: string | null;
  /** Economic side from the wallet's point of view for `tokenAddress`. */
  side: "buy" | "sell";
  tokenAmount: number;
  unitPriceUsd: number | null;
}

function isPositiveFinite(n: number | null | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

/**
 * Resolve which non-quote mint the trade moved and in which direction.
 *
 * - quote → token: wallet acquired `toTokenAddress` (economic buy)
 * - token → quote: wallet disposed `fromTokenAddress` (economic sell)
 * - token → token: fall back to CoinGecko's `kind` (`buy` → to-token, `sell` → from-token)
 * - quote → quote: no meme position changed (`tokenAddress = null`)
 *
 * Unit price = `volumeUsd / tokenAmount`, falling back to CoinGecko's per-side
 * USD price when the volume is missing; null when neither is finite and positive.
 */
export function resolveTrade(trade: WalletTradeRecord): ResolvedTrade | null {
  const timestampMs = Date.parse(trade.blockTimestamp);
  if (!Number.isFinite(timestampMs)) return null;

  const fromQuote = isQuoteMint(trade.fromTokenAddress);
  const toQuote = isQuoteMint(trade.toTokenAddress);

  let tokenAddress: string | null;
  let side: "buy" | "sell";
  if (fromQuote && toQuote) {
    tokenAddress = null;
    side = trade.kind;
  } else if (fromQuote) {
    tokenAddress = trade.toTokenAddress;
    side = "buy";
  } else if (toQuote) {
    tokenAddress = trade.fromTokenAddress;
    side = "sell";
  } else if (trade.kind === "buy") {
    tokenAddress = trade.toTokenAddress;
    side = "buy";
  } else {
    tokenAddress = trade.fromTokenAddress;
    side = "sell";
  }

  const tokenAmount = side === "buy" ? trade.toTokenAmount : trade.fromTokenAmount;
  const sidePrice = side === "buy" ? trade.priceToUsd : trade.priceFromUsd;
  let unitPriceUsd: number | null = null;
  if (isPositiveFinite(trade.volumeUsd) && isPositiveFinite(tokenAmount)) {
    const p = trade.volumeUsd / tokenAmount;
    unitPriceUsd = Number.isFinite(p) && p > 0 ? p : null;
  }
  if (unitPriceUsd === null && isPositiveFinite(sidePrice)) unitPriceUsd = sidePrice;

  return {
    trade,
    timestampMs,
    tokenAddress,
    side,
    tokenAmount: Number.isFinite(tokenAmount) && tokenAmount > 0 ? tokenAmount : 0,
    unitPriceUsd,
  };
}

/**
 * Drop anomalous trades, dedupe by `id` (first wins), keep `[startMs, endMs]`
 * inclusive and sort ascending by block timestamp (ties: original order).
 */
export function prepareWindowTrades(
  trades: readonly WalletTradeRecord[],
  startMs: number,
  endMs: number,
): ResolvedTrade[] {
  const seen = new Set<string>();
  const out: Array<{ r: ResolvedTrade; idx: number }> = [];
  trades.forEach((trade, idx) => {
    if (trade.isAnomalous === true) return;
    if (seen.has(trade.id)) return;
    seen.add(trade.id);
    const resolved = resolveTrade(trade);
    if (!resolved) return;
    if (resolved.timestampMs < startMs || resolved.timestampMs > endMs) return;
    out.push({ r: resolved, idx });
  });
  out.sort((a, b) => a.r.timestampMs - b.r.timestampMs || a.idx - b.idx);
  return out.map((o) => o.r);
}

// ---------------------------------------------------------------------------
// FIFO engine
// ---------------------------------------------------------------------------

export interface TokenMetadataEntry {
  symbol: string;
  name: string;
  reserveUsd?: number | null;
  priceUsd?: number | null;
  priceChange24hPct?: number | null;
  verdict?: TrenchVerdict | null;
  aliveNow?: boolean | null;
}

interface Lot {
  qty: number;
  unitCostUsd: number;
  usd: number;
}

interface TokenLedger {
  tokenAddress: string;
  lots: Lot[];
  buyCount: number;
  sellCount: number;
  buyUsd: number;
  sellUsd: number;
  buyQty: number;
  sellQty: number;
  matchedCostUsd: number;
  matchedProceedsUsd: number;
  unmatchedSellUsd: number;
  matchedCloses: number;
  usedFallback: boolean;
  poolVolume: Map<string, { dex: string; volumeUsd: number; firstIdx: number }>;
  firstMs: number;
  lastMs: number;
  markers: TradeChartMarker[];
}

function lifetimeAvgBuyPrice(
  walletPnl: WalletPnlRecord | null,
  tokenAddress: string,
): number | null {
  if (!walletPnl) return null;
  const stat = walletPnl.tokenStats.find((s) => s.tokenAddress === tokenAddress);
  return stat && isPositiveFinite(stat.averageBuyPriceUsd) ? stat.averageBuyPriceUsd : null;
}

function applyTrade(
  ledger: TokenLedger,
  t: ResolvedTrade,
  order: number,
  walletPnl: WalletPnlRecord | null,
): void {
  const { trade } = t;
  const usd = Number.isFinite(trade.volumeUsd) && trade.volumeUsd > 0 ? trade.volumeUsd : 0;
  ledger.firstMs = Math.min(ledger.firstMs, t.timestampMs);
  ledger.lastMs = Math.max(ledger.lastMs, t.timestampMs);

  const pool = ledger.poolVolume.get(trade.poolAddress);
  if (pool) pool.volumeUsd += usd;
  else
    ledger.poolVolume.set(trade.poolAddress, {
      dex: trade.poolDex,
      volumeUsd: usd,
      firstIdx: order,
    });

  if (t.unitPriceUsd !== null) {
    ledger.markers.push({
      timestampSec: Math.floor(t.timestampMs / 1000),
      priceUsd: t.unitPriceUsd,
      kind: t.side,
      volumeUsd: usd,
      txHash: trade.txHash,
    });
  }

  if (t.side === "buy") {
    ledger.buyCount += 1;
    ledger.buyUsd += usd;
    ledger.buyQty += t.tokenAmount;
    if (t.tokenAmount > 0 && usd > 0) {
      ledger.lots.push({ qty: t.tokenAmount, unitCostUsd: usd / t.tokenAmount, usd });
    }
    return;
  }

  ledger.sellCount += 1;
  ledger.sellUsd += usd;
  ledger.sellQty += t.tokenAmount;
  if (t.tokenAmount <= 0 || usd <= 0) return;

  const unitProceeds = usd / t.tokenAmount;
  let remaining = t.tokenAmount;
  let matchedThisSell = false;

  while (remaining > QTY_EPSILON && ledger.lots.length > 0) {
    const lot = ledger.lots[0]!;
    const take = Math.min(lot.qty, remaining);
    ledger.matchedCostUsd += take * lot.unitCostUsd;
    ledger.matchedProceedsUsd += take * unitProceeds;
    lot.qty -= take;
    lot.usd = lot.qty * lot.unitCostUsd;
    remaining -= take;
    matchedThisSell = true;
    if (lot.qty <= QTY_EPSILON) ledger.lots.shift();
  }

  if (remaining > QTY_EPSILON) {
    const fallback = lifetimeAvgBuyPrice(walletPnl, ledger.tokenAddress);
    if (fallback !== null) {
      ledger.matchedCostUsd += remaining * fallback;
      ledger.matchedProceedsUsd += remaining * unitProceeds;
      ledger.usedFallback = true;
      matchedThisSell = true;
    } else {
      ledger.unmatchedSellUsd += remaining * unitProceeds;
    }
  }

  if (matchedThisSell) ledger.matchedCloses += 1;
}

function newLedger(tokenAddress: string): TokenLedger {
  return {
    tokenAddress,
    lots: [],
    buyCount: 0,
    sellCount: 0,
    buyUsd: 0,
    sellUsd: 0,
    buyQty: 0,
    sellQty: 0,
    matchedCostUsd: 0,
    matchedProceedsUsd: 0,
    unmatchedSellUsd: 0,
    matchedCloses: 0,
    usedFallback: false,
    poolVolume: new Map(),
    firstMs: Number.POSITIVE_INFINITY,
    lastMs: Number.NEGATIVE_INFINITY,
    markers: [],
  };
}

function shortMint(mint: string): string {
  return mint.length > 8 ? `${mint.slice(0, 4)}…${mint.slice(-4)}` : mint;
}

function summarizeLedger(
  ledger: TokenLedger,
  meta: TokenMetadataEntry | undefined,
  pnlName: { symbol: string; name: string } | undefined,
): { summary: MatchedTokenTradeSummary; matchedCloses: number; usedFallback: boolean } {
  let primaryPool: { address: string; dex: string } | null = null;
  let bestVol = -1;
  let bestIdx = Number.POSITIVE_INFINITY;
  for (const [address, p] of ledger.poolVolume) {
    if (p.volumeUsd > bestVol || (p.volumeUsd === bestVol && p.firstIdx < bestIdx)) {
      primaryPool = { address, dex: p.dex };
      bestVol = p.volumeUsd;
      bestIdx = p.firstIdx;
    }
  }
  const markers = [...ledger.markers].sort((a, b) => a.timestampSec - b.timestampSec);
  const symbol = meta?.symbol ?? pnlName?.symbol ?? shortMint(ledger.tokenAddress);
  const name = meta?.name ?? pnlName?.name ?? symbol;
  const summary: MatchedTokenTradeSummary = {
    tokenAddress: ledger.tokenAddress,
    symbol,
    name,
    poolAddress: primaryPool?.address ?? null,
    poolDex: primaryPool?.dex ?? null,
    buyCount: ledger.buyCount,
    sellCount: ledger.sellCount,
    buyUsd: ledger.buyUsd,
    sellUsd: ledger.sellUsd,
    matchedCostUsd: ledger.matchedCostUsd,
    matchedProceedsUsd: ledger.matchedProceedsUsd,
    matchedPnlUsd: ledger.matchedProceedsUsd - ledger.matchedCostUsd,
    unmatchedSellUsd: ledger.unmatchedSellUsd,
    avgBuyPriceUsd: ledger.buyQty > 0 && ledger.buyUsd > 0 ? ledger.buyUsd / ledger.buyQty : null,
    avgSellPriceUsd:
      ledger.sellQty > 0 && ledger.sellUsd > 0 ? ledger.sellUsd / ledger.sellQty : null,
    firstTradeAt: new Date(ledger.firstMs).toISOString(),
    lastTradeAt: new Date(ledger.lastMs).toISOString(),
    markers,
    currentReserveUsd: meta?.reserveUsd ?? null,
    currentPriceUsd: meta?.priceUsd ?? null,
    priceChange24hPct: meta?.priceChange24hPct ?? null,
    verdict: meta?.verdict ?? null,
    aliveNow: meta?.aliveNow ?? null,
  };
  return { summary, matchedCloses: ledger.matchedCloses, usedFallback: ledger.usedFallback };
}

// ---------------------------------------------------------------------------
// Benchmarks & exposure
// ---------------------------------------------------------------------------

/**
 * SOL buy-and-hold return over the same window.
 * Preferred: last chart point at/before window start → last point at/before
 * window end. Falls back to the chart's precomputed 24h/7d/30d return only when
 * the points do not cover the window start.
 */
export function computeSolBenchmarkReturnPct(
  solChart: SolMarketChart | null,
  period: WrappedPeriod,
  windowStartMs: number,
  windowEndMs: number,
): number | null {
  if (!solChart) return null;
  const pts = [...solChart.points]
    .filter((p) => Number.isFinite(p.timestampMs) && isPositiveFinite(p.priceUsd))
    .sort((a, b) => a.timestampMs - b.timestampMs);
  let start: number | null = null;
  let end: number | null = null;
  for (const p of pts) {
    if (p.timestampMs <= windowStartMs) start = p.priceUsd;
    if (p.timestampMs <= windowEndMs) end = p.priceUsd;
  }
  if (start !== null && end !== null) return ((end - start) / start) * 100;
  const fallback =
    period === "daily"
      ? solChart.returnPct24h
      : period === "weekly"
        ? solChart.returnPct7d
        : solChart.returnPct30d;
  return typeof fallback === "number" && Number.isFinite(fallback) ? fallback : null;
}

const ALIVE_VERDICTS: ReadonlySet<TrenchVerdict> = new Set(["survivor", "copycat", "zombie"]);

/**
 * Survival of every traded token whose current status is known.
 * - rugged: verdict `rug`
 * - dead/drained: verdict `dead`, `aliveNow === false`, or (no verdict) reserve < $1,000
 * - alive: verdict survivor/copycat/zombie, `aliveNow === true`, or (no verdict) reserve ≥ $1,000
 * Tokens with no verdict, no `aliveNow` and no reserve are not evaluated.
 */
export function computeSurvivalExposure(
  summaries: readonly MatchedTokenTradeSummary[],
): WalletSurvivalExposure {
  let tokensEvaluated = 0;
  let aliveCount = 0;
  let deadOrDrainedCount = 0;
  let ruggedOrCrashedCount = 0;
  for (const s of summaries) {
    const reserveKnown = typeof s.currentReserveUsd === "number" && Number.isFinite(s.currentReserveUsd);
    if (s.verdict === null && s.aliveNow === null && !reserveKnown) continue;
    tokensEvaluated += 1;
    if (s.verdict === "rug") ruggedOrCrashedCount += 1;
    else if (s.verdict === "dead" || s.aliveNow === false) deadOrDrainedCount += 1;
    else if (s.verdict !== null && ALIVE_VERDICTS.has(s.verdict)) aliveCount += 1;
    else if (s.aliveNow === true) aliveCount += 1;
    else if (reserveKnown && (s.currentReserveUsd as number) < LIQUIDITY_RULES.deadReserveUsd)
      deadOrDrainedCount += 1;
    else aliveCount += 1;
  }
  return {
    tokensEvaluated,
    aliveCount,
    deadOrDrainedCount,
    ruggedOrCrashedCount,
    survivalRatePct: tokensEvaluated > 0 ? (aliveCount / tokensEvaluated) * 100 : null,
  };
}

// ---------------------------------------------------------------------------
// Period stats
// ---------------------------------------------------------------------------

export interface ComputeWalletPeriodStatsInput {
  period: WrappedPeriod;
  asOfIso: string;
  trades: readonly WalletTradeRecord[];
  truncatedTape: boolean;
  walletPnl: WalletPnlRecord | null;
  tokenMetadataByAddress: ReadonlyMap<string, TokenMetadataEntry>;
  solChart: SolMarketChart | null;
}

/** Number of top DEXes kept in `topDexes`. */
export const TOP_DEX_LIMIT = 5;

export function computeWalletPeriodStats(input: ComputeWalletPeriodStatsInput): WalletPeriodStats {
  const window = getWrappedWindow(input.period, input.asOfIso);
  const startMs = Date.parse(window.windowStartIso);
  const endMs = Date.parse(window.windowEndIso);

  const windowTrades = prepareWindowTrades(input.trades, startMs, endMs);

  const ledgers = new Map<string, TokenLedger>();
  const dexes = new Map<string, { tradeCount: number; volumeUsd: number }>();
  let totalVolumeUsd = 0;

  windowTrades.forEach((t, order) => {
    const usd = Number.isFinite(t.trade.volumeUsd) && t.trade.volumeUsd > 0 ? t.trade.volumeUsd : 0;
    totalVolumeUsd += usd;
    const dex = dexes.get(t.trade.poolDex) ?? { tradeCount: 0, volumeUsd: 0 };
    dex.tradeCount += 1;
    dex.volumeUsd += usd;
    dexes.set(t.trade.poolDex, dex);

    if (t.tokenAddress === null) return;
    let ledger = ledgers.get(t.tokenAddress);
    if (!ledger) {
      ledger = newLedger(t.tokenAddress);
      ledgers.set(t.tokenAddress, ledger);
    }
    applyTrade(ledger, t, order, input.walletPnl);
  });

  const pnlNames = new Map<string, { symbol: string; name: string }>();
  for (const s of input.walletPnl?.tokenStats ?? []) {
    pnlNames.set(s.tokenAddress, { symbol: s.symbol, name: s.name });
  }

  const enriched = [...ledgers.values()].map((l) =>
    summarizeLedger(l, input.tokenMetadataByAddress.get(l.tokenAddress), pnlNames.get(l.tokenAddress)),
  );

  let matchedCloses = 0;
  let matchedCostUsd = 0;
  let matchedPnlUsd = 0;
  let unmatchedSellUsd = 0;
  let usedLifetimeCostBasisFallback = false;
  let winCount = 0;
  let lossCount = 0;
  for (const { summary: s, matchedCloses: closes, usedFallback } of enriched) {
    matchedCloses += closes;
    matchedCostUsd += s.matchedCostUsd;
    matchedPnlUsd += s.matchedPnlUsd;
    unmatchedSellUsd += s.unmatchedSellUsd;
    if (usedFallback) usedLifetimeCostBasisFallback = true;
    if (closes > 0 && s.matchedPnlUsd > 0) winCount += 1;
    else if (closes > 0 && s.matchedPnlUsd < 0) lossCount += 1;
  }

  const tokenSummaries: MatchedTokenTradeSummary[] = enriched
    .map((e) => e.summary)
    .sort(
      (a, b) =>
        b.matchedPnlUsd - a.matchedPnlUsd ||
        b.buyUsd + b.sellUsd - (a.buyUsd + a.sellUsd) ||
        a.tokenAddress.localeCompare(b.tokenAddress),
    );

  let bestTrade: MatchedTokenTradeSummary | null = null;
  let worstTrade: MatchedTokenTradeSummary | null = null;
  for (const s of tokenSummaries) {
    if (s.matchedPnlUsd > 0 && (!bestTrade || s.matchedPnlUsd > bestTrade.matchedPnlUsd)) bestTrade = s;
    if (s.matchedPnlUsd < 0 && (!worstTrade || s.matchedPnlUsd < worstTrade.matchedPnlUsd)) worstTrade = s;
  }

  const topDexes = [...dexes.entries()]
    .map(([dex, v]) => ({ dex, tradeCount: v.tradeCount, volumeUsd: v.volumeUsd }))
    .sort((a, b) => b.volumeUsd - a.volumeUsd || b.tradeCount - a.tradeCount || a.dex.localeCompare(b.dex))
    .slice(0, TOP_DEX_LIMIT);

  return {
    period: input.period,
    windowLabel: window.windowLabel,
    windowStartIso: window.windowStartIso,
    windowEndIso: window.windowEndIso,
    tradeCount: windowTrades.length,
    uniqueTokensTraded: tokenSummaries.length,
    matchedCloses,
    matchedCostUsd,
    matchedPnlUsd,
    matchedReturnPct: matchedCostUsd > 0 ? (matchedPnlUsd / matchedCostUsd) * 100 : null,
    totalVolumeUsd,
    winCount,
    lossCount,
    winRatePct: winCount + lossCount > 0 ? (winCount / (winCount + lossCount)) * 100 : null,
    unmatchedSellUsd,
    usedLifetimeCostBasisFallback,
    truncatedTape: input.truncatedTape,
    tradesFetched: input.trades.length,
    bestTrade,
    worstTrade,
    tokenSummaries,
    topDexes,
    solBenchmarkReturnPct: computeSolBenchmarkReturnPct(input.solChart, input.period, startMs, endMs),
    survivalExposure: computeSurvivalExposure(tokenSummaries),
  };
}
