import { describe, expect, test } from "bun:test";

import type { WalletPnlRecord } from "../../src/lib/contracts";
import {
  QUOTE_MINTS,
  SOL_MINT,
  USDC_MINT,
  USDT_MINT,
  WSOL_MINT,
  computeSolBenchmarkReturnPct,
  computeSurvivalExposure,
  computeWalletPeriodStats,
  getWrappedWindow,
  resolveTrade,
} from "../../src/lib/wrapped";
import { loadSolChart, loadWalletPnl, loadWalletTrades } from "./fixtures";
import { swap } from "./helpers";

const ACTIVE_PNL = loadWalletPnl("cg-wallet-active-pnl.json");
const ACTIVE = loadWalletTrades("cg-wallet-active-trades.json");
const VIDA_PNL = loadWalletPnl("cg-wallet-pnl.json");
const VIDA = loadWalletTrades("cg-wallet-trades.json");
const SOL_CHART = loadSolChart();
const AS_OF = "2026-12-09T17:40:00Z";
const WBTC = "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh";
const TOKEN = "TestMint1111111111111111111111111111111pump";

function stats(over: Partial<Parameters<typeof computeWalletPeriodStats>[0]> = {}) {
  return computeWalletPeriodStats({
    period: "daily",
    asOfIso: AS_OF,
    trades: [],
    truncatedTape: false,
    walletPnl: null,
    tokenMetadataByAddress: new Map(),
    solChart: null,
    ...over,
  });
}

describe("quote mints & windows", () => {
  test("exact Solana quote mint constants", () => {
    expect(WSOL_MINT).toBe("So11111111111111111111111111111111111111112");
    expect(SOL_MINT).toBe("11111111111111111111111111111111");
    expect(USDC_MINT).toBe("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
    expect(USDT_MINT).toBe("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB");
    expect(QUOTE_MINTS.size).toBe(4);
  });

  test("getWrappedWindow returns exact trailing UTC windows", () => {
    const d = getWrappedWindow("daily", AS_OF);
    expect(d).toEqual({
      windowStartIso: "2026-12-08T17:40:00.000Z",
      windowEndIso: "2026-12-09T17:40:00.000Z",
      windowLabel: "Last 24 hours: Dec 8, 2026 17:40 – Dec 9, 2026 17:40 UTC",
      days: 1,
    });
    const w = getWrappedWindow("weekly", AS_OF);
    expect(w.windowStartIso).toBe("2026-12-02T17:40:00.000Z");
    expect(w.days).toBe(7);
    expect(w.windowLabel).toBe("Last 7 days: Dec 2, 2026 17:40 – Dec 9, 2026 17:40 UTC");
    const m = getWrappedWindow("monthly", AS_OF);
    expect(m.windowStartIso).toBe("2026-11-09T17:40:00.000Z");
    expect(m.days).toBe(30);
    expect(() => getWrappedWindow("daily", "not-a-date")).toThrow();
  });
});

describe("resolveTrade on real CoinGecko trades", () => {
  test("sell of a meme into WSOL resolves to the meme with volume/amount price", () => {
    const t = ACTIVE.trades[0]!;
    const r = resolveTrade(t)!;
    expect(r.tokenAddress).toBe("82sxdXNCc8dN7xeUNLxbbeNMnAg2NRi57oVxPEjspump");
    expect(r.side).toBe("sell");
    expect(r.tokenAmount).toBe(t.fromTokenAmount);
    expect(r.unitPriceUsd).toBeCloseTo(t.volumeUsd / t.fromTokenAmount, 12);
  });

  test("a CoinGecko 'sell' from WSOL into a token is an economic buy of that token", () => {
    const t = ACTIVE.trades.find((x) => x.kind === "sell" && x.fromTokenAddress === WSOL_MINT)!;
    const r = resolveTrade(t)!;
    expect(r.side).toBe("buy");
    expect(r.tokenAddress).toBe(t.toTokenAddress);
  });

  test("quote↔quote swaps move no meme position", () => {
    const r = resolveTrade(swap({ id: "q", blockTimestamp: AS_OF, side: "buy", token: USDC_MINT, tokenAmount: 10, volumeUsd: 10 }))!;
    expect(r.tokenAddress).toBeNull();
  });
});

describe("computeWalletPeriodStats on the real active-wallet tape", () => {
  const s = stats({
    trades: ACTIVE.trades,
    truncatedTape: ACTIVE.nextCursor !== null,
    walletPnl: ACTIVE_PNL,
    solChart: SOL_CHART,
  });

  test("ledger totals match the raw tape", () => {
    expect(s.tradesFetched).toBe(100);
    expect(s.tradeCount).toBe(100);
    expect(s.truncatedTape).toBe(true);
    const vol = ACTIVE.trades.reduce((a, t) => a + t.volumeUsd, 0);
    expect(s.totalVolumeUsd).toBeCloseTo(vol, 9);
    expect(s.uniqueTokensTraded).toBe(25);
    expect(s.winCount).toBe(11);
    expect(s.lossCount).toBe(12);
    expect(s.winRatePct).toBeCloseTo((11 / 23) * 100, 9);
    expect(s.matchedPnlUsd).toBeCloseTo(
      s.tokenSummaries.reduce((a, t) => a + t.matchedProceedsUsd - t.matchedCostUsd, 0),
      9,
    );
    expect(s.matchedReturnPct).toBeCloseTo((s.matchedPnlUsd / s.matchedCostUsd) * 100, 9);
  });

  test("pre-window sell with no lifetime cost basis is unmatched, never $0-cost profit", () => {
    // 5SKj… was sold once (2026-12-08T23:15:19Z) with no buy on the tape and no token_stats row.
    const t = ACTIVE.trades.find((x) => x.fromTokenAddress.startsWith("5SKjPCF4"))!;
    const row = s.tokenSummaries.find((x) => x.tokenAddress === t.fromTokenAddress)!;
    expect(row.matchedCostUsd).toBe(0);
    expect(row.matchedPnlUsd).toBe(0);
    expect(row.unmatchedSellUsd).toBeCloseTo(t.volumeUsd, 12);
    expect(s.unmatchedSellUsd).toBeCloseTo(t.volumeUsd, 12);
    expect(s.usedLifetimeCostBasisFallback).toBe(false);
  });

  test("best and worst trades, DEX mix and SOL benchmark come from the tape", () => {
    expect(s.bestTrade!.tokenAddress).toBe("8qaUqpEvLPLL7Yy8Qrh9U3Bm2XfQgaHRRSc3iDe7pump");
    expect(s.bestTrade!.matchedPnlUsd).toBeGreaterThan(0);
    expect(s.worstTrade!.tokenAddress).toBe("nHNRQxyPyqb5DJrKgV9e3rkgqUgZ2wW1iqm3tkMaFDJ");
    expect(s.worstTrade!.matchedPnlUsd).toBeLessThan(0);
    for (const t of s.tokenSummaries) {
      expect(t.matchedPnlUsd).toBeLessThanOrEqual(s.bestTrade!.matchedPnlUsd);
      expect(t.matchedPnlUsd).toBeGreaterThanOrEqual(s.worstTrade!.matchedPnlUsd);
    }
    expect(s.topDexes[0]).toEqual({
      dex: "pumpswap",
      tradeCount: 90,
      volumeUsd: ACTIVE.trades.filter((t) => t.poolDex === "pumpswap").reduce((a, t) => a + t.volumeUsd, 0),
    });
    expect(s.topDexes.length).toBeLessThanOrEqual(5);
    // Last point ≤ window start (2026-12-08 00:00) → last point ≤ window end.
    const pts = SOL_CHART.points;
    const start = [...pts].filter((p) => p.timestampMs <= Date.parse(s.windowStartIso)).pop()!;
    const end = [...pts].filter((p) => p.timestampMs <= Date.parse(s.windowEndIso)).pop()!;
    expect(s.solBenchmarkReturnPct).toBeCloseTo(((end.priceUsd - start.priceUsd) / start.priceUsd) * 100, 9);
  });

  test("chart markers are ascending and priced from volume / amount", () => {
    for (const t of s.tokenSummaries) {
      for (let i = 1; i < t.markers.length; i += 1) {
        expect(t.markers[i]!.timestampSec).toBeGreaterThanOrEqual(t.markers[i - 1]!.timestampSec);
      }
      expect(t.markers.length).toBe(t.buyCount + t.sellCount);
    }
    const m = s.bestTrade!.markers[0]!;
    const raw = ACTIVE.trades.find((t) => t.txHash === m.txHash && resolveTrade(t)!.tokenAddress === s.bestTrade!.tokenAddress)!;
    expect(m.priceUsd).toBeCloseTo(raw.volumeUsd / raw.toTokenAmount, 12);
    expect(m.kind).toBe("buy");
  });

  test("deterministic", () => {
    const again = stats({ trades: ACTIVE.trades, truncatedTape: true, walletPnl: ACTIVE_PNL, solChart: SOL_CHART });
    expect(again).toEqual(s);
  });
});

describe("lifetime cost-basis fallback on real data", () => {
  test("WBTC sold before its in-window buy uses CoinGecko lifetime average buy price", () => {
    // Window 2026-12-09T16:11:56Z → 2026-12-10T16:11:56Z drops the 16:11:55 WBTC buy but keeps the 16:11:58 sell.
    const s = stats({ asOfIso: "2026-12-10T16:11:56Z", trades: ACTIVE.trades, walletPnl: ACTIVE_PNL });
    const avg = ACTIVE_PNL.tokenStats.find((t) => t.tokenAddress === WBTC)!.averageBuyPriceUsd!;
    expect(avg).toBeGreaterThan(0);
    const preSell = ACTIVE.trades.find((t) => t.blockTimestamp === "2026-12-09T16:11:58Z" && t.fromTokenAddress === WBTC)!;
    const inBuy = ACTIVE.trades.find((t) => t.blockTimestamp === "2026-12-09T17:30:33Z" && t.toTokenAddress === WBTC)!;
    const inSell = ACTIVE.trades.find((t) => t.blockTimestamp === "2026-12-09T17:30:37Z" && t.fromTokenAddress === WBTC)!;
    const row = s.tokenSummaries.find((t) => t.tokenAddress === WBTC)!;
    expect(s.usedLifetimeCostBasisFallback).toBe(true);
    // FIFO: the later sell (0.00002088) is matched against the in-window buy (0.00002147).
    const inUnit = inBuy.volumeUsd / inBuy.toTokenAmount;
    const expectedCost = preSell.fromTokenAmount * avg + inSell.fromTokenAmount * inUnit;
    expect(row.matchedCostUsd).toBeCloseTo(expectedCost, 9);
    expect(row.matchedProceedsUsd).toBeCloseTo(preSell.volumeUsd + inSell.volumeUsd, 9);
    // EhdU… has no token_stats row, so its pre-window sell stays unmatched.
    const ehdu = s.tokenSummaries.find((t) => t.tokenAddress.startsWith("EhdUhWkz"))!;
    expect(ehdu.unmatchedSellUsd).toBeGreaterThan(0);
  });

  test("zero average buy price (VIDA insider wallet) is never used as cost basis", () => {
    const s = stats({ period: "weekly", trades: VIDA.trades, walletPnl: VIDA_PNL });
    expect(s.tradeCount).toBe(7);
    expect(s.matchedCloses).toBe(0);
    expect(s.matchedPnlUsd).toBe(0);
    expect(s.matchedReturnPct).toBeNull();
    expect(s.winRatePct).toBeNull();
    expect(s.usedLifetimeCostBasisFallback).toBe(false);
    expect(s.unmatchedSellUsd).toBeCloseTo(VIDA.trades.reduce((a, t) => a + t.volumeUsd, 0), 6);
    expect(s.bestTrade).toBeNull();
    expect(s.worstTrade).toBeNull();
  });

  test("synthetic fallback cost = excess qty × lifetime avg", () => {
    const pnl: WalletPnlRecord = {
      ...ACTIVE_PNL,
      tokenStats: [{ ...ACTIVE_PNL.tokenStats[2]!, tokenAddress: TOKEN, averageBuyPriceUsd: 0.5 }],
    };
    const s = stats({
      walletPnl: pnl,
      trades: [
        swap({ id: "b", blockTimestamp: "2026-12-09T10:00:00Z", side: "buy", token: TOKEN, tokenAmount: 100, volumeUsd: 100 }),
        swap({ id: "s", blockTimestamp: "2026-12-09T11:00:00Z", side: "sell", token: TOKEN, tokenAmount: 150, volumeUsd: 300 }),
      ],
    });
    expect(s.matchedCostUsd).toBeCloseTo(100 + 50 * 0.5, 9);
    expect(s.matchedPnlUsd).toBeCloseTo(300 - 125, 9);
    expect(s.unmatchedSellUsd).toBe(0);
    expect(s.usedLifetimeCostBasisFallback).toBe(true);
  });
});

describe("FIFO edge cases", () => {
  test("positive win: FIFO consumes the cheapest-first lot", () => {
    const s = stats({
      trades: [
        swap({ id: "b1", blockTimestamp: "2026-12-09T10:00:00Z", side: "buy", token: TOKEN, tokenAmount: 100, volumeUsd: 10 }),
        swap({ id: "b2", blockTimestamp: "2026-12-09T11:00:00Z", side: "buy", token: TOKEN, tokenAmount: 100, volumeUsd: 20 }),
        swap({ id: "s1", blockTimestamp: "2026-12-09T12:00:00Z", side: "sell", token: TOKEN, tokenAmount: 150, volumeUsd: 45 }),
      ],
    });
    expect(s.matchedCostUsd).toBeCloseTo(10 + 10, 9);
    expect(s.matchedPnlUsd).toBeCloseTo(25, 9);
    expect(s.matchedReturnPct).toBeCloseTo(125, 9);
    expect(s.winCount).toBe(1);
    expect(s.lossCount).toBe(0);
    expect(s.winRatePct).toBe(100);
    expect(s.matchedCloses).toBe(1);
    expect(s.bestTrade!.avgBuyPriceUsd).toBeCloseTo(0.15, 12);
    expect(s.bestTrade!.avgSellPriceUsd).toBeCloseTo(0.3, 12);
    expect(s.worstTrade).toBeNull();
  });

  test("realized loss", () => {
    const s = stats({
      trades: [
        swap({ id: "b", blockTimestamp: "2026-12-09T10:00:00Z", side: "buy", token: TOKEN, tokenAmount: 100, volumeUsd: 50 }),
        swap({ id: "s", blockTimestamp: "2026-12-09T12:00:00Z", side: "sell", token: TOKEN, tokenAmount: 100, volumeUsd: 20 }),
      ],
    });
    expect(s.matchedPnlUsd).toBeCloseTo(-30, 9);
    expect(s.matchedReturnPct).toBeCloseTo(-60, 9);
    expect(s.lossCount).toBe(1);
    expect(s.winRatePct).toBe(0);
    expect(s.worstTrade!.tokenAddress).toBe(TOKEN);
    expect(s.bestTrade).toBeNull();
  });

  test("unmatched pre-window sell without lifetime basis is tracked, not profit", () => {
    const s = stats({
      trades: [swap({ id: "s", blockTimestamp: "2026-12-09T12:00:00Z", side: "sell", token: TOKEN, tokenAmount: 100, volumeUsd: 80 })],
    });
    expect(s.matchedPnlUsd).toBe(0);
    expect(s.unmatchedSellUsd).toBe(80);
    expect(s.winCount).toBe(0);
  });

  test("anomalous trades excluded, duplicate ids deduped, out-of-window dropped", () => {
    const buy = swap({ id: "b", blockTimestamp: "2026-12-09T10:00:00Z", side: "buy", token: TOKEN, tokenAmount: 100, volumeUsd: 10 });
    const s = stats({
      trades: [
        buy,
        { ...buy },
        swap({ id: "x", blockTimestamp: "2026-12-09T10:30:00Z", side: "buy", token: TOKEN, tokenAmount: 1, volumeUsd: 1_000_000, isAnomalous: true }),
        swap({ id: "old", blockTimestamp: "2026-12-01T10:00:00Z", side: "buy", token: TOKEN, tokenAmount: 100, volumeUsd: 999 }),
        swap({ id: "s", blockTimestamp: "2026-12-09T12:00:00Z", side: "sell", token: TOKEN, tokenAmount: 100, volumeUsd: 30 }),
      ],
    });
    expect(s.tradesFetched).toBe(5);
    expect(s.tradeCount).toBe(2);
    expect(s.totalVolumeUsd).toBe(40);
    expect(s.matchedPnlUsd).toBeCloseTo(20, 9);
  });

  test("window bounds are inclusive", () => {
    const s = stats({
      trades: [
        swap({ id: "a", blockTimestamp: "2026-12-08T17:40:00Z", side: "buy", token: TOKEN, tokenAmount: 1, volumeUsd: 1 }),
        swap({ id: "b", blockTimestamp: AS_OF, side: "sell", token: TOKEN, tokenAmount: 1, volumeUsd: 2 }),
        swap({ id: "c", blockTimestamp: "2026-12-09T17:40:01Z", side: "sell", token: TOKEN, tokenAmount: 1, volumeUsd: 2 }),
      ],
    });
    expect(s.tradeCount).toBe(2);
  });

  test("empty trades yield zeros and nulls, never invented numbers", () => {
    const s = stats();
    expect(s.tradeCount).toBe(0);
    expect(s.uniqueTokensTraded).toBe(0);
    expect(s.matchedPnlUsd).toBe(0);
    expect(s.matchedReturnPct).toBeNull();
    expect(s.winRatePct).toBeNull();
    expect(s.bestTrade).toBeNull();
    expect(s.worstTrade).toBeNull();
    expect(s.topDexes).toEqual([]);
    expect(s.solBenchmarkReturnPct).toBeNull();
    expect(s.survivalExposure.survivalRatePct).toBeNull();
  });
});

describe("benchmarks & survival", () => {
  test("SOL benchmark falls back to the precomputed return only when points miss the window", () => {
    const chart = { ...SOL_CHART, points: [], returnPct7d: -12.5 };
    expect(computeSolBenchmarkReturnPct(chart, "weekly", 0, 1)).toBe(-12.5);
    expect(computeSolBenchmarkReturnPct(null, "weekly", 0, 1)).toBeNull();
  });

  test("survival exposure classifies by verdict, aliveNow and reserve", () => {
    const base = stats({
      trades: [swap({ id: "b", blockTimestamp: "2026-12-09T10:00:00Z", side: "buy", token: TOKEN, tokenAmount: 1, volumeUsd: 1 })],
    }).tokenSummaries[0]!;
    const ex = computeSurvivalExposure([
      { ...base, verdict: "rug" },
      { ...base, verdict: "dead" },
      { ...base, verdict: "survivor" },
      { ...base, verdict: null, aliveNow: false },
      { ...base, verdict: null, currentReserveUsd: 500 },
      { ...base, verdict: null, currentReserveUsd: 50_000 },
      { ...base },
    ]);
    expect(ex).toEqual({
      tokensEvaluated: 6,
      aliveCount: 2,
      deadOrDrainedCount: 3,
      ruggedOrCrashedCount: 1,
      survivalRatePct: (2 / 6) * 100,
    });
  });
});
