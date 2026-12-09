import { describe, expect, test } from "bun:test";

import type { TokenWithOutcome } from "../../src/lib/contracts";
import { classifyTrenchTokens, scoreTokenOutcome } from "../../src/lib/scoring";
import {
  buildWalletWrappedData,
  filterTokensByWrappedPeriod,
  getWrappedWindow,
} from "../../src/lib/wrapped";
import { loadPoolListFixture } from "../scoring/fixture-loader";
import { loadSolChart, loadWalletBalances, loadWalletPnl, loadWalletTrades } from "./fixtures";

const POOL_AS_OF = "2026-12-01T18:00:00.000Z";

function loadRealTrenchTokens() {
  const byAddr = new Map<string, TokenWithOutcome>();
  for (const f of ["gt-dex-pumpswap-pools.json", "gt-dex-pump-fun-pools.json", "gt-dex-letsbonk-fun-pools.json"]) {
    for (const pool of loadPoolListFixture(f, POOL_AS_OF)) {
      if (byAddr.has(pool.tokenAddress)) continue;
      byAddr.set(pool.tokenAddress, { ...pool, outcome: scoreTokenOutcome(pool, [], POOL_AS_OF) });
    }
  }
  return classifyTrenchTokens([...byAddr.values()], POOL_AS_OF);
}

const TOKENS = loadRealTrenchTokens();

describe("filterTokensByWrappedPeriod (real GeckoTerminal pools)", () => {
  test("keeps only pools created inside each trailing window", () => {
    expect(TOKENS.length).toBeGreaterThan(0);
    const counts: number[] = [];
    for (const period of ["daily", "weekly", "monthly"] as const) {
      const w = getWrappedWindow(period, POOL_AS_OF);
      const out = filterTokensByWrappedPeriod(TOKENS, period, POOL_AS_OF);
      const expected = TOKENS.filter((t) => {
        const ms = t.poolCreatedAt ? Date.parse(t.poolCreatedAt) : NaN;
        return ms >= Date.parse(w.windowStartIso) && ms <= Date.parse(w.windowEndIso);
      });
      expect(out.map((t) => t.tokenAddress)).toEqual(expected.map((t) => t.tokenAddress));
      counts.push(out.length);
    }
    expect(counts[0]!).toBeLessThanOrEqual(counts[1]!);
    expect(counts[1]!).toBeLessThanOrEqual(counts[2]!);
    // The fixtures span far more than 30 days of launches; older pools must be excluded.
    expect(counts[2]!).toBeLessThan(TOKENS.filter((t) => t.poolCreatedAt).length);
  });

  test("boundaries are inclusive and null launch dates are excluded", () => {
    const base = TOKENS[0]!;
    const mk = (poolCreatedAt: string | null, id: string) => ({ ...base, tokenAddress: id, poolCreatedAt });
    const asOf = "2026-12-09T00:00:00.000Z";
    const tokens = [
      mk("2026-12-08T00:00:00.000Z", "day-edge"),
      mk("2026-12-07T23:59:59.999Z", "just-outside-day"),
      mk("2026-12-02T00:00:00.000Z", "week-edge"),
      mk("2026-11-09T00:00:00.000Z", "month-edge"),
      mk("2026-11-08T23:59:59.000Z", "too-old"),
      mk("2026-12-09T00:00:01.000Z", "future"),
      mk(null, "unknown"),
    ];
    const ids = (p: "daily" | "weekly" | "monthly") => filterTokensByWrappedPeriod(tokens, p, asOf).map((t) => t.tokenAddress);
    expect(ids("daily")).toEqual(["day-edge"]);
    expect(ids("weekly")).toEqual(["day-edge", "just-outside-day", "week-edge"]);
    expect(ids("monthly")).toEqual(["day-edge", "just-outside-day", "week-edge", "month-edge"]);
  });

  test("null asOf falls back to the latest snapshotAt; empty input → []", () => {
    expect(filterTokensByWrappedPeriod(TOKENS, "weekly", null)).toEqual(
      filterTokensByWrappedPeriod(TOKENS, "weekly", POOL_AS_OF),
    );
    expect(filterTokensByWrappedPeriod([], "daily", null)).toEqual([]);
  });
});

describe("buildWalletWrappedData", () => {
  const pnl = loadWalletPnl("cg-wallet-active-pnl.json");
  const bal = loadWalletBalances("cg-wallet-active-balances.json");
  const tape = loadWalletTrades("cg-wallet-active-trades.json");
  const sol = loadSolChart();

  test("assembles the real active wallet with grounded share copy and caveats", () => {
    const d = buildWalletWrappedData({
      walletAddress: pnl.walletAddress,
      period: "daily",
      asOfIso: "2026-12-09T17:40:00Z",
      analystKeyAvailable: true,
      walletPnl: pnl,
      balances: bal,
      trades: tape.trades,
      truncatedTape: tape.nextCursor !== null,
      solChart: sol,
    });
    expect(d.walletAddress).toBe("EHdtPWSEcRNPwDsv78yWauCuJpJveGauaLQso9954Nn1");
    expect(d.allTimePnl.totalRealizedPnlUsd).toBeCloseTo(231.07009064396635, 9);
    expect(d.allTimePnl.totalTokens).toBe(1298);
    expect(d.allTimePnl.topTokens.some((t) => t.symbol === "SOL" || t.symbol === "USDC")).toBe(false);
    expect(d.periodStats.tradeCount).toBe(100);
    expect(d.archetype.id).toBe("degen_scalper");
    expect(d.portfolio.bags).toHaveLength(50);
    expect(d.x4o2Identity).toBeNull();
    expect(d.bestTradeChart).toBeNull();
    expect(d.xShareText.length).toBeLessThanOrEqual(280);
    expect(d.xShareText).toContain("Degen Scalper (Grade C)");
    expect(d.xShareText).toContain("100 trades on 25 tokens");
    expect(d.xShareText).toContain("47.8% win rate");
    expect(d.xShareText).toContain(`SOL: +${d.periodStats.solBenchmarkReturnPct!.toFixed(1)}%`);
    expect(d.xShareText.endsWith("dayinthetrenches.xyz")).toBe(true);
    expect(d.caveats.some((c) => c.startsWith("Trade tape truncated: 100 trades"))).toBe(true);
    expect(d.caveats.some((c) => c.includes("excluded from PnL"))).toBe(true);
    expect(d.caveats.some((c) => c.includes("1298 tokens"))).toBe(true);
    expect(d.caveats.some((c) => c.includes("Wallet holds 99 tokens; 50"))).toBe(true);
    // Held tokens pick up live reserve from balances for survival exposure; only overlap is evaluated.
    const held = new Set(bal.balances.map((b) => b.tokenAddress));
    const overlap = d.periodStats.tokenSummaries.filter((t) => held.has(t.tokenAddress));
    expect(d.periodStats.survivalExposure.tokensEvaluated).toBe(overlap.length);
    for (const t of overlap) {
      expect(t.currentReserveUsd).toBe(bal.balances.find((b) => b.tokenAddress === t.tokenAddress)!.totalReserveUsd);
    }
  });

  test("no data at all: honest empty wrapped, no invented numbers", () => {
    const d = buildWalletWrappedData({
      walletAddress: pnl.walletAddress,
      period: "weekly",
      asOfIso: "2026-12-09T17:40:00Z",
      analystKeyAvailable: false,
      walletPnl: null,
      balances: null,
      trades: [],
      truncatedTape: false,
      solChart: null,
    });
    expect(d.allTimePnl).toEqual({ totalRealizedPnlUsd: null, totalUnrealizedPnlUsd: null, totalTokens: 0, topTokens: [] });
    expect(d.portfolio.totalValueUsd).toBeNull();
    expect(d.archetype.id).toBe("trench_tourist");
    expect(d.xShareText).toBe("My trenches, last 7 days: Trench Tourist (Grade C). No trades this window. dayinthetrenches.xyz");
    expect(d.caveats).toContain("No trades in this window.");
    expect(d.caveats).toContain("SOL benchmark unavailable for this window.");
    expect(d.caveats[0]).toContain("No CoinGecko Analyst key");
  });
});
