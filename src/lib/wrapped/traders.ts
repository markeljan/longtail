/**
 * Trench Wrapped — best & worst trench traders board.
 *
 * Aggregates CoinGecko Analyst `/top_traders` and `/top_holders` PnL rows across
 * a set of seed tokens. Suspected bots are filtered out, zero-buy insiders are
 * labelled, and losers are only ever wallets CoinGecko reports with negative PnL.
 */
import type {
  TokenTopTraderEntry,
  TopHolderEntry,
  TraderBoardRow,
  TraderBoardSnapshot,
  WrappedPeriod,
  X4o2TraderIdentity,
} from "../contracts";
import { getWrappedWindow } from "./pnl";

export const TRADER_BOT_RULES = {
  /** More than this many trades per token looks like an MEV / sniper bot. */
  maxTradesPerToken: 250,
  /** Net |PnL| below this % of volume on large volume looks like wash trading. */
  minNetPnlPctOfVolumeForLargeVol: 0.5,
  largeVolThresholdUsd: 100_000,
} as const;

export const INSIDER_RULES = {
  maxBuyCount: 0,
  minSellCount: 1,
  minSellUsd: 500,
  description:
    "buyCount === 0 AND sellCount > 0 AND sellUsd ≥ $500: sold tokens CoinGecko never saw it buy (dev allocation, airdrop or transfer in).",
} as const;

/** Unrealized PnL below this counts as a genuine loss for the losers board. */
export const LOSER_UNREALIZED_THRESHOLD_USD = -50;

export const TRADER_BOARD_DEFAULT_LIMIT = 25;

export function isZeroBuyInsider(entry: {
  buyCount: number;
  sellCount: number;
  sellUsd: number;
}): boolean {
  return (
    entry.buyCount === INSIDER_RULES.maxBuyCount &&
    entry.sellCount >= INSIDER_RULES.minSellCount &&
    entry.sellUsd >= INSIDER_RULES.minSellUsd
  );
}

export function detectSuspectedBot(entry: {
  buyCount: number;
  sellCount: number;
  totalVolumeUsd: number;
  realizedPnlUsd: number;
  tokensTraded: number;
}): { isBot: boolean; reason: string | null } {
  const trades = entry.buyCount + entry.sellCount;
  const perToken = trades / Math.max(1, entry.tokensTraded);
  if (perToken > TRADER_BOT_RULES.maxTradesPerToken) {
    return {
      isBot: true,
      reason: `${Math.round(perToken)} trades per token (> ${TRADER_BOT_RULES.maxTradesPerToken})`,
    };
  }
  if (entry.totalVolumeUsd >= TRADER_BOT_RULES.largeVolThresholdUsd) {
    const pct = (Math.abs(entry.realizedPnlUsd) / entry.totalVolumeUsd) * 100;
    if (pct < TRADER_BOT_RULES.minNetPnlPctOfVolumeForLargeVol) {
      return {
        isBot: true,
        reason: `$${Math.round(entry.totalVolumeUsd).toLocaleString("en-US")} volume with net PnL only ${pct.toFixed(2)}% of volume (< ${TRADER_BOT_RULES.minNetPnlPctOfVolumeForLargeVol}%)`,
      };
    }
  }
  return { isBot: false, reason: null };
}

export interface TraderBoardTokenEntry {
  tokenAddress: string;
  symbol: string;
  traders: TokenTopTraderEntry[];
  topHolders?: TopHolderEntry[];
}

export interface BuildTraderBoardInput {
  period: WrappedPeriod;
  asOfIso: string;
  tokenEntries: readonly TraderBoardTokenEntry[];
  x4o2ByWallet?: ReadonlyMap<string, X4o2TraderIdentity>;
  limit?: number;
}

interface WalletTokenLine {
  tokenAddress: string;
  symbol: string;
  realized: number;
  unrealized: number | null;
  buyCount: number;
  sellCount: number;
  buyUsd: number;
  sellUsd: number;
}

function num(n: number | null | undefined): number | null {
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function fromTrader(t: TokenTopTraderEntry, tokenAddress: string, symbol: string): WalletTokenLine {
  return {
    tokenAddress,
    symbol,
    realized: num(t.realizedPnlUsd) ?? 0,
    unrealized: num(t.unrealizedPnlUsd),
    buyCount: t.totalBuyCount,
    sellCount: t.totalSellCount,
    buyUsd: num(t.totalBuyUsd) ?? 0,
    sellUsd: num(t.totalSellUsd) ?? 0,
  };
}

/** Holder rows only count when CoinGecko attached PnL to them (LP / labelled rows have none). */
function fromHolder(h: TopHolderEntry, tokenAddress: string, symbol: string): WalletTokenLine | null {
  const realized = num(h.realizedPnlUsd);
  const unrealized = num(h.unrealizedPnlUsd);
  if (realized === null && unrealized === null) return null;
  return {
    tokenAddress,
    symbol,
    realized: realized ?? 0,
    unrealized,
    buyCount: num(h.totalBuyCount) ?? 0,
    sellCount: num(h.totalSellCount) ?? 0,
    // `/top_holders` does not report USD volume.
    buyUsd: 0,
    sellUsd: 0,
  };
}

function totalPnl(row: TraderBoardRow): number {
  return row.realizedPnlUsd + (row.unrealizedPnlUsd ?? 0);
}

export function buildTraderBoardSnapshot(input: BuildTraderBoardInput): TraderBoardSnapshot {
  const window = getWrappedWindow(input.period, input.asOfIso);
  const limit = input.limit ?? TRADER_BOARD_DEFAULT_LIMIT;

  // wallet → token → line (a trader row beats a holder row for the same token)
  const byWallet = new Map<string, Map<string, WalletTokenLine>>();
  const put = (wallet: string, line: WalletTokenLine, override: boolean) => {
    let tokens = byWallet.get(wallet);
    if (!tokens) {
      tokens = new Map();
      byWallet.set(wallet, tokens);
    }
    if (override || !tokens.has(line.tokenAddress)) tokens.set(line.tokenAddress, line);
  };

  let usedHolders = false;
  for (const entry of input.tokenEntries) {
    for (const t of entry.traders) put(t.address, fromTrader(t, entry.tokenAddress, entry.symbol), true);
    for (const h of entry.topHolders ?? []) {
      usedHolders = true;
      const line = fromHolder(h, entry.tokenAddress, entry.symbol);
      if (line) put(h.address, line, false);
    }
  }

  const rows: TraderBoardRow[] = [];
  let filteredBotCount = 0;
  for (const [wallet, tokens] of byWallet) {
    const lines = [...tokens.values()];
    let realized = 0;
    let unrealized: number | null = null;
    let buyCount = 0;
    let sellCount = 0;
    let volume = 0;
    let insider = false;
    for (const l of lines) {
      realized += l.realized;
      if (l.unrealized !== null) unrealized = (unrealized ?? 0) + l.unrealized;
      buyCount += l.buyCount;
      sellCount += l.sellCount;
      volume += l.buyUsd + l.sellUsd;
      if (isZeroBuyInsider(l)) insider = true;
    }
    const sorted = [...lines].sort(
      (a, b) => b.realized - a.realized || a.tokenAddress.localeCompare(b.tokenAddress),
    );
    const best = sorted[0]!;
    const worstCandidate = sorted[sorted.length - 1]!;
    const worstPnl = worstCandidate.realized + (worstCandidate.unrealized ?? 0);
    const worst = worstPnl < 0 ? worstCandidate : null;

    const bot = detectSuspectedBot({
      buyCount,
      sellCount,
      totalVolumeUsd: volume,
      realizedPnlUsd: realized,
      tokensTraded: lines.length,
    });
    if (bot.isBot) {
      filteredBotCount += 1;
      continue;
    }
    const identity = input.x4o2ByWallet?.get(wallet) ?? null;
    rows.push({
      rank: 0,
      walletAddress: wallet,
      x4o2Identity: identity,
      realizedPnlUsd: realized,
      unrealizedPnlUsd: unrealized,
      totalVolumeUsd: volume,
      buyCount,
      sellCount,
      tokensTraded: lines.length,
      bestTokenSymbol: best.symbol,
      bestTokenAddress: best.tokenAddress,
      worstTokenSymbol: worst?.symbol ?? null,
      worstTokenAddress: worst?.tokenAddress ?? null,
      isZeroBuyInsider: insider,
      isSuspectedBot: false,
      botReason: null,
      source: identity ? "coingecko+x4o2" : "coingecko",
    });
  }

  const isLoser = (r: TraderBoardRow) =>
    r.realizedPnlUsd < 0 ||
    (r.unrealizedPnlUsd !== null && r.unrealizedPnlUsd < LOSER_UNREALIZED_THRESHOLD_USD);

  const losers = rows
    .filter(isLoser)
    .sort((a, b) => totalPnl(a) - totalPnl(b) || a.walletAddress.localeCompare(b.walletAddress))
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  const winners = rows
    .filter((r) => r.realizedPnlUsd > 0 && totalPnl(r) > 0 && !isLoser(r))
    .sort(
      (a, b) =>
        Number(a.isZeroBuyInsider) - Number(b.isZeroBuyInsider) ||
        b.realizedPnlUsd - a.realizedPnlUsd ||
        a.walletAddress.localeCompare(b.walletAddress),
    )
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  const stripBidi = (s: string) =>
    s.replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "");
  const insiderCount = rows.filter((r) => r.isZeroBuyInsider).length;
  const n = input.tokenEntries.length;
  const symbols = input.tokenEntries
    .map((e) => `$${stripBidi(e.symbol).replace(/^\$+/, "")}`)
    .join(", ");
  const endpoints = usedHolders ? "/top_traders + /top_holders" : "/top_traders";
  const scopeDescription =
    n === 0
      ? `No seed tokens supplied; no CoinGecko Analyst ${endpoints} data to rank (${window.windowLabel}).`
      : `Wallets ranked by CoinGecko Analyst ${endpoints} PnL on ${n} seed token${n === 1 ? "" : "s"}${
          symbols ? ` (${symbols})` : ""
        } (seed cohort: ${window.windowLabel}). PnL is each wallet's lifetime PnL on those tokens, not all of Solana. ${filteredBotCount} suspected bot${filteredBotCount === 1 ? "" : "s"} filtered; ${insiderCount} zero-buy insider${insiderCount === 1 ? "" : "s"} labelled.`;

  return {
    period: input.period,
    asOfIso: input.asOfIso,
    windowLabel: window.windowLabel,
    scopeDescription,
    seedTokenCount: n,
    candidateWalletCount: byWallet.size,
    filteredBotCount,
    insiderCount,
    winners,
    losers,
  };
}
