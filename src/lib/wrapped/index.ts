/**
 * Trench Wrapped — period cohort filtering, wallet assembler & share copy.
 */
import type {
  FeaturedTradeChartReceipt,
  SolMarketChart,
  WalletBalancesRecord,
  WalletPnlRecord,
  WalletTokenPnlStat,
  WalletTradeRecord,
  WalletWrappedData,
  WrappedPeriod,
  X4o2TraderIdentity,
} from "../contracts";
import type { TrenchToken, TrenchVerdict } from "../scoring/trench";
import { auditWalletBags, classifyTrenchArchetype, formatPct, formatUsd } from "./archetype";
import {
  WRAPPED_PERIOD_LABELS,
  computeWalletPeriodStats,
  getWrappedWindow,
  isQuoteMint,
  type TokenMetadataEntry,
} from "./pnl";

export * from "./pnl";
export * from "./archetype";
export * from "./traders";

/**
 * Tokens whose pool was created inside the trailing period window ending at
 * `asOfIso` (inclusive). When `asOfIso` is null the latest `snapshotAt` in the
 * input is used. Tokens without a parseable `poolCreatedAt` are excluded since
 * their launch date cannot be verified.
 */
export function filterTokensByWrappedPeriod(
  tokens: readonly TrenchToken[],
  period: WrappedPeriod,
  asOfIso: string | null,
): TrenchToken[] {
  let ref = asOfIso;
  if (ref === null || !Number.isFinite(Date.parse(ref))) {
    let latest = Number.NEGATIVE_INFINITY;
    for (const t of tokens) {
      const ms = Date.parse(t.snapshotAt);
      if (Number.isFinite(ms) && ms > latest) latest = ms;
    }
    if (!Number.isFinite(latest)) return [];
    ref = new Date(latest).toISOString();
  }
  const w = getWrappedWindow(period, ref);
  const startMs = Date.parse(w.windowStartIso);
  const endMs = Date.parse(w.windowEndIso);
  return tokens.filter((t) => {
    if (!t.poolCreatedAt) return false;
    const ms = Date.parse(t.poolCreatedAt);
    return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
  });
}

export interface BuildWalletWrappedInput {
  walletAddress: string;
  period: WrappedPeriod;
  asOfIso: string;
  analystKeyAvailable: boolean;
  x4o2Identity?: X4o2TraderIdentity | null;
  walletPnl: WalletPnlRecord | null;
  balances: WalletBalancesRecord | null;
  trades: readonly WalletTradeRecord[];
  truncatedTape: boolean;
  tokenMetadataByAddress?: ReadonlyMap<string, TokenMetadataEntry>;
  verdictByMint?: ReadonlyMap<string, TrenchVerdict>;
  solChart: SolMarketChart | null;
  bestTradeChart?: FeaturedTradeChartReceipt | null;
  worstTradeChart?: FeaturedTradeChartReceipt | null;
  /** Public site origin used in the share copy. */
  siteUrl?: string;
}

export const WRAPPED_SITE_URL = "dayinthetrenches.xyz";
const X_MAX_CHARS = 280;

/** Non-quote lifetime token stats, best realized first. */
export function selectTopLifetimeTokens(walletPnl: WalletPnlRecord | null): WalletTokenPnlStat[] {
  if (!walletPnl) return [];
  return walletPnl.tokenStats
    .filter((t) => !isQuoteMint(t.tokenAddress))
    .sort(
      (a, b) =>
        (b.realizedPnlUsd ?? 0) - (a.realizedPnlUsd ?? 0) ||
        a.tokenAddress.localeCompare(b.tokenAddress),
    );
}

export function buildWalletWrappedData(input: BuildWalletWrappedInput): WalletWrappedData {
  const verdictByMint = input.verdictByMint ?? new Map<string, TrenchVerdict>();
  const metadata = new Map<string, TokenMetadataEntry>(input.tokenMetadataByAddress ?? []);
  for (const [mint, verdict] of verdictByMint) {
    const existing = metadata.get(mint);
    if (existing && existing.verdict == null) metadata.set(mint, { ...existing, verdict });
  }
  // Wallet balances carry live price/reserve for held tokens; use them where no metadata exists.
  for (const b of input.balances?.balances ?? []) {
    if (metadata.has(b.tokenAddress)) continue;
    metadata.set(b.tokenAddress, {
      symbol: b.symbol,
      name: b.name,
      reserveUsd: b.totalReserveUsd,
      priceUsd: b.priceUsd,
      priceChange24hPct: b.priceChange24hPct,
      verdict: verdictByMint.get(b.tokenAddress) ?? null,
      aliveNow: null,
    });
  }

  const periodStats = computeWalletPeriodStats({
    period: input.period,
    asOfIso: input.asOfIso,
    trades: input.trades,
    truncatedTape: input.truncatedTape,
    walletPnl: input.walletPnl,
    tokenMetadataByAddress: metadata,
    solChart: input.solChart,
  });

  const allTimePnl: WalletWrappedData["allTimePnl"] = {
    totalRealizedPnlUsd: input.walletPnl?.totalRealizedPnlUsd ?? null,
    totalUnrealizedPnlUsd: input.walletPnl?.totalUnrealizedPnlUsd ?? null,
    totalTokens: input.walletPnl?.totalTokens ?? 0,
    topTokens: selectTopLifetimeTokens(input.walletPnl),
  };
  const portfolio = auditWalletBags(input.balances, verdictByMint);
  const archetype = classifyTrenchArchetype(periodStats, portfolio, allTimePnl);

  const data: WalletWrappedData = {
    walletAddress: input.walletAddress,
    period: input.period,
    asOfIso: input.asOfIso,
    analystKeyAvailable: input.analystKeyAvailable,
    x4o2Identity: input.x4o2Identity ?? null,
    allTimePnl,
    portfolio,
    periodStats,
    archetype,
    bestTradeChart: input.bestTradeChart ?? null,
    worstTradeChart: input.worstTradeChart ?? null,
    solChart: input.solChart,
    xShareText: "",
    caveats: [],
  };
  data.caveats = buildWrappedCaveats(data);
  data.xShareText = buildWrappedShareText(data, input.siteUrl ?? WRAPPED_SITE_URL);
  return data;
}

export function buildWrappedCaveats(data: WalletWrappedData): string[] {
  const s = data.periodStats;
  const caveats: string[] = [];
  if (!data.analystKeyAvailable) {
    caveats.push("No CoinGecko Analyst key: wallet PnL, balances and trades endpoints were unavailable.");
  }
  if (s.truncatedTape) {
    caveats.push(
      `Trade tape truncated: ${s.tradesFetched} trades fetched and more exist, so the window may be incomplete.`,
    );
  }
  if (s.unmatchedSellUsd > 0) {
    caveats.push(
      `${formatUsd(s.unmatchedSellUsd).replace("+", "")} of sells had no in-window buy or lifetime cost basis and are excluded from PnL (not counted as profit).`,
    );
  }
  if (s.usedLifetimeCostBasisFallback) {
    caveats.push(
      "Some sells closed positions opened before the window; their cost uses CoinGecko's lifetime average buy price.",
    );
  }
  if (data.allTimePnl.totalTokens > data.allTimePnl.topTokens.length && data.allTimePnl.totalTokens > 0) {
    caveats.push(
      `All-time PnL covers ${data.allTimePnl.totalTokens} tokens; per-token stats list only the ${data.allTimePnl.topTokens.length} non-quote tokens CoinGecko returned.`,
    );
  }
  if (data.portfolio.totalHoldings > data.portfolio.bags.length) {
    caveats.push(
      `Wallet holds ${data.portfolio.totalHoldings} tokens; ${data.portfolio.bags.length} were returned and audited.`,
    );
  }
  if (s.solBenchmarkReturnPct === null) caveats.push("SOL benchmark unavailable for this window.");
  if (s.tradeCount === 0) caveats.push("No trades in this window.");
  return caveats;
}

export function buildWrappedShareText(data: WalletWrappedData, siteUrl: string = WRAPPED_SITE_URL): string {
  const s = data.periodStats;
  const a = data.archetype;
  const label = WRAPPED_PERIOD_LABELS[data.period].toLowerCase();
  const parts: string[] = [`My trenches, ${label}: ${a.callsign} (Grade ${a.grade}).`];
  if (s.tradeCount === 0) {
    parts.push("No trades this window.");
  } else {
    parts.push(
      s.matchedCloses === 0
        ? `${s.tradeCount} trades on ${s.uniqueTokensTraded} tokens, no buy-matched sells to score.`
        : `${s.tradeCount} trades on ${s.uniqueTokensTraded} tokens, realized ${formatUsd(s.matchedPnlUsd)}${
            s.winRatePct !== null ? `, ${formatPct(s.winRatePct)} win rate` : ""
          }.`,
    );
    if (s.bestTrade) parts.push(`Best: $${s.bestTrade.symbol} ${formatUsd(s.bestTrade.matchedPnlUsd)}.`);
  }
  if (s.solBenchmarkReturnPct !== null) {
    const sol = s.solBenchmarkReturnPct;
    parts.push(`SOL: ${sol >= 0 ? "+" : ""}${sol.toFixed(1)}%.`);
  }
  const tail = ` ${siteUrl}`;
  let text = parts.join(" ");
  while (text.length + tail.length > X_MAX_CHARS && parts.length > 1) {
    parts.pop();
    text = parts.join(" ");
  }
  return `${text}${tail}`;
}
