import fs from "node:fs";
import path from "node:path";
import type {
  LaunchpadSlug,
  OhlcvCandle,
  TokenPoolRecord,
  TokenSecurityAndHolders,
} from "../../src/lib/contracts";

const FIXTURES_DIR = path.resolve(process.cwd(), "fixtures/coingecko");

interface RawPoolItem {
  id: string;
  attributes: {
    address: string;
    name: string;
    pool_created_at: string;
    base_token_price_usd: string | null;
    fdv_usd: string | null;
    market_cap_usd: string | null;
    reserve_in_usd: string;
    volume_usd: {
      h1?: string;
      h6?: string;
      h24: string;
    };
    transactions: {
      h24: {
        buys: number;
        sells: number;
        unique_traders?: number | null;
      };
    };
    price_change_percentage?: {
      h24?: string | null;
    };
    locked_liquidity_percentage?: string | null;
  };
  relationships: {
    base_token: { data: { id: string } };
    quote_token: { data: { id: string } };
    dex: { data: { id: string } };
  };
}

interface RawIncludedToken {
  id: string;
  type: string;
  attributes: {
    address?: string;
    name?: string;
    symbol?: string;
    image_url?: string | null;
  };
}

interface RawPoolListFixture {
  data: RawPoolItem[];
  included?: RawIncludedToken[];
}

interface RawSinglePoolFixture {
  data: RawPoolItem;
  included?: RawIncludedToken[];
}

interface RawOhlcvFixture {
  data: {
    attributes: {
      ohlcv_list: [number, number, number, number, number, number][];
    };
  };
}

interface RawTokenInfoFixture {
  data: {
    attributes: {
      coingecko_coin_id: string | null;
      websites: string[];
      twitter_handle: string | null;
      telegram_handle: string | null;
      discord_url: string | null;
      description: string | null;
      gt_score: number | null;
      gt_verified: boolean | null;
      holders?: {
        count: number | null;
        distribution_percentage?: {
          top_10: string | null;
          "11_20": string | null;
          "21_40": string | null;
          rest: string | null;
        };
        last_updated: string | null;
      };
      mint_authority: "yes" | "no" | null;
      freeze_authority: "yes" | "no" | null;
      is_honeypot: string | null;
      is_nsfw: boolean | null;
      developer_address: string | null;
      developer_holding_percentage: string | null;
      launchpad_details?: {
        graduation_percentage: number | null;
        completed: boolean | null;
        completed_at: string | null;
        migrated_destination_pool_address: string | null;
      };
    };
  };
}

function readJsonFixture<T>(filename: string): T {
  const fullPath = path.join(FIXTURES_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, "utf8")) as T;
}

function parseNullableNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stripSolanaPrefix(id: string): string {
  return id.startsWith("solana_") ? id.slice("solana_".length) : id;
}

function mapRawPoolToRecord(
  item: RawPoolItem,
  included: RawIncludedToken[] | undefined,
  snapshotAt: string,
  securityAndHolders: TokenSecurityAndHolders | null = null,
): TokenPoolRecord {
  const baseId = item.relationships.base_token.data.id;
  const quoteId = item.relationships.quote_token.data.id;
  const dexId = item.relationships.dex.data.id;
  const baseMeta = included?.find((inc) => inc.id === baseId)?.attributes;
  const quoteMeta = included?.find((inc) => inc.id === quoteId)?.attributes;

  const [poolBaseName, poolQuoteName] = item.attributes.name.split(" / ");
  const marketCapUsd = parseNullableNumber(item.attributes.market_cap_usd);
  const fdvUsd = parseNullableNumber(item.attributes.fdv_usd);

  return {
    tokenAddress: baseMeta?.address ?? stripSolanaPrefix(baseId),
    poolAddress: item.attributes.address,
    launchpadSlug: dexId as LaunchpadSlug,
    dexId,
    name: baseMeta?.name ?? poolBaseName ?? item.attributes.name,
    symbol: baseMeta?.symbol ?? poolBaseName ?? item.attributes.name,
    poolName: item.attributes.name,
    imageUrl: baseMeta?.image_url ?? null,
    quoteTokenSymbol: quoteMeta?.symbol ?? poolQuoteName ?? "SOL",
    poolCreatedAt: item.attributes.pool_created_at,
    snapshotAt,
    priceUsd: parseNullableNumber(item.attributes.base_token_price_usd),
    fdvUsd,
    marketCapUsd,
    effectiveValuationUsd: marketCapUsd ?? fdvUsd,
    reserveUsd: parseNullableNumber(item.attributes.reserve_in_usd) ?? 0,
    volume24hUsd: parseNullableNumber(item.attributes.volume_usd.h24) ?? 0,
    volume6hUsd: parseNullableNumber(item.attributes.volume_usd.h6),
    volume1hUsd: parseNullableNumber(item.attributes.volume_usd.h1),
    txBuys24h: item.attributes.transactions.h24.buys,
    txSells24h: item.attributes.transactions.h24.sells,
    uniqueTraders24h: item.attributes.transactions.h24.unique_traders ?? null,
    priceChange24hPct: parseNullableNumber(
      item.attributes.price_change_percentage?.h24,
    ),
    lockedLiquidityPct: parseNullableNumber(
      item.attributes.locked_liquidity_percentage,
    ),
    securityAndHolders,
    dataSource: "geckoterminal-public",
  };
}

export function loadPoolListFixture(
  filename: string,
  snapshotAt: string,
): TokenPoolRecord[] {
  const raw = readJsonFixture<RawPoolListFixture>(filename);
  return raw.data.map((item) =>
    mapRawPoolToRecord(item, raw.included, snapshotAt, null),
  );
}

export function loadSinglePoolFixture(
  filename: string,
  snapshotAt: string,
  securityAndHolders: TokenSecurityAndHolders | null = null,
): TokenPoolRecord {
  const raw = readJsonFixture<RawSinglePoolFixture>(filename);
  return mapRawPoolToRecord(raw.data, raw.included, snapshotAt, securityAndHolders);
}

export function loadOhlcvFixture(filename: string): OhlcvCandle[] {
  const raw = readJsonFixture<RawOhlcvFixture>(filename);
  return raw.data.attributes.ohlcv_list.map(
    ([timestampSec, open, high, low, close, volumeUsd]) => ({
      timestampSec,
      open,
      high,
      low,
      close,
      volumeUsd,
    }),
  );
}

export function loadTokenInfoFixture(filename: string): TokenSecurityAndHolders {
  const raw = readJsonFixture<RawTokenInfoFixture>(filename);
  const a = raw.data.attributes;
  const dist = a.holders?.distribution_percentage;

  return {
    holdersCount: a.holders?.count ?? null,
    top10HolderPct: parseNullableNumber(dist?.top_10),
    holders11To20Pct: parseNullableNumber(dist?.["11_20"]),
    holders21To40Pct: parseNullableNumber(dist?.["21_40"]),
    holdersRestPct: parseNullableNumber(dist?.rest),
    holdersLastUpdated: a.holders?.last_updated ?? null,
    mintAuthority: a.mint_authority,
    freezeAuthority: a.freeze_authority,
    developerAddress: a.developer_address,
    developerHoldingPct: parseNullableNumber(a.developer_holding_percentage),
    gtScore: a.gt_score,
    gtVerified: a.gt_verified,
    isHoneypot: a.is_honeypot,
    isNsfw: a.is_nsfw,
    graduationPct: a.launchpad_details?.graduation_percentage ?? null,
    graduationCompleted: a.launchpad_details?.completed ?? null,
    graduationCompletedAt: a.launchpad_details?.completed_at ?? null,
    migratedDestinationPoolAddress:
      a.launchpad_details?.migrated_destination_pool_address ?? null,
    coingeckoCoinId: a.coingecko_coin_id,
    websites: a.websites ?? [],
    twitterHandle: a.twitter_handle,
    telegramHandle: a.telegram_handle,
    discordUrl: a.discord_url,
    description: a.description,
    topHoldersDetailed: null,
  };
}
