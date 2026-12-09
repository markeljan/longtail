import { describe, expect, test } from "bun:test";

import type { TokenTopTraderEntry, X4o2TraderIdentity } from "../../src/lib/contracts";
import {
  INSIDER_RULES,
  TRADER_BOT_RULES,
  buildTraderBoardSnapshot,
  detectSuspectedBot,
} from "../../src/lib/wrapped";
import { loadTopHolders, loadTopTraders } from "./fixtures";

const AS_OF = "2026-12-09T17:40:00Z";
const VIDA = loadTopTraders();
const VIDA_HOLDERS = loadTopHolders();
const VIDA_MINT = "13qp25B4TbLcFeYY1Rs27mug1fYKDmfCqkzfj9uwpump";

function trader(over: Partial<TokenTopTraderEntry> & { address: string }): TokenTopTraderEntry {
  return {
    realizedPnlUsd: 0,
    unrealizedPnlUsd: null,
    tokenBalance: null,
    averageBuyPriceUsd: null,
    averageSellPriceUsd: null,
    totalBuyCount: 1,
    totalSellCount: 1,
    totalBuyTokenAmount: null,
    totalSellTokenAmount: null,
    totalBuyUsd: 100,
    totalSellUsd: 100,
    explorerUrl: null,
    ...over,
  };
}

describe("rules", () => {
  test("transparent constants", () => {
    expect(TRADER_BOT_RULES).toEqual({
      maxTradesPerToken: 250,
      minNetPnlPctOfVolumeForLargeVol: 0.5,
      largeVolThresholdUsd: 100_000,
    });
    expect(INSIDER_RULES.maxBuyCount).toBe(0);
    expect(INSIDER_RULES.minSellUsd).toBe(500);
  });

  test("detectSuspectedBot", () => {
    expect(detectSuspectedBot({ buyCount: 200, sellCount: 100, totalVolumeUsd: 1_000, realizedPnlUsd: 10, tokensTraded: 1 })).toEqual({
      isBot: true,
      reason: "300 trades per token (> 250)",
    });
    const wash = detectSuspectedBot({ buyCount: 10, sellCount: 10, totalVolumeUsd: 200_000, realizedPnlUsd: 500, tokensTraded: 1 });
    expect(wash.isBot).toBe(true);
    expect(wash.reason).toContain("0.25%");
    expect(detectSuspectedBot({ buyCount: 10, sellCount: 10, totalVolumeUsd: 200_000, realizedPnlUsd: 5_000, tokensTraded: 1 })).toEqual({
      isBot: false,
      reason: null,
    });
    expect(detectSuspectedBot({ buyCount: 300, sellCount: 300, totalVolumeUsd: 1_000, realizedPnlUsd: 1, tokensTraded: 3 }).isBot).toBe(false);
  });
});

describe("buildTraderBoardSnapshot on real $VIDA /top_traders + /top_holders", () => {
  const board = buildTraderBoardSnapshot({
    period: "weekly",
    asOfIso: AS_OF,
    tokenEntries: [{ tokenAddress: VIDA.tokenAddress, symbol: "VIDA", traders: VIDA.traders, topHolders: VIDA_HOLDERS.holders }],
  });

  test("scope & provenance", () => {
    expect(VIDA.tokenAddress).toBe(VIDA_MINT);
    expect(board.seedTokenCount).toBe(1);
    expect(board.scopeDescription).toContain("CoinGecko Analyst /top_traders + /top_holders");
    expect(board.scopeDescription).toContain("1 seed token ($VIDA)");
    expect(board.windowLabel).toBe("Last 7 days: Dec 2, 2026 17:40 – Dec 9, 2026 17:40 UTC");
    const unique = new Set([...VIDA.traders.map((t) => t.address), ...VIDA_HOLDERS.holders.filter((h) => h.realizedPnlUsd !== null || h.unrealizedPnlUsd !== null).map((h) => h.address)]);
    expect(board.candidateWalletCount).toBe(unique.size);
    expect(board.filteredBotCount).toBe(0);
  });

  test("all 20 zero-buy sellers are flagged as insiders and ranked after human wallets", () => {
    expect(VIDA.traders.every((t) => t.totalBuyCount === 0 && t.totalSellCount > 0)).toBe(true);
    expect(board.insiderCount).toBe(20);
    const firstInsider = board.winners.findIndex((w) => w.isZeroBuyInsider);
    expect(firstInsider).toBeGreaterThan(-1);
    expect(board.winners.slice(firstInsider).every((w) => w.isZeroBuyInsider)).toBe(true);
    const top = board.winners[firstInsider]!;
    expect(top.walletAddress).toBe("96dxpV4bZe7NsyJZ2PDEpr3vEap44TTXF4jqH7F4Pawe");
    expect(top.realizedPnlUsd).toBeCloseTo(455540.80794294647, 6);
    expect(top.buyCount).toBe(0);
    expect(top.bestTokenSymbol).toBe("VIDA");
    expect(board.winners.map((w) => w.rank)).toEqual(board.winners.map((_, i) => i + 1));
    for (const w of board.winners) expect(w.realizedPnlUsd).toBeGreaterThan(0);
  });

  test("losers are only wallets CoinGecko reports with negative PnL, worst first", () => {
    expect(board.losers.map((l) => l.walletAddress)).toEqual([
      "4bDEXjQKvRMX1DaHTXchV7hvoRa2MurtQvHa7sCmZwvM",
      "C3oP3z6SEg1b2Be2eWC32ZSFrsth86hEZiPBpKcAbkaK",
      "9BvVwt6Kmo12rjPsXwgAbtPZcUZfwSEKMdAuCoqVNwVg",
    ]);
    expect(board.losers.map((l) => Math.round(l.unrealizedPnlUsd!))).toEqual([-443, -132, -65]);
    for (const l of board.losers) {
      const h = VIDA_HOLDERS.holders.find((x) => x.address === l.walletAddress)!;
      expect(h.unrealizedPnlUsd).toBe(l.unrealizedPnlUsd);
      expect(l.realizedPnlUsd < 0 || l.unrealizedPnlUsd! < -50).toBe(true);
      expect(l.worstTokenSymbol).toBe("VIDA");
    }
  });

  test("x4o2 identity is attached when supplied", () => {
    const identity: X4o2TraderIdentity = {
      walletAddress: VIDA.traders[0]!.address,
      handle: "fixture-handle",
      avatarUrl: null,
      source: "fomo",
      rank: 1,
      thesis: null,
      followersCount: null,
      profileUrl: null,
    };
    const b = buildTraderBoardSnapshot({
      period: "weekly",
      asOfIso: AS_OF,
      tokenEntries: [{ tokenAddress: VIDA.tokenAddress, symbol: "VIDA", traders: VIDA.traders }],
      x4o2ByWallet: new Map([[identity.walletAddress, identity]]),
    });
    const row = b.winners.find((w) => w.walletAddress === identity.walletAddress)!;
    expect(row.source).toBe("coingecko+x4o2");
    expect(row.x4o2Identity).toEqual(identity);
    expect(b.scopeDescription).toContain("/top_traders");
    expect(b.scopeDescription).not.toContain("/top_holders");
    expect(b.losers).toEqual([]); // no negative PnL in /top_traders → no losers invented
  });
});

describe("bot filtering & fabrication guards", () => {
  test("bots are excluded and counted; humans ranked by realized PnL", () => {
    const b = buildTraderBoardSnapshot({
      period: "daily",
      asOfIso: AS_OF,
      tokenEntries: [
        {
          tokenAddress: "T1",
          symbol: "ONE",
          traders: [
            trader({ address: "mev", totalBuyCount: 400, totalSellCount: 400, realizedPnlUsd: 9_999 }),
            trader({ address: "wash", totalBuyUsd: 100_000, totalSellUsd: 100_100, realizedPnlUsd: 100 }),
            trader({ address: "human-a", realizedPnlUsd: 50 }),
            trader({ address: "human-b", realizedPnlUsd: 500 }),
            trader({ address: "loser", realizedPnlUsd: -80 }),
          ],
        },
        { tokenAddress: "T2", symbol: "TWO", traders: [trader({ address: "human-a", realizedPnlUsd: 1_000 })] },
      ],
    });
    expect(b.filteredBotCount).toBe(2);
    expect(b.candidateWalletCount).toBe(5);
    expect(b.winners.map((w) => w.walletAddress)).toEqual(["human-a", "human-b"]);
    expect(b.winners[0]!.realizedPnlUsd).toBe(1_050);
    expect(b.winners[0]!.tokensTraded).toBe(2);
    expect(b.winners[0]!.bestTokenSymbol).toBe("TWO");
    expect(b.losers.map((l) => l.walletAddress)).toEqual(["loser"]);
    expect(b.losers[0]!.worstTokenSymbol).toBe("ONE");
  });

  test("empty input yields an empty board", () => {
    const b = buildTraderBoardSnapshot({ period: "monthly", asOfIso: AS_OF, tokenEntries: [] });
    expect(b.winners).toEqual([]);
    expect(b.losers).toEqual([]);
    expect(b.seedTokenCount).toBe(0);
    expect(b.candidateWalletCount).toBe(0);
    expect(b.insiderCount).toBe(0);
    expect(b.scopeDescription).toContain("No seed tokens");
  });
});
