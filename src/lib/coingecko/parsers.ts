import { z } from "zod";
import {
  getLaunchpadByDexId,
  type BatchTokenPriceEntry,
  type DataSourceTag,
  type HolderChartPoint,
  type OhlcvCandle,
  type OnchainCategoryEntry,
  type PoolTradeEntry,
  type SolMarketChart,
  type TokenPoolRecord,
  type TokenSecurityAndHolders,
  type TokenTopTraderEntry,
  type TopHolderEntry,
  type WalletBalancesRecord,
  type WalletPnlRecord,
  type WalletTradesPage,
} from "../contracts";

/**
 * Pure parsers & Zod schemas for CoinGecko v3 + GeckoTerminal v2 payloads.
 * Handles nullable numeric strings, missing `included` arrays, and Analyst-gated schemas.
 */

const NumericInputSchema = z.union([z.number(), z.string(), z.null()]).optional();

const TxWindowSchema = z
  .object({
    buys: z.number().int().nonnegative().nullable().optional(),
    sells: z.number().int().nonnegative().nullable().optional(),
    buyers: z.number().int().nonnegative().nullable().optional(),
    sellers: z.number().int().nonnegative().nullable().optional(),
    unique_traders: z.number().int().nonnegative().nullable().optional(),
  })
  .passthrough();

const RelationshipRefSchema = z
  .object({
    data: z
      .object({
        id: z.string(),
        type: z.string().optional(),
      })
      .nullable()
      .optional(),
  })
  .passthrough();

export const RawPoolItemSchema = z
  .object({
    id: z.string(),
    type: z.string().optional(),
    attributes: z
      .object({
        address: z.string(),
        name: z.string(),
        pool_name: z.string().nullable().optional(),
        pool_created_at: z.string(),
        base_token_price_usd: NumericInputSchema,
        base_token_price_native_currency: NumericInputSchema,
        quote_token_price_usd: NumericInputSchema,
        fdv_usd: NumericInputSchema,
        market_cap_usd: NumericInputSchema,
        reserve_in_usd: NumericInputSchema,
        locked_liquidity_percentage: NumericInputSchema,
        price_change_percentage: z
          .object({
            m5: NumericInputSchema,
            m15: NumericInputSchema,
            m30: NumericInputSchema,
            h1: NumericInputSchema,
            h6: NumericInputSchema,
            h24: NumericInputSchema,
          })
          .passthrough()
          .nullable()
          .optional(),
        volume_usd: z
          .object({
            m5: NumericInputSchema,
            m15: NumericInputSchema,
            m30: NumericInputSchema,
            h1: NumericInputSchema,
            h6: NumericInputSchema,
            h24: NumericInputSchema,
          })
          .passthrough()
          .nullable()
          .optional(),
        transactions: z
          .object({
            m5: TxWindowSchema.nullable().optional(),
            m15: TxWindowSchema.nullable().optional(),
            m30: TxWindowSchema.nullable().optional(),
            h1: TxWindowSchema.nullable().optional(),
            h6: TxWindowSchema.nullable().optional(),
            h24: TxWindowSchema.nullable().optional(),
          })
          .passthrough()
          .nullable()
          .optional(),
      })
      .passthrough(),
    relationships: z
      .object({
        base_token: RelationshipRefSchema.optional(),
        quote_token: RelationshipRefSchema.optional(),
        dex: RelationshipRefSchema.optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const RawIncludedItemSchema = z
  .object({
    id: z.string(),
    type: z.string(),
    attributes: z
      .object({
        address: z.string().optional(),
        name: z.string().nullable().optional(),
        symbol: z.string().nullable().optional(),
        decimals: z.number().nullable().optional(),
        image_url: z.string().nullable().optional(),
        coingecko_coin_id: z.string().nullable().optional(),
      })
      .passthrough(),
  })
  .passthrough();

export const RawPoolListResponseSchema = z
  .object({
    data: z.array(RawPoolItemSchema),
    included: z.array(RawIncludedItemSchema).optional(),
    links: z
      .object({
        first: z.string().nullable().optional(),
        prev: z.string().nullable().optional(),
        next: z.string().nullable().optional(),
        last: z.string().nullable().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const RawSinglePoolResponseSchema = z
  .object({
    data: RawPoolItemSchema,
    included: z.array(RawIncludedItemSchema).optional(),
  })
  .passthrough();

export const RawOhlcvResponseSchema = z
  .object({
    data: z
      .object({
        id: z.string().optional(),
        type: z.string().optional(),
        attributes: z
          .object({
            ohlcv_list: z.array(z.array(z.number())).default([]),
          })
          .passthrough(),
      })
      .passthrough(),
    meta: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export const RawTokenInfoResponseSchema = z
  .object({
    data: z
      .object({
        id: z.string(),
        type: z.string().optional(),
        attributes: z
          .object({
            address: z.string().optional(),
            name: z.string().nullable().optional(),
            symbol: z.string().nullable().optional(),
            coingecko_coin_id: z.string().nullable().optional(),
            websites: z.array(z.string()).nullable().optional(),
            discord_url: z.string().nullable().optional(),
            telegram_handle: z.string().nullable().optional(),
            twitter_handle: z.string().nullable().optional(),
            description: z.string().nullable().optional(),
            gt_score: NumericInputSchema,
            gt_verified: z.boolean().nullable().optional(),
            holders: z
              .object({
                count: z.number().int().nonnegative().nullable().optional(),
                distribution_percentage: z
                  .object({
                    top_10: NumericInputSchema,
                    "11_20": NumericInputSchema,
                    "21_40": NumericInputSchema,
                    rest: NumericInputSchema,
                  })
                  .passthrough()
                  .nullable()
                  .optional(),
                last_updated: z.string().nullable().optional(),
              })
              .passthrough()
              .nullable()
              .optional(),
            mint_authority: z.enum(["yes", "no"]).nullable().optional(),
            freeze_authority: z.enum(["yes", "no"]).nullable().optional(),
            is_honeypot: z.string().nullable().optional(),
            is_nsfw: z.boolean().nullable().optional(),
            developer_address: z.string().nullable().optional(),
            developer_holding_percentage: NumericInputSchema,
            launchpad_details: z
              .object({
                graduation_percentage: NumericInputSchema,
                completed: z.boolean().nullable().optional(),
                completed_at: z.string().nullable().optional(),
                migrated_destination_pool_address: z.string().nullable().optional(),
              })
              .passthrough()
              .nullable()
              .optional(),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough();

const RawTopHolderAttrsSchema = z
  .object({
    rank: z.number().int().positive().optional(),
    address: z.string().optional(),
    wallet_address: z.string().optional(),
    label: z.string().nullable().optional(),
    percentage: NumericInputSchema,
    value: z
      .union([
        NumericInputSchema,
        z.object({ usd: NumericInputSchema }).passthrough(),
      ])
      .optional(),
    value_usd: NumericInputSchema,
    realized_pnl_usd: NumericInputSchema,
    unrealized_pnl_usd: NumericInputSchema,
    average_buy_price_usd: NumericInputSchema,
    total_buy_count: NumericInputSchema,
    total_sell_count: NumericInputSchema,
    explorer_url: z.string().nullable().optional(),
  })
  .passthrough();

export const RawTopHoldersResponseSchema = z
  .object({
    data: z.union([
      z.array(
        z.union([
          z
            .object({
              id: z.string().optional(),
              type: z.string().optional(),
              attributes: RawTopHolderAttrsSchema,
            })
            .passthrough(),
          RawTopHolderAttrsSchema,
        ]),
      ),
      z
        .object({
          id: z.string().optional(),
          type: z.string().optional(),
          attributes: z
            .object({
              holders: z.array(RawTopHolderAttrsSchema).optional(),
            })
            .passthrough(),
        })
        .passthrough(),
    ]),
  })
  .passthrough();

export const RawDexesResponseSchema = z
  .object({
    data: z.array(
      z
        .object({
          id: z.string(),
          type: z.string().optional(),
          attributes: z
            .object({
              name: z.string(),
            })
            .passthrough(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

export const RawSimplePriceResponseSchema = z.record(
  z.string(),
  z.record(z.string(), z.number().nullable()).optional(),
);

export type RawPoolItem = z.infer<typeof RawPoolItemSchema>;
export type RawIncludedItem = z.infer<typeof RawIncludedItemSchema>;
export type RawPoolListResponse = z.infer<typeof RawPoolListResponseSchema>;
export type RawSinglePoolResponse = z.infer<typeof RawSinglePoolResponseSchema>;
export type RawOhlcvResponse = z.infer<typeof RawOhlcvResponseSchema>;
export type RawTokenInfoResponse = z.infer<typeof RawTokenInfoResponseSchema>;
export type RawTopHoldersResponse = z.infer<typeof RawTopHoldersResponseSchema>;
export type RawDexesResponse = z.infer<typeof RawDexesResponseSchema>;

export function parseNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function stripSolanaPrefix(id: string): string {
  return id.startsWith("solana_") ? id.slice("solana_".length) : id;
}

export function parsePoolNameTokens(poolName: string): {
  baseSymbol: string;
  quoteSymbol: string;
} {
  const parts = poolName
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length >= 2) {
    const quoteSymbol = parts[parts.length - 1] ?? "SOL";
    const baseSymbol = parts.slice(0, -1).join(" / ");
    return {
      baseSymbol: baseSymbol || "UNKNOWN",
      quoteSymbol: quoteSymbol || "SOL",
    };
  }

  return {
    baseSymbol: poolName.trim() || "UNKNOWN",
    quoteSymbol: "SOL",
  };
}

function buildIncludedTokenMap(
  included: readonly RawIncludedItem[] | undefined,
): Map<string, RawIncludedItem> {
  const map = new Map<string, RawIncludedItem>();
  if (!included) {
    return map;
  }
  for (const item of included) {
    if (item.type !== "token") {
      continue;
    }
    map.set(item.id, item);
    const strippedId = stripSolanaPrefix(item.id);
    if (strippedId) {
      map.set(strippedId, item);
    }
    if (item.attributes.address) {
      map.set(item.attributes.address, item);
    }
  }
  return map;
}

export interface ParsePoolOptions {
  dataSource: DataSourceTag;
  snapshotAt?: string;
  securityAndHolders?: TokenSecurityAndHolders | null;
}

export function parsePoolToTokenRecord(
  pool: RawPoolItem,
  included: readonly RawIncludedItem[] | undefined,
  options: ParsePoolOptions,
): TokenPoolRecord | null {
  const dexId = pool.relationships?.dex?.data?.id ?? "";
  const launchpad = getLaunchpadByDexId(dexId);
  if (!launchpad) {
    return null;
  }

  const rawBaseId = pool.relationships?.base_token?.data?.id ?? "";
  const tokenAddress = stripSolanaPrefix(rawBaseId);
  if (!tokenAddress) {
    return null;
  }

  const rawQuoteId = pool.relationships?.quote_token?.data?.id ?? "";
  const quoteTokenAddress = stripSolanaPrefix(rawQuoteId);

  const tokenMap = buildIncludedTokenMap(included);
  const baseIncluded = tokenMap.get(rawBaseId) ?? tokenMap.get(tokenAddress);
  const quoteIncluded = quoteTokenAddress
    ? (tokenMap.get(rawQuoteId) ?? tokenMap.get(quoteTokenAddress))
    : undefined;

  const fallbackSymbols = parsePoolNameTokens(pool.attributes.name);

  const symbol =
    baseIncluded?.attributes.symbol?.trim() || fallbackSymbols.baseSymbol;
  const name = baseIncluded?.attributes.name?.trim() || symbol;
  const quoteTokenSymbol =
    quoteIncluded?.attributes.symbol?.trim() || fallbackSymbols.quoteSymbol;

  const marketCapUsd = parseNullableNumber(pool.attributes.market_cap_usd);
  const fdvUsd = parseNullableNumber(pool.attributes.fdv_usd);
  const effectiveValuationUsd = marketCapUsd ?? fdvUsd;
  const h24Tx = pool.attributes.transactions?.h24;

  return {
    tokenAddress,
    poolAddress: pool.attributes.address,
    launchpadSlug: launchpad.slug,
    dexId,
    name,
    symbol,
    poolName: pool.attributes.pool_name?.trim() || pool.attributes.name,
    imageUrl: baseIncluded?.attributes.image_url ?? null,
    quoteTokenSymbol,
    poolCreatedAt: pool.attributes.pool_created_at,
    snapshotAt: options.snapshotAt ?? new Date().toISOString(),
    priceUsd: parseNullableNumber(pool.attributes.base_token_price_usd),
    fdvUsd,
    marketCapUsd,
    effectiveValuationUsd,
    reserveUsd: parseNullableNumber(pool.attributes.reserve_in_usd) ?? 0,
    volume24hUsd: parseNullableNumber(pool.attributes.volume_usd?.h24) ?? 0,
    volume6hUsd: parseNullableNumber(pool.attributes.volume_usd?.h6),
    volume1hUsd: parseNullableNumber(pool.attributes.volume_usd?.h1),
    txBuys24h: h24Tx?.buys ?? 0,
    txSells24h: h24Tx?.sells ?? 0,
    uniqueTraders24h: h24Tx?.unique_traders ?? null,
    priceChange24hPct: parseNullableNumber(
      pool.attributes.price_change_percentage?.h24,
    ),
    lockedLiquidityPct: parseNullableNumber(
      pool.attributes.locked_liquidity_percentage,
    ),
    securityAndHolders: options.securityAndHolders ?? null,
    dataSource: options.dataSource,
  };
}

export function parsePoolListToTokenRecords(
  response: RawPoolListResponse,
  options: ParsePoolOptions,
): TokenPoolRecord[] {
  const records: TokenPoolRecord[] = [];
  for (const pool of response.data) {
    const parsed = parsePoolToTokenRecord(pool, response.included, options);
    if (parsed) {
      records.push(parsed);
    }
  }
  return records;
}

export function parseOhlcvResponse(response: RawOhlcvResponse): OhlcvCandle[] {
  const rawList = response.data.attributes.ohlcv_list;
  const byTimestamp = new Map<number, OhlcvCandle>();

  for (const row of rawList) {
    if (row.length < 6) {
      continue;
    }
    const [timestampSec, open, high, low, close, volumeUsd] = row;
    if (
      !Number.isFinite(timestampSec) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      !Number.isFinite(volumeUsd)
    ) {
      continue;
    }
    byTimestamp.set(timestampSec, {
      timestampSec,
      open,
      high,
      low,
      close,
      volumeUsd,
    });
  }

  return Array.from(byTimestamp.values()).sort(
    (a, b) => a.timestampSec - b.timestampSec,
  );
}

export function parseTokenInfoResponse(
  response: RawTokenInfoResponse,
  topHoldersDetailed: TopHolderEntry[] | null = null,
): TokenSecurityAndHolders {
  const attrs = response.data.attributes;
  const dist = attrs.holders?.distribution_percentage;
  const launchpad = attrs.launchpad_details;

  return {
    holdersCount: attrs.holders?.count ?? null,
    top10HolderPct: parseNullableNumber(dist?.top_10),
    holders11To20Pct: parseNullableNumber(dist?.["11_20"]),
    holders21To40Pct: parseNullableNumber(dist?.["21_40"]),
    holdersRestPct: parseNullableNumber(dist?.rest),
    holdersLastUpdated: attrs.holders?.last_updated ?? null,
    mintAuthority: attrs.mint_authority ?? null,
    freezeAuthority: attrs.freeze_authority ?? null,
    developerAddress: attrs.developer_address ?? null,
    developerHoldingPct: parseNullableNumber(attrs.developer_holding_percentage),
    gtScore: parseNullableNumber(attrs.gt_score),
    gtVerified: attrs.gt_verified ?? null,
    isHoneypot: attrs.is_honeypot ?? null,
    isNsfw: attrs.is_nsfw ?? null,
    graduationPct: parseNullableNumber(launchpad?.graduation_percentage),
    graduationCompleted: launchpad?.completed ?? null,
    graduationCompletedAt: launchpad?.completed_at ?? null,
    migratedDestinationPoolAddress:
      launchpad?.migrated_destination_pool_address ?? null,
    coingeckoCoinId: attrs.coingecko_coin_id ?? null,
    websites: (attrs.websites ?? []).filter(
      (url) => typeof url === "string" && url.trim().length > 0,
    ),
    twitterHandle: attrs.twitter_handle ?? null,
    telegramHandle: attrs.telegram_handle ?? null,
    discordUrl: attrs.discord_url ?? null,
    description: attrs.description ?? null,
    topHoldersDetailed,
  };
}

export function parseTopHoldersResponse(
  response: RawTopHoldersResponse,
): TopHolderEntry[] {
  type RawTopHolderAttrs = z.infer<typeof RawTopHolderAttrsSchema>;
  const rawItems: RawTopHolderAttrs[] = [];
  if (Array.isArray(response.data)) {
    for (const entry of response.data) {
      if (
        "attributes" in entry &&
        entry.attributes !== null &&
        typeof entry.attributes === "object"
      ) {
        rawItems.push(entry.attributes as RawTopHolderAttrs);
      } else {
        rawItems.push(entry as RawTopHolderAttrs);
      }
    }
  } else if (response.data.attributes.holders) {
    rawItems.push(...response.data.attributes.holders);
  }

  const parsed: TopHolderEntry[] = [];
  rawItems.forEach((item, index) => {
    const address = item.address ?? item.wallet_address ?? "";
    if (!address) {
      return;
    }
    let valueUsd: number | null = parseNullableNumber(item.value_usd);
    if (valueUsd === null && item.value !== undefined) {
      if (
        typeof item.value === "object" &&
        item.value !== null &&
        "usd" in item.value
      ) {
        valueUsd = parseNullableNumber(item.value.usd);
      } else {
        valueUsd = parseNullableNumber(item.value);
      }
    }
    const hasPnlDetails =
      item.realized_pnl_usd !== undefined ||
      item.unrealized_pnl_usd !== undefined ||
      item.average_buy_price_usd !== undefined ||
      item.total_buy_count !== undefined ||
      item.total_sell_count !== undefined;
    parsed.push({
      rank: item.rank ?? index + 1,
      address,
      label: item.label ?? null,
      percentage: parseNullableNumber(item.percentage),
      valueUsd,
      explorerUrl: item.explorer_url ?? null,
      ...(hasPnlDetails ? {
        realizedPnlUsd: parseNullableNumber(item.realized_pnl_usd),
        unrealizedPnlUsd: parseNullableNumber(item.unrealized_pnl_usd),
        averageBuyPriceUsd: parseNullableNumber(item.average_buy_price_usd),
        totalBuyCount: parseNullableNumber(item.total_buy_count),
        totalSellCount: parseNullableNumber(item.total_sell_count),
      } : {}),
    });
  });

  return parsed.sort((a, b) => a.rank - b.rank);
}

export function parseDexesResponse(
  response: RawDexesResponse,
): Array<{ id: string; name: string }> {
  return response.data.map((item) => ({
    id: item.id,
    name: item.attributes.name,
  }));
}

const countSchema = z.number().int().nonnegative();
const decimalsSchema = countSchema.max(255).nullish();
const isoTimestampSchema = z.iso.datetime({ offset: true });

function attributesResponse<T extends z.ZodType>(attributes: T) {
  return z.object({ data: z.object({ attributes }) });
}

const pnlStatsSchema = z.object({
  realized_pnl_usd: NumericInputSchema,
  unrealized_pnl_usd: NumericInputSchema,
  average_buy_price_usd: NumericInputSchema,
  average_sell_price_usd: NumericInputSchema,
  total_buy_count: countSchema,
  total_sell_count: countSchema,
  total_buy_token_amount: NumericInputSchema,
  total_sell_token_amount: NumericInputSchema,
  total_buy_usd: NumericInputSchema,
  total_sell_usd: NumericInputSchema,
});

function parsePnlStats(stats: z.infer<typeof pnlStatsSchema>) {
  return {
    realizedPnlUsd: parseNullableNumber(stats.realized_pnl_usd),
    unrealizedPnlUsd: parseNullableNumber(stats.unrealized_pnl_usd),
    averageBuyPriceUsd: parseNullableNumber(stats.average_buy_price_usd),
    averageSellPriceUsd: parseNullableNumber(stats.average_sell_price_usd),
    totalBuyCount: stats.total_buy_count,
    totalSellCount: stats.total_sell_count,
    totalBuyTokenAmount: parseNullableNumber(stats.total_buy_token_amount),
    totalSellTokenAmount: parseNullableNumber(stats.total_sell_token_amount),
    totalBuyUsd: parseNullableNumber(stats.total_buy_usd),
    totalSellUsd: parseNullableNumber(stats.total_sell_usd),
  };
}

export const RawWalletPnlResponseSchema = attributesResponse(z.object({
  wallet_address: z.string(),
  total_realized_pnl_usd: NumericInputSchema,
  total_unrealized_pnl_usd: NumericInputSchema,
  total_tokens: countSchema,
  token_stats: z.array(pnlStatsSchema.extend({
    network: z.string(),
    address: z.string(),
    name: z.string(),
    symbol: z.string(),
    decimals: decimalsSchema,
  })),
}));

export function parseWalletPnl(
  response: unknown,
  fetchedAt = new Date().toISOString(),
): WalletPnlRecord {
  const { data: { attributes: wallet } } = RawWalletPnlResponseSchema.parse(response);
  return {
    walletAddress: wallet.wallet_address,
    totalRealizedPnlUsd: parseNullableNumber(wallet.total_realized_pnl_usd),
    totalUnrealizedPnlUsd: parseNullableNumber(wallet.total_unrealized_pnl_usd),
    totalTokens: wallet.total_tokens,
    tokenStats: wallet.token_stats.map((token) => ({
      network: token.network,
      tokenAddress: token.address,
      name: token.name,
      symbol: token.symbol,
      decimals: token.decimals ?? null,
      ...parsePnlStats(token),
    })),
    fetchedAt,
  };
}

export const RawWalletBalancesResponseSchema = attributesResponse(z.object({
  wallet_address: z.string(),
  total_value_usd: NumericInputSchema,
  total_holdings: countSchema,
  balances: z.array(z.object({
    network: z.string(),
    address: z.string(),
    token_type: z.string(),
    name: z.string(),
    symbol: z.string(),
    decimals: decimalsSchema,
    balance: NumericInputSchema,
    balance_raw: NumericInputSchema,
    price_usd: NumericInputSchema,
    value_usd: NumericInputSchema,
    h24_price_change_percentage: NumericInputSchema,
    total_reserve_in_usd: NumericInputSchema,
  })),
}));

export function parseWalletBalances(
  response: unknown,
  fetchedAt = new Date().toISOString(),
): WalletBalancesRecord {
  const { data: { attributes: wallet } } = RawWalletBalancesResponseSchema.parse(response);
  return {
    walletAddress: wallet.wallet_address,
    totalValueUsd: parseNullableNumber(wallet.total_value_usd),
    totalHoldings: wallet.total_holdings,
    balances: wallet.balances.flatMap((token) => {
      const raw = parseNullableNumber(token.balance_raw);
      const balance = parseNullableNumber(token.balance) ??
        (raw !== null && token.decimals != null ? raw / 10 ** token.decimals : null);
      if (balance === null) return [];
      return [{
        network: token.network,
        tokenAddress: token.address,
        tokenType: token.token_type,
        name: token.name,
        symbol: token.symbol,
        decimals: token.decimals ?? null,
        balance,
        priceUsd: parseNullableNumber(token.price_usd),
        valueUsd: parseNullableNumber(token.value_usd),
        priceChange24hPct: parseNullableNumber(token.h24_price_change_percentage),
        totalReserveUsd: parseNullableNumber(token.total_reserve_in_usd),
      }];
    }),
    fetchedAt,
  };
}

const requiredNumberSchema = NumericInputSchema
  .transform(parseNullableNumber)
  .pipe(z.number());

export const RawWalletTradesResponseSchema = z.object({
  data: z.array(z.object({
    id: z.string(),
    attributes: z.object({
      pool_address: z.string(),
      pool_dex: z.string(),
      block_number: countSchema.nullish(),
      block_timestamp: isoTimestampSchema,
      tx_hash: z.string(),
      tx_from_address: z.string(),
      kind: z.enum(["buy", "sell"]),
      from_token_address: z.string(),
      to_token_address: z.string(),
      from_token_amount: requiredNumberSchema,
      to_token_amount: requiredNumberSchema,
      price_from_in_usd: NumericInputSchema,
      price_to_in_usd: NumericInputSchema,
      volume_in_usd: requiredNumberSchema,
      is_anomalous: z.boolean(),
    }),
  })),
  meta: z.object({ next_cursor: z.string().nullable() }),
});

export function parseWalletTradesPage(response: unknown): WalletTradesPage {
  const { data, meta } = RawWalletTradesResponseSchema.parse(response);
  return {
    trades: data.map(({ id, attributes: trade }) => ({
      id,
      poolAddress: trade.pool_address,
      poolDex: trade.pool_dex,
      blockNumber: trade.block_number ?? null,
      blockTimestamp: trade.block_timestamp,
      txHash: trade.tx_hash,
      txFromAddress: trade.tx_from_address,
      kind: trade.kind,
      fromTokenAddress: trade.from_token_address,
      toTokenAddress: trade.to_token_address,
      fromTokenAmount: trade.from_token_amount,
      toTokenAmount: trade.to_token_amount,
      priceFromUsd: parseNullableNumber(trade.price_from_in_usd),
      priceToUsd: parseNullableNumber(trade.price_to_in_usd),
      volumeUsd: trade.volume_in_usd,
      isAnomalous: trade.is_anomalous,
    })),
    nextCursor: meta.next_cursor,
  };
}

export const RawPoolTradesResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      attributes: z.object({
        block_number: countSchema.nullish(),
        block_timestamp: isoTimestampSchema,
        tx_hash: z.string(),
        tx_from_address: z.string(),
        kind: z.enum(["buy", "sell"]),
        from_token_amount: requiredNumberSchema,
        to_token_amount: requiredNumberSchema,
        price_from_in_usd: NumericInputSchema,
        price_to_in_usd: NumericInputSchema,
        volume_in_usd: requiredNumberSchema,
        is_anomalous: z.boolean().optional(),
      }),
    }),
  ),
});

export function parsePoolTrades(response: unknown): PoolTradeEntry[] {
  const { data } = RawPoolTradesResponseSchema.parse(response);
  return data.map(({ id, attributes: t }) => {
    const priceUsd =
      t.kind === "buy"
        ? parseNullableNumber(t.price_to_in_usd)
        : parseNullableNumber(t.price_from_in_usd);
    const tokenAmount =
      t.kind === "buy" ? t.to_token_amount : t.from_token_amount;
    return {
      id,
      blockNumber: t.block_number ?? null,
      blockTimestamp: t.block_timestamp,
      timestampSec: Math.floor(Date.parse(t.block_timestamp) / 1_000),
      txHash: t.tx_hash,
      walletAddress: t.tx_from_address,
      kind: t.kind,
      volumeUsd: t.volume_in_usd,
      priceUsd,
      tokenAmount,
      isAnomalous: Boolean(t.is_anomalous),
    };
  });
}

export const RawTokenTopTradersResponseSchema = attributesResponse(z.object({
  traders: z.array(pnlStatsSchema.extend({
    address: z.string(),
    token_balance: NumericInputSchema,
    explorer_url: z.string().nullish(),
  })),
}));

export function parseTokenTopTraders(response: unknown): TokenTopTraderEntry[] {
  const { data: { attributes: { traders } } } = RawTokenTopTradersResponseSchema.parse(response);
  return traders.map((trader) => ({
    address: trader.address,
    tokenBalance: parseNullableNumber(trader.token_balance),
    explorerUrl: trader.explorer_url ?? null,
    ...parsePnlStats(trader),
  }));
}

export const RawTokenHoldersChartResponseSchema = attributesResponse(z.object({
  token_holders_list: z.array(z.tuple([isoTimestampSchema, countSchema])),
}));

export function parseTokenHoldersChart(response: unknown): HolderChartPoint[] {
  const { data: { attributes } } = RawTokenHoldersChartResponseSchema.parse(response);
  return attributes.token_holders_list
    .map(([timestampIso, holdersCount]) => ({
      timestampIso,
      timestampSec: Math.floor(Date.parse(timestampIso) / 1_000),
      holdersCount,
    }))
    .sort((a, b) => a.timestampSec - b.timestampSec);
}

export const RawSolMarketChartResponseSchema = z.object({
  prices: z.array(z.tuple([countSchema, z.number().positive()])),
});

export function parseSolMarketChart(
  response: unknown,
  days = 30,
  fetchedAt = new Date().toISOString(),
): SolMarketChart | null {
  const { prices } = RawSolMarketChartResponseSchema.parse(response);
  const points = prices
    .map(([timestampMs, priceUsd]) => ({ timestampMs, priceUsd }))
    .sort((a, b) => a.timestampMs - b.timestampMs);
  const latest = points.at(-1);
  if (!latest) return null;

  // The latest quote may be intraday while historic candles are sampled daily.
  const dayMs = 86_400_000;
  function returnFor(horizon: number): number | null {
    if (!latest || days < horizon) return null;
    const targetMs = latest.timestampMs - horizon * dayMs;
    let closest = null;
    let distance = horizon === 1 ? dayMs / 2 + 1 : dayMs;
    for (const point of points) {
      if (point.timestampMs >= latest.timestampMs) break;
      const deltaMs = Math.abs(point.timestampMs - targetMs);
      if (deltaMs < distance) {
        closest = point;
        distance = deltaMs;
      }
    }
    return closest ? (latest.priceUsd / closest.priceUsd - 1) * 100 : null;
  }

  return {
    days,
    points,
    returnPct24h: returnFor(1),
    returnPct7d: returnFor(7),
    returnPct30d: returnFor(30),
    fetchedAt,
  };
}

export const RawOnchainCategoriesResponseSchema = z.object({
  data: z.array(z.object({
    id: z.string(),
    attributes: z.object({
      name: z.string(),
      description: z.string().nullish(),
      h24_volume_usd: NumericInputSchema,
      volume_change_percentage: z.object({ h24: NumericInputSchema }).nullish(),
      fdv_usd: NumericInputSchema,
    }),
  })),
});

export function parseOnchainCategories(response: unknown): OnchainCategoryEntry[] {
  const { data } = RawOnchainCategoriesResponseSchema.parse(response);
  return data.map(({ id, attributes }) => ({
    id,
    name: attributes.name,
    description: attributes.description ?? null,
    volume24hUsd: parseNullableNumber(attributes.h24_volume_usd),
    volumeChange24hPct: parseNullableNumber(attributes.volume_change_percentage?.h24),
    fdvUsd: parseNullableNumber(attributes.fdv_usd),
  }));
}

const pricesByTokenSchema = z.record(z.string(), NumericInputSchema);

export const RawBatchTokenPricesResponseSchema = attributesResponse(z.object({
  token_prices: pricesByTokenSchema,
  market_cap_usd: pricesByTokenSchema.optional(),
  h24_volume_usd: pricesByTokenSchema.optional(),
  h24_price_change_percentage: pricesByTokenSchema.optional(),
  total_reserve_in_usd: pricesByTokenSchema.optional(),
}));

export function parseBatchTokenPrices(response: unknown): Map<string, BatchTokenPriceEntry> {
  const { data: { attributes: prices } } = RawBatchTokenPricesResponseSchema.parse(response);
  return new Map(Object.entries(prices.token_prices).map(([address, price]) => [
    address,
    {
      tokenAddress: address,
      priceUsd: parseNullableNumber(price),
      marketCapUsd: parseNullableNumber(prices.market_cap_usd?.[address]),
      volume24hUsd: parseNullableNumber(prices.h24_volume_usd?.[address]),
      priceChange24hPct: parseNullableNumber(prices.h24_price_change_percentage?.[address]),
      totalReserveUsd: parseNullableNumber(prices.total_reserve_in_usd?.[address]),
    },
  ]));
}
