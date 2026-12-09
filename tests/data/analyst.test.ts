import { expect, test } from "bun:test";
import {
  CoinGeckoClient,
  parseBatchTokenPrices,
  parseOnchainCategories,
  parsePoolTrades,
  parseSolMarketChart,
  parseTokenHoldersChart,
  parseTokenTopTraders,
  parseTopHoldersResponse,
  parseWalletBalances,
  parseWalletPnl,
  parseWalletTradesPage,
  RawTopHoldersResponseSchema,
} from "@/lib/coingecko";
import { createSqliteStorage } from "@/lib/storage";
import categories from "../../fixtures/coingecko/cg-onchain-categories.json";
import poolTradesFixture from "../../fixtures/coingecko/cg-pool-trades.json";
import solChart from "../../fixtures/coingecko/cg-sol-market-chart.json";
import holdersChart7d from "../../fixtures/coingecko/cg-token-holders-chart-7d.json";
import holdersChart30d from "../../fixtures/coingecko/cg-token-holders-chart.json";
import topTraders from "../../fixtures/coingecko/cg-token-top-traders.json";
import topHolders from "../../fixtures/coingecko/cg-top-holders-pnl.json";
import activeBalances from "../../fixtures/coingecko/cg-wallet-active-balances.json";
import activePnl from "../../fixtures/coingecko/cg-wallet-active-pnl.json";
import activeTrades from "../../fixtures/coingecko/cg-wallet-active-trades.json";
import balances from "../../fixtures/coingecko/cg-wallet-balances.json";
import pnl from "../../fixtures/coingecko/cg-wallet-pnl.json";
import trades from "../../fixtures/coingecko/cg-wallet-trades.json";
import batchPrices from "../../fixtures/coingecko/gt-simple-token-price.json";

test("wallet P&L keeps CoinGecko totals, reported counts and nullable P&L", () => {
  for (const fixture of [activePnl, pnl]) {
    const raw = fixture.data.attributes;
    const parsed = parseWalletPnl(fixture);
    const first = raw.token_stats[0];
    expect(parsed).toMatchObject({
      walletAddress: raw.wallet_address,
      totalTokens: raw.total_tokens,
      totalRealizedPnlUsd: Number(raw.total_realized_pnl_usd),
      totalUnrealizedPnlUsd: Number(raw.total_unrealized_pnl_usd),
    });
    expect(parsed.tokenStats).toHaveLength(raw.token_stats.length);
    expect(parsed.tokenStats[0]).toMatchObject({
      tokenAddress: first.address,
      realizedPnlUsd: Number(first.realized_pnl_usd),
      unrealizedPnlUsd: first.unrealized_pnl_usd,
      totalBuyCount: first.total_buy_count,
      totalSellCount: first.total_sell_count,
    });
  }
});

test("wallet balances keep native SOL and derive a missing balance from recorded raw units", () => {
  for (const fixture of [activeBalances, balances]) {
    const raw = fixture.data.attributes;
    const parsed = parseWalletBalances(fixture);
    expect(parsed.walletAddress).toBe(raw.wallet_address);
    expect(parsed.totalValueUsd).toBe(Number(raw.total_value_usd));
    expect(parsed.totalHoldings).toBe(raw.total_holdings);
    expect(parsed.balances).toHaveLength(raw.balances.length);
  }
  const changed = structuredClone(activeBalances);
  const native = changed.data.attributes.balances[0];
  Object.assign(native, { balance: null });
  expect(parseWalletBalances(changed).balances[0]).toMatchObject({
    tokenAddress: native.address,
    tokenType: "native",
    balance: Number(native.balance_raw) / 10 ** native.decimals,
    priceUsd: Number(native.price_usd),
  });
});

test("wallet trades preserve the complete page and opaque next cursor", () => {
  for (const fixture of [activeTrades, trades]) {
    const parsed = parseWalletTradesPage(fixture);
    const { id, attributes } = fixture.data[0];
    expect(parsed.nextCursor).toBe(fixture.meta.next_cursor);
    expect(parsed.trades).toHaveLength(fixture.data.length);
    expect(parsed.trades[0]).toMatchObject({
      id,
      poolAddress: attributes.pool_address,
      txHash: attributes.tx_hash,
      blockTimestamp: attributes.block_timestamp,
      kind: attributes.kind,
      fromTokenAmount: Number(attributes.from_token_amount),
      toTokenAmount: Number(attributes.to_token_amount),
      priceToUsd: Number(attributes.price_to_in_usd),
      volumeUsd: Number(attributes.volume_in_usd),
      isAnomalous: attributes.is_anomalous,
    });
  }
});

test("token top traders preserve zero buys and unknown unrealized P&L", () => {
  const raw = topTraders.data.attributes.traders;
  const parsed = parseTokenTopTraders(topTraders);
  expect(parsed).toHaveLength(raw.length);
  expect(parsed[0]).toMatchObject({
    address: raw[0].address,
    realizedPnlUsd: Number(raw[0].realized_pnl_usd),
    unrealizedPnlUsd: null,
    tokenBalance: null,
    totalBuyCount: 0,
    totalSellCount: raw[0].total_sell_count,
    totalSellTokenAmount: Number(raw[0].total_sell_token_amount),
    explorerUrl: raw[0].explorer_url,
  });
});

test("top holders parse P&L and leave the LP's P&L unknown", () => {
  const raw = topHolders.data.attributes.holders;
  const parsed = parseTopHoldersResponse(RawTopHoldersResponseSchema.parse(topHolders));
  expect(parsed).toHaveLength(raw.length);
  expect(parsed[0]).toMatchObject({ label: "LP", realizedPnlUsd: null, totalBuyCount: null });
  expect(parsed[2]).toMatchObject({
    address: raw[2].address,
    realizedPnlUsd: Number(raw[2].realized_pnl_usd),
    unrealizedPnlUsd: Number(raw[2].unrealized_pnl_usd),
    averageBuyPriceUsd: Number(raw[2].average_buy_price_usd),
    totalBuyCount: raw[2].total_buy_count,
    totalSellCount: raw[2].total_sell_count,
  });
});

test("30-day and 7-day holder charts preserve the observed times and values", () => {
  for (const fixture of [holdersChart30d, holdersChart7d]) {
    const raw = fixture.data.attributes.token_holders_list;
    const points = parseTokenHoldersChart(fixture);
    const [timestampIso, holdersCount] = raw[0];
    expect(points).toHaveLength(raw.length);
    expect(points[0]).toEqual({
      timestampIso: String(timestampIso),
      timestampSec: Math.floor(Date.parse(String(timestampIso)) / 1_000),
      holdersCount: Number(holdersCount),
    });
    expect(points.at(-1)?.holdersCount).toBe(raw.at(-1)?.[1] as number);
  }
});

test("the SOL chart derives 24h, 7d and 30d returns from observed prices", () => {
  const parsed = parseSolMarketChart(solChart);
  const latest = solChart.prices.at(-1)!;
  const expectedReturn = (index: number) => (latest[1] / solChart.prices[index][1] - 1) * 100;
  expect(parsed?.points).toHaveLength(solChart.prices.length);
  expect(parsed?.points.at(-1)).toEqual({ timestampMs: latest[0], priceUsd: latest[1] });
  expect(parsed?.returnPct24h).toBeCloseTo(expectedReturn(29));
  expect(parsed?.returnPct7d).toBeCloseTo(expectedReturn(23));
  expect(parsed?.returnPct30d).toBeCloseTo(expectedReturn(0));
  expect(parseSolMarketChart({ ...solChart, prices: [latest] })?.returnPct7d).toBeNull();
});

test("categories keep CoinGecko volume, 24h change and FDV", () => {
  const parsed = parseOnchainCategories(categories);
  const raw = categories.data[0];
  expect(parsed).toHaveLength(categories.data.length);
  expect(parsed[0]).toEqual({
    id: raw.id,
    name: raw.attributes.name,
    description: raw.attributes.description,
    volume24hUsd: Number(raw.attributes.h24_volume_usd),
    volumeChange24hPct: Number(raw.attributes.volume_change_percentage.h24),
    fdvUsd: Number(raw.attributes.fdv_usd),
  });
});

test("batch prices join all metric maps by token and preserve unknown market caps", () => {
  const parsed = parseBatchTokenPrices(batchPrices);
  const attrs = batchPrices.data.attributes;
  for (const address of Object.keys(attrs.token_prices) as Array<keyof typeof attrs.token_prices>) {
    expect(parsed.get(address)).toEqual({
      tokenAddress: address,
      priceUsd: Number(attrs.token_prices[address]),
      marketCapUsd: attrs.market_cap_usd[address] === null ? null : Number(attrs.market_cap_usd[address]),
      volume24hUsd: Number(attrs.h24_volume_usd[address]),
      priceChange24hPct: Number(attrs.h24_price_change_percentage[address]),
      totalReserveUsd: Number(attrs.total_reserve_in_usd[address]),
    });
  }
});

test("wallet lookups skip both reads and writes of database API cache", async () => {
  const address = activePnl.data.id;
  const storage = createSqliteStorage(":memory:");
  const urls: URL[] = [];
  const caches: (RequestCache | undefined)[] = [];
  const client = new CoinGeckoClient({
    apiKey: crypto.randomUUID(),
    tier: "analyst",
    cacheStorage: storage,
    minIntervalMs: 0,
    fetchImpl: async (input, init) => {
      const url = new URL(String(input));
      urls.push(url);
      caches.push(init?.cache);
      const response = url.pathname.endsWith("/pnl") ? activePnl
        : url.pathname.endsWith("/balances") ? activeBalances : activeTrades;
      return Response.json(response);
    },
  });

  const pnlPath = `/wallets/${address}/pnl?networks=solana&sort=realized_pnl_usd_desc`;
  try {
    await storage.setCacheEntry(
      `analyst:onchain:${pnlPath}`, JSON.stringify(pnl),
      new Date().toISOString(), new Date(Date.now() + 60_000).toISOString(),
    );
    expect((await client.fetchWalletPnl(address, "realized_pnl_usd_desc"))?.walletAddress).toBe(address);
    await client.fetchWalletBalances(address);
    await client.fetchWalletTradesPage(address, { from: 1_796_233_192 });
    await client.fetchWalletTradesPage(address, {
      from: 1_796_233_192,
      to: 1_796_837_992,
      cursor: activeTrades.meta.next_cursor!,
    });
    expect(urls.map((url) => url.pathname)).toEqual([
      `/api/v3/onchain/wallets/${address}/pnl`,
      `/api/v3/onchain/wallets/${address}/balances`,
      `/api/v3/onchain/networks/solana/wallets/${address}/trades`,
      `/api/v3/onchain/networks/solana/wallets/${address}/trades`,
    ]);
    expect(urls[0].searchParams.get("sort")).toBe("realized_pnl_usd_desc");
    expect(urls[1].searchParams.get("networks")).toBe("solana");
    expect(urls[2].search).toBe("");
    expect(urls[3].searchParams.get("from")).toBe("1796233192");
    expect(urls[3].searchParams.get("to")).toBe("1796837992");
    expect(urls[3].searchParams.get("cursor")).toBe(activeTrades.meta.next_cursor);
    expect(caches).toEqual(["no-store", "no-store", "no-store", "no-store"]);
    expect(await storage.getCacheEntry(`analyst:onchain:/wallets/${address}/balances?networks=solana`)).toBeNull();
    expect(await storage.getCacheEntry(`analyst:onchain:/networks/solana/wallets/${address}/trades`)).toBeNull();
  } finally {
    await storage.close();
  }
});

test("keyless SOL and token batches use their public hosts while Analyst routes make no request", async () => {
  const addresses = [
    ...Object.keys(batchPrices.data.attributes.token_prices),
    ...activePnl.data.attributes.token_stats.map((token) => token.address),
  ].slice(0, 31);
  const urls: URL[] = [];
  const client = new CoinGeckoClient({
    apiKey: "",
    tier: "public",
    minIntervalMs: 0,
    fetchImpl: async (input) => {
      const url = new URL(String(input));
      urls.push(url);
      return Response.json(url.pathname.endsWith("/market_chart") ? solChart : batchPrices);
    },
  });

  expect(await client.fetchWalletPnl(activePnl.data.id)).toBeNull();
  expect(await client.fetchWalletBalances(activePnl.data.id)).toBeNull();
  expect(await client.fetchWalletTradesPage(activePnl.data.id)).toEqual({ trades: [], nextCursor: null });
  expect(await client.fetchTokenTopTraders(addresses[0])).toEqual([]);
  expect(await client.fetchTokenHoldersChart(addresses[0])).toEqual([]);
  expect(await client.fetchOnchainCategories()).toEqual([]);
  expect(urls).toHaveLength(0);

  expect(await client.fetchSolMarketChart()).not.toBeNull();
  expect(urls[0].href).toBe("https://api.coingecko.com/api/v3/coins/solana/market_chart?vs_currency=usd&days=30&interval=daily");
  const parsed = await client.fetchTokenPricesBatch(addresses);
  expect(parsed.size).toBe(Object.keys(batchPrices.data.attributes.token_prices).length);
  expect(urls.slice(1).map((url) => url.pathname.split("/").at(-1)?.split(",").length)).toEqual([30, 1]);
  for (const url of urls.slice(1)) {
    expect(url.host).toBe("api.geckoterminal.com");
    expect(url.pathname).toContain("/simple/networks/solana/token_price/");
    expect([...url.searchParams.keys()]).toEqual([
      "include_market_cap",
      "include_24hr_vol",
      "include_24hr_price_change",
      "include_total_reserve_in_usd",
    ]);
  }
});

test("Analyst uses the CoinGecko onchain paths and holder, trader, and category params", async () => {
  const tokenAddress = holdersChart30d.meta.token.address;
  const urls: URL[] = [];
  const client = new CoinGeckoClient({
    apiKey: crypto.randomUUID(),
    tier: "analyst",
    minIntervalMs: 0,
    fetchImpl: async (input) => {
      const url = new URL(String(input));
      urls.push(url);
      const response = url.pathname.endsWith("/top_holders") ? topHolders
        : url.pathname.endsWith("/top_traders") ? topTraders
        : url.pathname.endsWith("/holders_chart") ? holdersChart30d
        : url.pathname.endsWith("/categories") ? categories : batchPrices;
      return Response.json(response);
    },
  });
  expect(await client.fetchTopHolders(tokenAddress)).toHaveLength(topHolders.data.attributes.holders.length);
  expect(await client.fetchTokenTopTraders(tokenAddress, 20)).toHaveLength(topTraders.data.attributes.traders.length);
  expect(await client.fetchTokenHoldersChart(tokenAddress, "30")).toHaveLength(holdersChart30d.data.attributes.token_holders_list.length);
  expect(await client.fetchOnchainCategories(2)).toHaveLength(categories.data.length);
  expect((await client.fetchTokenPricesBatch(Object.keys(batchPrices.data.attributes.token_prices))).size).toBe(2);
  expect(urls.every((url) => url.origin === "https://pro-api.coingecko.com" && url.pathname.startsWith("/api/v3/onchain/"))).toBe(true);
  expect(urls.map((url) => url.pathname.split("/").at(-2)).slice(0, 3)).toEqual(Array(3).fill(tokenAddress));
  expect(urls[0].searchParams.get("include_pnl_details")).toBe("true");
  expect(urls[1].searchParams.get("traders")).toBe("20");
  expect(urls[2].searchParams.get("days")).toBe("30");
  expect(urls[3].search).toBe("?page=2&sort=h24_volume_usd_desc");
});

test("a gated Analyst endpoint falls back to empty data", async () => {
  const client = new CoinGeckoClient({
    apiKey: crypto.randomUUID(),
    tier: "analyst",
    minIntervalMs: 0,
    fetchImpl: async () => new Response(null, { status: 403 }),
  });
  expect(await client.fetchWalletPnl(activePnl.data.id)).toBeNull();
  expect(await client.fetchWalletBalances(activePnl.data.id)).toBeNull();
  expect(await client.fetchWalletTradesPage(activePnl.data.id)).toEqual({ trades: [], nextCursor: null });
  expect(await client.fetchOnchainCategories()).toEqual([]);
});

test("parsePoolTrades parses real CoinGecko pool trades fixture with wallet, side, price and volume", () => {
  const parsed = parsePoolTrades(poolTradesFixture);
  expect(parsed).toHaveLength(poolTradesFixture.data.length);
  const first = parsed[0];
  const raw = poolTradesFixture.data[0].attributes;
  expect(first.walletAddress).toBe(raw.tx_from_address);
  expect(first.txHash).toBe(raw.tx_hash);
  expect(String(first.kind)).toBe(raw.kind);
  expect(first.volumeUsd).toBeCloseTo(Number(raw.volume_in_usd), 8);
  expect(first.timestampSec).toBe(Math.floor(Date.parse(raw.block_timestamp) / 1_000));
  expect(first.priceUsd).toBeGreaterThan(0);
});
