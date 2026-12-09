/**
 * Minimal adapters from verbatim CoinGecko Analyst fixtures
 * (`fixtures/coingecko/cg-*.json`) to the locked contract shapes.
 * Mapping only: no values are invented, nulls stay null.
 */
import fs from "node:fs";
import path from "node:path";
import type {
  SolMarketChart,
  TokenTopTraderEntry,
  TopHolderEntry,
  WalletBalancesRecord,
  WalletPnlRecord,
  WalletTradeRecord,
} from "../../src/lib/contracts";

const DIR = path.resolve(process.cwd(), "fixtures/coingecko");

/* eslint-disable @typescript-eslint/no-explicit-any */
function readJson(file: string): any {
  return JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));
}

function n(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
}

export function loadWalletPnl(file: string): WalletPnlRecord {
  const a = readJson(file).data.attributes;
  return {
    walletAddress: a.wallet_address,
    totalRealizedPnlUsd: n(a.total_realized_pnl_usd),
    totalUnrealizedPnlUsd: n(a.total_unrealized_pnl_usd),
    totalTokens: a.total_tokens,
    fetchedAt: "fixture",
    tokenStats: a.token_stats.map((t: any) => ({
      network: t.network,
      tokenAddress: t.address,
      name: t.name,
      symbol: t.symbol,
      decimals: t.decimals ?? null,
      realizedPnlUsd: n(t.realized_pnl_usd),
      unrealizedPnlUsd: n(t.unrealized_pnl_usd),
      averageBuyPriceUsd: n(t.average_buy_price_usd),
      averageSellPriceUsd: n(t.average_sell_price_usd),
      totalBuyCount: t.total_buy_count,
      totalSellCount: t.total_sell_count,
      totalBuyTokenAmount: n(t.total_buy_token_amount),
      totalSellTokenAmount: n(t.total_sell_token_amount),
      totalBuyUsd: n(t.total_buy_usd),
      totalSellUsd: n(t.total_sell_usd),
    })),
  };
}

export function loadWalletBalances(file: string): WalletBalancesRecord {
  const a = readJson(file).data.attributes;
  return {
    walletAddress: a.wallet_address,
    totalValueUsd: n(a.total_value_usd),
    totalHoldings: a.total_holdings,
    fetchedAt: a.networks?.[0]?.last_updated_at ?? "fixture",
    balances: a.balances.map((b: any) => ({
      network: b.network,
      tokenAddress: b.address,
      tokenType: b.token_type,
      name: b.name,
      symbol: b.symbol,
      decimals: b.decimals ?? null,
      balance: n(b.balance) ?? 0,
      priceUsd: n(b.price_usd),
      valueUsd: n(b.value_usd),
      priceChange24hPct: n(b.h24_price_change_percentage),
      totalReserveUsd: n(b.total_reserve_in_usd),
    })),
  };
}

export function loadWalletTrades(file: string): { trades: WalletTradeRecord[]; nextCursor: string | null } {
  const raw = readJson(file);
  return {
    nextCursor: raw.meta?.next_cursor ?? null,
    trades: raw.data.map((d: any) => {
      const a = d.attributes;
      return {
        id: d.id,
        poolAddress: a.pool_address,
        poolDex: a.pool_dex,
        blockNumber: a.block_number ?? null,
        blockTimestamp: a.block_timestamp,
        txHash: a.tx_hash,
        txFromAddress: a.tx_from_address,
        kind: a.kind,
        fromTokenAddress: a.from_token_address,
        toTokenAddress: a.to_token_address,
        fromTokenAmount: n(a.from_token_amount) ?? 0,
        toTokenAmount: n(a.to_token_amount) ?? 0,
        priceFromUsd: n(a.price_from_in_usd),
        priceToUsd: n(a.price_to_in_usd),
        volumeUsd: n(a.volume_in_usd) ?? 0,
        isAnomalous: a.is_anomalous === true,
      } satisfies WalletTradeRecord;
    }),
  };
}

export function loadTopTraders(file = "cg-token-top-traders.json"): {
  tokenAddress: string;
  traders: TokenTopTraderEntry[];
} {
  const d = readJson(file).data;
  return {
    tokenAddress: String(d.id).replace(/^solana_/, ""),
    traders: d.attributes.traders.map((t: any) => ({
      address: t.address,
      realizedPnlUsd: n(t.realized_pnl_usd),
      unrealizedPnlUsd: n(t.unrealized_pnl_usd),
      tokenBalance: n(t.token_balance),
      averageBuyPriceUsd: n(t.average_buy_price_usd),
      averageSellPriceUsd: n(t.average_sell_price_usd),
      totalBuyCount: t.total_buy_count,
      totalSellCount: t.total_sell_count,
      totalBuyTokenAmount: n(t.total_buy_token_amount),
      totalSellTokenAmount: n(t.total_sell_token_amount),
      totalBuyUsd: n(t.total_buy_usd),
      totalSellUsd: n(t.total_sell_usd),
      explorerUrl: t.explorer_url ?? null,
    })),
  };
}

export function loadTopHolders(file = "cg-top-holders-pnl.json"): {
  tokenAddress: string;
  holders: TopHolderEntry[];
} {
  const d = readJson(file).data;
  return {
    tokenAddress: String(d.id).replace(/^solana_/, ""),
    holders: d.attributes.holders.map((h: any) => ({
      rank: h.rank,
      address: h.address,
      label: h.label ?? null,
      percentage: n(h.percentage),
      valueUsd: n(h.value),
      explorerUrl: h.explorer_url ?? null,
      realizedPnlUsd: n(h.realized_pnl_usd),
      unrealizedPnlUsd: n(h.unrealized_pnl_usd),
      averageBuyPriceUsd: n(h.average_buy_price_usd),
      totalBuyCount: n(h.total_buy_count),
      totalSellCount: n(h.total_sell_count),
    })),
  };
}

/** Raw `/coins/solana/market_chart`; precomputed returns left null so the engine derives them. */
export function loadSolChart(file = "cg-sol-market-chart.json"): SolMarketChart {
  const raw = readJson(file);
  return {
    days: 30,
    points: raw.prices.map(([t, p]: [number, number]) => ({ timestampMs: t, priceUsd: p })),
    returnPct24h: null,
    returnPct7d: null,
    returnPct30d: null,
    fetchedAt: "fixture",
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
