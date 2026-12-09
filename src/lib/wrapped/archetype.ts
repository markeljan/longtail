/**
 * Trench Wrapped — deterministic callsign, grade & bag auditor.
 *
 * Every rule is a fixed threshold on numbers computed from CoinGecko data;
 * `reason` quotes the wallet's actual figures and `ruleSummary` states the
 * exact formula that fired.
 */
import type {
  TrenchArchetypeId,
  TrenchArchetypeInfo,
  TrenchGrade,
  WalletBagItem,
  WalletBalancesRecord,
  WalletPeriodStats,
  WalletTokenPnlStat,
  WalletWrappedData,
} from "../contracts";
import type { TrenchVerdict } from "../scoring/trench";
import { LIQUIDITY_RULES, SOL_MINT, USDC_MINT, USDT_MINT, WSOL_MINT, isQuoteMint } from "./pnl";

// ---------------------------------------------------------------------------
// Bag auditor
// ---------------------------------------------------------------------------

export const JLP_MINT = "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4";
export const MSOL_MINT = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
export const JITOSOL_MINT = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";

/** Blue-chip mints never audited as trench bags. */
export const MAJOR_MINTS: ReadonlySet<string> = new Set([
  SOL_MINT,
  WSOL_MINT,
  USDC_MINT,
  USDT_MINT,
  JLP_MINT,
  MSOL_MINT,
  JITOSOL_MINT,
]);

export type WalletPortfolio = WalletWrappedData["portfolio"];

/**
 * Bag status, first match wins:
 * 1. `major`  — mint in {SOL, WSOL, USDC, USDT, JLP, mSOL, jitoSOL}
 * 2. `dead`   — price null, verdict dead/rug, or reserve < $1,000
 * 3. `thin`   — reserve unknown or < $10,000, or position value < $5
 * 4. `active` — everything else
 */
export function classifyBag(
  item: WalletBalancesRecord["balances"][number],
  verdict: TrenchVerdict | null,
): WalletBagItem["status"] {
  if (MAJOR_MINTS.has(item.tokenAddress)) return "major";
  const reserve = item.totalReserveUsd;
  if (item.priceUsd === null || !Number.isFinite(item.priceUsd)) return "dead";
  if (verdict === "dead" || verdict === "rug") return "dead";
  if (typeof reserve === "number" && reserve < LIQUIDITY_RULES.deadReserveUsd) return "dead";
  if (reserve === null || !Number.isFinite(reserve) || reserve < LIQUIDITY_RULES.thinReserveUsd)
    return "thin";
  if ((item.valueUsd ?? 0) < LIQUIDITY_RULES.dustValueUsd) return "thin";
  return "active";
}

export function auditWalletBags(
  balances: WalletBalancesRecord | null,
  verdictByMint: ReadonlyMap<string, TrenchVerdict>,
): WalletPortfolio {
  if (!balances) {
    return {
      totalValueUsd: null,
      totalHoldings: 0,
      activeValueUsd: 0,
      deadOrThinValueUsd: 0,
      deadOrThinCount: 0,
      bags: [],
    };
  }
  const bags: WalletBagItem[] = balances.balances.map((b) => {
    const verdict = verdictByMint.get(b.tokenAddress) ?? null;
    return {
      tokenAddress: b.tokenAddress,
      symbol: b.symbol,
      name: b.name,
      balance: b.balance,
      priceUsd: b.priceUsd,
      valueUsd: b.valueUsd,
      priceChange24hPct: b.priceChange24hPct,
      reserveUsd: b.totalReserveUsd,
      status: classifyBag(b, verdict),
      verdict,
    };
  });
  bags.sort(
    (a, b) =>
      (b.valueUsd ?? 0) - (a.valueUsd ?? 0) || a.tokenAddress.localeCompare(b.tokenAddress),
  );

  let activeValueUsd = 0;
  let deadOrThinValueUsd = 0;
  let deadOrThinCount = 0;
  for (const bag of bags) {
    const v = typeof bag.valueUsd === "number" && Number.isFinite(bag.valueUsd) ? bag.valueUsd : 0;
    if (bag.status === "active") activeValueUsd += v;
    else if (bag.status === "dead" || bag.status === "thin") {
      deadOrThinValueUsd += v;
      deadOrThinCount += 1;
    }
  }
  return {
    totalValueUsd: balances.totalValueUsd,
    totalHoldings: balances.totalHoldings,
    activeValueUsd,
    deadOrThinValueUsd,
    deadOrThinCount,
    bags,
  };
}

// ---------------------------------------------------------------------------
// Archetype classifier
// ---------------------------------------------------------------------------

export const ARCHETYPE_RULES = {
  touristMaxTrades: 3,
  touristMaxLifetimeTokens: 10,
  legendMinPeriodPnlUsd: 5_000,
  legendMinAllTimeRealizedUsd: 25_000,
  legendMinWinRatePct: 55,
  sniperMinWinRatePct: 50,
  sniperMinReturnPct: 30,
  sniperSGradeReturnPct: 100,
  scalperMinTrades: 50,
  /** |PnL| below this, or |return| below `flatReturnPct`, is "near flat". */
  flatPnlUsd: 25,
  flatReturnPct: 5,
  diamondMinActiveShare: 0.7,
  diamondMaxSellRatio: 0.35,
  paperMaxAvgGainUsd: 50,
  exitMaxWinRatePct: 40,
  /** Dead/thin share of non-major bag value, or dead+rugged share of traded tokens. */
  exitHighDeadShare: 0.5,
  kiaMaxPnlUsd: -1_000,
  kiaMaxReturnPct: -50,
} as const;

const R = ARCHETYPE_RULES;

export const ARCHETYPE_CALLSIGNS: Readonly<Record<TrenchArchetypeId, { callsign: string; tagline: string }>> = {
  trench_tourist: { callsign: "Trench Tourist", tagline: "Visited the trenches, took a photo, left." },
  trench_legend: { callsign: "Trench Legend", tagline: "Walked out of the trenches with the bag." },
  sniper: { callsign: "Sniper", tagline: "Picks spots, takes profit, moves on." },
  degen_scalper: { callsign: "Degen Scalper", tagline: "Lives in the order flow." },
  diamond_hands: { callsign: "Diamond Hands", tagline: "Bought it. Still holding it." },
  paper_hands: { callsign: "Paper Hands", tagline: "Right on the entry, early on the exit." },
  exit_liquidity: { callsign: "Exit Liquidity", tagline: "Someone had to buy the top." },
};

export function formatUsd(n: number): string {
  const sign = n < 0 ? "-" : n > 0 ? "+" : "";
  const abs = Math.abs(n);
  const body =
    abs >= 1_000_000
      ? `${(abs / 1_000_000).toFixed(2)}M`
      : abs >= 10_000
        ? `${(abs / 1_000).toFixed(1)}K`
        : abs.toFixed(2);
  return `${sign}$${body}`;
}

export function formatPct(n: number | null): string {
  return n === null ? "n/a" : `${n.toFixed(1)}%`;
}

/**
 * Lifetime token win rate over the listed `topTokens`: non-quote tokens the
 * wallet actually bought (`totalBuyCount > 0`) with realized PnL ≠ 0.
 * Zero-buy tokens (airdrops, dev allocations) have no cost basis, so their
 * "realized PnL" is just proceeds and is not counted as a win.
 */
export function lifetimeWinRatePct(topTokens: readonly WalletTokenPnlStat[]): number | null {
  let wins = 0;
  let decided = 0;
  for (const t of topTokens) {
    if (isQuoteMint(t.tokenAddress)) continue;
    if (!(t.totalBuyCount > 0)) continue;
    const r = t.realizedPnlUsd;
    if (typeof r !== "number" || !Number.isFinite(r) || r === 0) continue;
    decided += 1;
    if (r > 0) wins += 1;
  }
  return decided > 0 ? (wins / decided) * 100 : null;
}

function info(
  id: TrenchArchetypeId,
  grade: TrenchGrade,
  reason: string,
  ruleSummary: string,
): TrenchArchetypeInfo {
  return { id, grade, reason, ruleSummary, ...ARCHETYPE_CALLSIGNS[id] };
}

function exitLiquidityGrade(pnl: number, ret: number | null): TrenchGrade {
  return pnl <= R.kiaMaxPnlUsd || (ret !== null && ret <= R.kiaMaxReturnPct) ? "KIA" : "D";
}

const EXIT_RULE = `matchedPnlUsd < 0 AND (winRatePct < ${R.exitMaxWinRatePct}% OR dead/thin share ≥ ${
  R.exitHighDeadShare * 100
}%) → D; KIA if matchedPnlUsd ≤ -$${Math.abs(R.kiaMaxPnlUsd)} OR matchedReturnPct ≤ ${R.kiaMaxReturnPct}%`;

/**
 * First matching rule wins, in this order:
 * tourist → legend → exit_liquidity (strict) → sniper → degen_scalper →
 * diamond_hands → paper_hands → exit_liquidity (any loss) → diamond_hands (no closes).
 */
export function classifyTrenchArchetype(
  periodStats: WalletPeriodStats,
  portfolio: WalletPortfolio,
  allTimePnl: WalletWrappedData["allTimePnl"],
): TrenchArchetypeInfo {
  const s = periodStats;
  const pnl = s.matchedPnlUsd;
  const ret = s.matchedReturnPct;
  const win = s.winRatePct;
  const trades = s.tradeCount;
  const numbers = `${trades} trades, matched PnL ${formatUsd(pnl)} (${formatPct(ret)} return), win rate ${formatPct(win)} (${s.winCount}W/${s.lossCount}L)`;

  // 1. Tourist
  if (trades < R.touristMaxTrades && allTimePnl.totalTokens < R.touristMaxLifetimeTokens) {
    return info(
      "trench_tourist",
      "C",
      `Only ${trades} trade${trades === 1 ? "" : "s"} in the window and ${allTimePnl.totalTokens} tokens traded lifetime.`,
      `tradeCount < ${R.touristMaxTrades} AND lifetime totalTokens < ${R.touristMaxLifetimeTokens}`,
    );
  }

  // 2. Legend
  const allTimeRealized = allTimePnl.totalRealizedPnlUsd ?? 0;
  const lifetimeWin = lifetimeWinRatePct(allTimePnl.topTokens);
  const periodLegend = pnl >= R.legendMinPeriodPnlUsd && win !== null && win >= R.legendMinWinRatePct;
  const lifetimeLegend =
    allTimeRealized >= R.legendMinAllTimeRealizedUsd &&
    lifetimeWin !== null &&
    lifetimeWin >= R.legendMinWinRatePct;
  if (periodLegend || lifetimeLegend) {
    return info(
      "trench_legend",
      "S",
      periodLegend
        ? `${numbers} in the window.`
        : `All-time realized ${formatUsd(allTimeRealized)} with ${formatPct(lifetimeWin)} of bought tokens closed green.`,
      `(matchedPnlUsd ≥ $${R.legendMinPeriodPnlUsd} AND winRatePct ≥ ${R.legendMinWinRatePct}%) OR (all-time realized ≥ $${R.legendMinAllTimeRealizedUsd} AND lifetime win rate ≥ ${R.legendMinWinRatePct}% over bought tokens in CoinGecko token_stats)`,
    );
  }

  // Dead share: dead/thin bag value over non-major bag value; or dead+rugged traded tokens.
  const nonMajorValue = portfolio.activeValueUsd + portfolio.deadOrThinValueUsd;
  const bagDeadShare = nonMajorValue > 0 ? portfolio.deadOrThinValueUsd / nonMajorValue : 0;
  const ex = s.survivalExposure;
  const tradedDeadShare =
    ex.tokensEvaluated > 0 ? (ex.deadOrDrainedCount + ex.ruggedOrCrashedCount) / ex.tokensEvaluated : 0;
  const deadShare = Math.max(bagDeadShare, tradedDeadShare);

  // 3. Exit liquidity (strict)
  if (pnl < 0 && ((win !== null && win < R.exitMaxWinRatePct) || deadShare >= R.exitHighDeadShare)) {
    return info(
      "exit_liquidity",
      exitLiquidityGrade(pnl, ret),
      `${numbers}; ${(deadShare * 100).toFixed(0)}% dead/thin exposure.`,
      EXIT_RULE,
    );
  }

  // 4. Sniper
  if (
    pnl > 0 &&
    ((win !== null && win >= R.sniperMinWinRatePct) || (ret !== null && ret >= R.sniperMinReturnPct))
  ) {
    return info(
      "sniper",
      ret !== null && ret >= R.sniperSGradeReturnPct ? "S" : "A",
      `${numbers}.`,
      `matchedPnlUsd > 0 AND (winRatePct ≥ ${R.sniperMinWinRatePct}% OR matchedReturnPct ≥ ${R.sniperMinReturnPct}%) → A; S if matchedReturnPct ≥ ${R.sniperSGradeReturnPct}%`,
    );
  }

  // 5. Degen scalper
  if (trades >= R.scalperMinTrades) {
    const flat = Math.abs(pnl) < R.flatPnlUsd || (ret !== null && Math.abs(ret) < R.flatReturnPct);
    const grade: TrenchGrade = flat ? "C" : pnl > 0 ? "B" : "D";
    return info(
      "degen_scalper",
      grade,
      `${numbers} across ${s.uniqueTokensTraded} tokens.`,
      `tradeCount ≥ ${R.scalperMinTrades} → B if PnL > 0, C if near flat (|PnL| < $${R.flatPnlUsd} or |return| < ${R.flatReturnPct}%), D if negative`,
    );
  }

  // 6. Diamond hands
  const sellCount = s.tokenSummaries.reduce((acc, t) => acc + t.sellCount, 0);
  const sellRatio = trades > 0 ? sellCount / trades : 0;
  const activeShare = nonMajorValue > 0 ? portfolio.activeValueUsd / nonMajorValue : 0;
  if (activeShare > R.diamondMinActiveShare && sellRatio < R.diamondMaxSellRatio) {
    return info(
      "diamond_hands",
      pnl >= 0 ? "B" : "C",
      `${(activeShare * 100).toFixed(0)}% of trench bag value is in live tokens and only ${(sellRatio * 100).toFixed(0)}% of ${trades} trades were sells.`,
      `active bag share > ${R.diamondMinActiveShare * 100}% AND sells/trades < ${R.diamondMaxSellRatio * 100}% → B if PnL ≥ 0, else C`,
    );
  }

  // 7. Paper hands
  const avgGain = s.winCount > 0 ? sumPositive(s) / s.winCount : 0;
  if (s.winCount > 0 && (pnl <= 0 || avgGain < R.paperMaxAvgGainUsd)) {
    return info(
      "paper_hands",
      "C",
      `${numbers}; average winning token ${formatUsd(avgGain)}.`,
      `winCount > 0 AND (matchedPnlUsd ≤ 0 OR average win < $${R.paperMaxAvgGainUsd})`,
    );
  }

  // 8. Exit liquidity (any remaining loss)
  if (pnl < 0) {
    return info("exit_liquidity", exitLiquidityGrade(pnl, ret), `${numbers}.`, EXIT_RULE);
  }

  // 9. Fallback: nothing closed at a scored gain or loss
  const unscored =
    s.unmatchedSellUsd > 0
      ? ` ${formatUsd(s.unmatchedSellUsd).replace("+", "")} of sells had no known cost basis and were not scored.`
      : "";
  if (sellRatio >= 0.5) {
    return info(
      "paper_hands",
      "C",
      `${trades} trades, ${(sellRatio * 100).toFixed(0)}% of them sells, but no scored win or loss in the window.${unscored}`,
      "fallback: no scored win/loss AND sells/trades ≥ 50% → C",
    );
  }
  return info(
    "diamond_hands",
    "C",
    `${trades} trades, only ${(sellRatio * 100).toFixed(0)}% sells; no scored win or loss in the window.${unscored}`,
    "fallback: no scored win/loss AND sells/trades < 50% → C",
  );
}

function sumPositive(s: WalletPeriodStats): number {
  return s.tokenSummaries.reduce((acc, t) => acc + (t.matchedPnlUsd > 0 ? t.matchedPnlUsd : 0), 0);
}
