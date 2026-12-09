import { describe, expect, test } from "bun:test";

import type { WalletPeriodStats, WalletWrappedData } from "../../src/lib/contracts";
import {
  MAJOR_MINTS,
  auditWalletBags,
  classifyTrenchArchetype,
  computeWalletPeriodStats,
  lifetimeWinRatePct,
  selectTopLifetimeTokens,
  type WalletPortfolio,
} from "../../src/lib/wrapped";
import { loadWalletBalances, loadWalletPnl, loadWalletTrades } from "./fixtures";

const AS_OF = "2026-12-09T17:40:00Z";
const ACTIVE_PNL = loadWalletPnl("cg-wallet-active-pnl.json");
const ACTIVE_BAL = loadWalletBalances("cg-wallet-active-balances.json");
const ACTIVE = loadWalletTrades("cg-wallet-active-trades.json");
const WHALE_PNL = loadWalletPnl("cg-wallet-pnl.json");
const WHALE_BAL = loadWalletBalances("cg-wallet-balances.json");
const WHALE = loadWalletTrades("cg-wallet-trades.json");

const REAL_ACTIVE_STATS = computeWalletPeriodStats({
  period: "daily",
  asOfIso: AS_OF,
  trades: ACTIVE.trades,
  truncatedTape: true,
  walletPnl: ACTIVE_PNL,
  tokenMetadataByAddress: new Map(),
  solChart: null,
});
const EMPTY_STATS = computeWalletPeriodStats({
  period: "daily",
  asOfIso: AS_OF,
  trades: [],
  truncatedTape: false,
  walletPnl: null,
  tokenMetadataByAddress: new Map(),
  solChart: null,
});
const EMPTY_PORTFOLIO = auditWalletBags(null, new Map());
const NO_LIFETIME: WalletWrappedData["allTimePnl"] = {
  totalRealizedPnlUsd: null,
  totalUnrealizedPnlUsd: null,
  totalTokens: 0,
  topTokens: [],
};
const ACTIVE_LIFETIME: WalletWrappedData["allTimePnl"] = {
  totalRealizedPnlUsd: ACTIVE_PNL.totalRealizedPnlUsd,
  totalUnrealizedPnlUsd: ACTIVE_PNL.totalUnrealizedPnlUsd,
  totalTokens: ACTIVE_PNL.totalTokens,
  topTokens: selectTopLifetimeTokens(ACTIVE_PNL),
};

function withStats(over: Partial<WalletPeriodStats>): WalletPeriodStats {
  return { ...EMPTY_STATS, tradeCount: 10, ...over };
}

describe("auditWalletBags (real balances)", () => {
  test("active-wallet bags: majors, dead and thin classified from CoinGecko reserve/value", () => {
    const p = auditWalletBags(ACTIVE_BAL, new Map());
    expect(p.totalHoldings).toBe(99);
    expect(p.totalValueUsd).toBeCloseTo(22.2686438238016, 9);
    expect(p.bags).toHaveLength(50);
    const by = (sym: string) => p.bags.find((b) => b.symbol === sym)!;
    expect(by("SOL").status).toBe("major");
    expect(by("USDC").status).toBe("major");
    expect(by("QQQx").status).toBe("thin"); // $1.75M reserve but $2.30 position (< $5)
    expect(by("MoonBoy").status).toBe("thin");
    expect(p.bags.find((b) => b.symbol === "QRL" && (b.reserveUsd ?? 0) < 1000)!.status).toBe("dead");
    for (let i = 1; i < p.bags.length; i += 1) {
      expect(p.bags[i - 1]!.valueUsd ?? 0).toBeGreaterThanOrEqual(p.bags[i]!.valueUsd ?? 0);
    }
    const deadThin = p.bags.filter((b) => b.status === "dead" || b.status === "thin");
    expect(p.deadOrThinCount).toBe(deadThin.length);
    expect(p.deadOrThinValueUsd).toBeCloseTo(deadThin.reduce((a, b) => a + (b.valueUsd ?? 0), 0), 9);
    expect(p.activeValueUsd).toBe(0);
  });

  test("whale bags with deep reserves are active; verdict rug forces dead", () => {
    const p = auditWalletBags(WHALE_BAL, new Map());
    expect(p.bags.filter((b) => b.status === "active").map((b) => b.symbol)).toEqual(["UBF", "AU79", "UBF"]);
    expect(p.activeValueUsd).toBeCloseTo(255573.719060841 + 166921.73919655 + p.bags[2]!.valueUsd!, 6);
    const rugMint = p.bags[0]!.tokenAddress;
    const p2 = auditWalletBags(WHALE_BAL, new Map([[rugMint, "rug" as const]]));
    const bag = p2.bags.find((b) => b.tokenAddress === rugMint)!;
    expect(bag.status).toBe("dead");
    expect(bag.verdict).toBe("rug");
  });

  test("null balances audit to an empty portfolio", () => {
    expect(EMPTY_PORTFOLIO).toEqual({
      totalValueUsd: null,
      totalHoldings: 0,
      activeValueUsd: 0,
      deadOrThinValueUsd: 0,
      deadOrThinCount: 0,
      bags: [],
    });
    expect(MAJOR_MINTS.size).toBe(7);
  });
});

describe("classifyTrenchArchetype", () => {
  test("real active wallet: 100 near-flat trades → Degen Scalper, grade C", () => {
    const a = classifyTrenchArchetype(REAL_ACTIVE_STATS, auditWalletBags(null, new Map()), ACTIVE_LIFETIME);
    expect(a.id).toBe("degen_scalper");
    expect(a.grade).toBe("C");
    expect(a.callsign).toBe("Degen Scalper");
    expect(a.reason).toContain("100 trades");
    expect(a.reason).toContain("11W/12L");
    expect(a.ruleSummary).toContain("tradeCount ≥ 50");
  });

  test("real VIDA insider wallet: zero-cost sells never earn Legend", () => {
    const stats = computeWalletPeriodStats({
      period: "weekly",
      asOfIso: AS_OF,
      trades: WHALE.trades,
      truncatedTape: false,
      walletPnl: WHALE_PNL,
      tokenMetadataByAddress: new Map(),
      solChart: null,
    });
    const lifetime = {
      totalRealizedPnlUsd: WHALE_PNL.totalRealizedPnlUsd,
      totalUnrealizedPnlUsd: WHALE_PNL.totalUnrealizedPnlUsd,
      totalTokens: WHALE_PNL.totalTokens,
      topTokens: selectTopLifetimeTokens(WHALE_PNL),
    };
    expect(lifetimeWinRatePct(lifetime.topTokens)).toBeNull();
    const a = classifyTrenchArchetype(stats, auditWalletBags(WHALE_BAL, new Map()), lifetime);
    expect(a.id).not.toBe("trench_legend");
    expect(a.id).toBe("paper_hands");
    expect(a.grade).toBe("C");
    expect(a.reason).toContain("no known cost basis");
  });

  test("tourist: < 3 trades and < 10 lifetime tokens", () => {
    const a = classifyTrenchArchetype(withStats({ tradeCount: 2 }), EMPTY_PORTFOLIO, NO_LIFETIME);
    expect(a.id).toBe("trench_tourist");
    expect(a.grade).toBe("C");
  });

  test("S: period legend", () => {
    const a = classifyTrenchArchetype(
      withStats({ matchedPnlUsd: 6_000, matchedReturnPct: 40, winRatePct: 60, winCount: 3, lossCount: 2 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(a).toMatchObject({ id: "trench_legend", grade: "S" });
    expect(a.reason).toContain("+$6000.00");
  });

  test("S: lifetime legend needs bought tokens closing green", () => {
    const tokens = ACTIVE_PNL.tokenStats.slice(2, 5).map((t) => ({ ...t, totalBuyCount: 2, realizedPnlUsd: 10_000 }));
    const a = classifyTrenchArchetype(withStats({}), EMPTY_PORTFOLIO, {
      totalRealizedPnlUsd: 30_000,
      totalUnrealizedPnlUsd: 0,
      totalTokens: 3,
      topTokens: tokens,
    });
    expect(a).toMatchObject({ id: "trench_legend", grade: "S" });
  });

  test("A and S snipers", () => {
    const a = classifyTrenchArchetype(
      withStats({ matchedPnlUsd: 100, matchedReturnPct: 20, winRatePct: 55, winCount: 11, lossCount: 9 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(a).toMatchObject({ id: "sniper", grade: "A" });
    const s = classifyTrenchArchetype(
      withStats({ matchedPnlUsd: 300, matchedReturnPct: 150, winRatePct: 40, winCount: 2, lossCount: 3 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(s).toMatchObject({ id: "sniper", grade: "S" });
  });

  test("B and D scalpers", () => {
    const b = classifyTrenchArchetype(
      withStats({ tradeCount: 60, matchedPnlUsd: 100, matchedReturnPct: 10, winRatePct: 45 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(b).toMatchObject({ id: "degen_scalper", grade: "B" });
    const d = classifyTrenchArchetype(
      withStats({ tradeCount: 60, matchedPnlUsd: -100, matchedReturnPct: -10, winRatePct: 45 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(d).toMatchObject({ id: "degen_scalper", grade: "D" });
  });

  test("D and KIA exit liquidity", () => {
    const d = classifyTrenchArchetype(
      withStats({ matchedPnlUsd: -100, matchedReturnPct: -10, winRatePct: 30, winCount: 3, lossCount: 7 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(d).toMatchObject({ id: "exit_liquidity", grade: "D" });
    const kia = classifyTrenchArchetype(
      withStats({ matchedPnlUsd: -2_000, matchedReturnPct: -20, winRatePct: 20 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(kia).toMatchObject({ id: "exit_liquidity", grade: "KIA" });
    const kiaPct = classifyTrenchArchetype(
      withStats({ matchedPnlUsd: -60, matchedReturnPct: -60, winRatePct: 50 }),
      auditWalletBags(ACTIVE_BAL, new Map()), // 100% dead/thin trench bags
      NO_LIFETIME,
    );
    expect(kiaPct).toMatchObject({ id: "exit_liquidity", grade: "KIA" });
    expect(kiaPct.reason).toContain("100% dead/thin");
  });

  test("diamond hands: live bags and few sells", () => {
    const base = REAL_ACTIVE_STATS.tokenSummaries[0]!;
    const portfolio: WalletPortfolio = auditWalletBags(WHALE_BAL, new Map());
    const a = classifyTrenchArchetype(
      withStats({ tradeCount: 5, tokenSummaries: [{ ...base, buyCount: 4, sellCount: 1 }] }),
      portfolio,
      NO_LIFETIME,
    );
    expect(a).toMatchObject({ id: "diamond_hands", grade: "B" });
  });

  test("paper hands: wins but net loss", () => {
    const a = classifyTrenchArchetype(
      withStats({ matchedPnlUsd: -10, matchedReturnPct: -2, winRatePct: 50, winCount: 2, lossCount: 2 }),
      EMPTY_PORTFOLIO,
      NO_LIFETIME,
    );
    expect(a).toMatchObject({ id: "paper_hands", grade: "C" });
  });
});
