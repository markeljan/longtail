import type {
  ApiTier,
  BatchTokenPriceEntry,
  DataSourceTag,
  HolderChartPoint,
  OhlcvCandle,
  OnchainCategoryEntry,
  PoolTradeEntry,
  SolMarketChart,
  StorageAdapter,
  TokenSecurityAndHolders,
  TokenTopTraderEntry,
  TopHolderEntry,
  WalletBalancesRecord,
  WalletPnlRecord,
  WalletTradesPage,
} from "../contracts";
import {
  parseBatchTokenPrices,
  parseOnchainCategories,
  parsePoolTrades,
  parseSolMarketChart,
  parseTokenHoldersChart,
  parseTokenTopTraders,
  parseWalletBalances,
  parseWalletPnl,
  parseWalletTradesPage,
  parseDexesResponse,
  parseOhlcvResponse,
  parseTokenInfoResponse,
  parseTopHoldersResponse,
  RawDexesResponseSchema,
  RawOhlcvResponseSchema,
  RawPoolListResponseSchema,
  RawSimplePriceResponseSchema,
  RawTokenInfoResponseSchema,
  RawTopHoldersResponseSchema,
  type RawPoolListResponse,
} from "./parsers";

const PRO_API_BASE = "https://pro-api.coingecko.com/api/v3";
const DEMO_PUBLIC_API_BASE = "https://api.coingecko.com/api/v3";
const GECKOTERMINAL_API_BASE = "https://api.geckoterminal.com/api/v2";

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

export interface DetectTierEnv {
  COINGECKO_API_KEY?: string;
  COINGECKO_API_TIER?: string;
  [key: string]: string | undefined;
}

export function detectApiTier(env: DetectTierEnv = process.env): ApiTier {
  const apiKey = env.COINGECKO_API_KEY?.trim() ?? "";
  const tierHint = env.COINGECKO_API_TIER?.trim().toLowerCase() ?? "";

  if (tierHint === "public") {
    return "public";
  }
  if (!apiKey) {
    return "public";
  }
  if (tierHint === "demo") {
    return "demo";
  }
  return "analyst";
}

export class CoinGeckoClientError extends Error {
  readonly status: number;
  readonly errorCode: number | null;
  readonly endpoint: string;

  constructor(
    message: string,
    options: { status: number; errorCode?: number | null; endpoint: string },
  ) {
    super(message);
    this.name = "CoinGeckoClientError";
    this.status = options.status;
    this.errorCode = options.errorCode ?? null;
    this.endpoint = options.endpoint;
  }
}

export interface MegafilterPoolsParams {
  dexes?: string[];
  page?: number;
  sort?: string;
  poolCreatedHourMin?: number;
  poolCreatedHourMax?: number;
  reserveInUsdMin?: number;
}

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface CoinGeckoClientOptions {
  apiKey?: string;
  tier?: ApiTier;
  fetchImpl?: FetchLike;
  cacheStorage?: StorageAdapter;
  cacheTtlMs?: number;
  minIntervalMs?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  sleepImpl?: (ms: number) => Promise<void>;
  randomImpl?: () => number;
  onWarn?: (message: string) => void;
  signal?: AbortSignal;
  requestTimeoutMs?: number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) {
    return null;
  }
  const trimmed = headerValue.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

function extractCoinGeckoErrorInfo(bodyText: string): {
  errorCode: number | null;
  errorMessage: string | null;
} {
  try {
    const parsed = JSON.parse(bodyText) as {
      status?: { error_code?: unknown; error_message?: unknown };
      errors?: Array<{ status?: unknown; title?: unknown }>;
    };
    if (parsed.status) {
      const code =
        typeof parsed.status.error_code === "number"
          ? parsed.status.error_code
          : null;
      const msg =
        typeof parsed.status.error_message === "string"
          ? parsed.status.error_message
          : null;
      return { errorCode: code, errorMessage: msg };
    }
    if (Array.isArray(parsed.errors) && parsed.errors[0]) {
      const first = parsed.errors[0];
      const title = typeof first.title === "string" ? first.title : null;
      const statusNum = Number(first.status);
      return {
        errorCode: Number.isFinite(statusNum) ? statusNum : null,
        errorMessage: title,
      };
    }
  } catch {
    // Non-JSON upstream error body; fall through cleanly.
  }
  return { errorCode: null, errorMessage: null };
}

function sanitizeMessage(message: string, apiKey: string): string {
  if (!apiKey) {
    return message;
  }
  return message.split(apiKey).join("[REDACTED]");
}

export class CoinGeckoClient {
  private readonly apiKey: string;
  private currentTier: ApiTier;
  private readonly fetchImpl: FetchLike;
  private readonly cacheStorage?: StorageAdapter;
  private readonly cacheTtlMs: number;
  private readonly minIntervalMs: number;
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly randomImpl: () => number;
  private readonly onWarn: (message: string) => void;
  private readonly signal?: AbortSignal;
  private readonly requestTimeoutMs?: number;

  private rateLimitChain: Promise<void> = Promise.resolve();
  private nextAllowedAtMs = 0;

  constructor(options: CoinGeckoClientOptions = {}) {
    this.apiKey = (options.apiKey ?? process.env.COINGECKO_API_KEY ?? "").trim();
    this.currentTier =
      options.tier ??
      detectApiTier({
        COINGECKO_API_KEY: this.apiKey,
        COINGECKO_API_TIER: process.env.COINGECKO_API_TIER,
      });

    if (this.currentTier !== "public" && !this.apiKey) {
      this.currentTier = "public";
    }

    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.cacheStorage = options.cacheStorage;
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.minIntervalMs =
      options.minIntervalMs ??
      (this.currentTier === "analyst"
        ? 150
        : this.currentTier === "demo"
          ? 650
          : 2500);
    this.maxRetries = options.maxRetries ?? 3;
    this.baseBackoffMs =
      options.baseBackoffMs ?? (this.currentTier === "analyst" ? 1000 : 3000);
    this.sleepImpl = options.sleepImpl ?? defaultSleep;
    this.randomImpl = options.randomImpl ?? Math.random;
    this.onWarn = options.onWarn ?? ((msg) => console.warn(msg));
    this.signal = options.signal;
    this.requestTimeoutMs = options.requestTimeoutMs;
  }

  get tier(): ApiTier {
    return this.currentTier;
  }

  getDataSourceTag(kind: "market" | "onchain" = "onchain"): DataSourceTag {
    if (this.currentTier === "analyst") {
      return "coingecko-pro";
    }
    if (this.currentTier === "demo" || kind === "market") {
      return "coingecko-public";
    }
    return "geckoterminal-public";
  }

  private buildRequestTarget(
    kind: "market" | "onchain",
    path: string,
    query?: URLSearchParams,
  ): { url: string; headers: Record<string, string>; cacheKey: string } {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const queryStr = query && query.toString() ? `?${query.toString()}` : "";

    let baseUrl: string;
    let routePath: string;
    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (this.currentTier === "analyst") {
      baseUrl = PRO_API_BASE;
      routePath = kind === "onchain" ? `/onchain${cleanPath}` : cleanPath;
      headers["x-cg-pro-api-key"] = this.apiKey;
    } else if (this.currentTier === "demo") {
      baseUrl = DEMO_PUBLIC_API_BASE;
      routePath = kind === "onchain" ? `/onchain${cleanPath}` : cleanPath;
      headers["x-cg-demo-api-key"] = this.apiKey;
    } else {
      baseUrl =
        kind === "onchain" ? GECKOTERMINAL_API_BASE : DEMO_PUBLIC_API_BASE;
      routePath = cleanPath;
    }

    const url = `${baseUrl}${routePath}${queryStr}`;
    const cacheKey = `${this.currentTier}:${kind}:${cleanPath}${queryStr}`;
    return { url, headers, cacheKey };
  }

  private async waitForRateSlot(): Promise<void> {
    const run = this.rateLimitChain.then(async () => {
      this.signal?.throwIfAborted();
      const now = Date.now();
      const waitMs = this.nextAllowedAtMs - now;
      if (waitMs > 0) {
        await this.sleepImpl(waitMs);
      }
      this.signal?.throwIfAborted();
      this.nextAllowedAtMs = Date.now() + this.minIntervalMs;
    });
    this.rateLimitChain = run.catch(() => undefined);
    await run;
  }

  private pushBackRateSlot(delayMs: number): void {
    const target = Date.now() + delayMs;
    if (target > this.nextAllowedAtMs) {
      this.nextAllowedAtMs = target;
    }
  }

  private async fetchJson(
    kind: "market" | "onchain",
    path: string,
    query?: URLSearchParams,
    options: { allowNotFound?: boolean; analystOnly?: boolean; ttlMs?: number } = {},
  ): Promise<unknown | null> {
    this.signal?.throwIfAborted();
    const initialTarget = this.buildRequestTarget(kind, path, query);
    const effectiveTtlMs = options.ttlMs ?? this.cacheTtlMs;

    if (this.cacheStorage && effectiveTtlMs > 0) {
      const cached = await this.cacheStorage.getCacheEntry(initialTarget.cacheKey);
      if (cached && Date.parse(cached.expiresAt) > Date.now()) {
        return JSON.parse(cached.payloadJson) as unknown;
      }
    }

    let demoFallbackAttempted = false;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      this.signal?.throwIfAborted();
      await this.waitForRateSlot();
      this.signal?.throwIfAborted();
      if (options.analystOnly && this.currentTier !== "analyst") return null;
      const target = this.buildRequestTarget(kind, path, query);
      const timeout = this.requestTimeoutMs === undefined
        ? undefined
        : AbortSignal.timeout(this.requestTimeoutMs);
      const signal = this.signal && timeout
        ? AbortSignal.any([this.signal, timeout])
        : this.signal ?? timeout;

      let response: Response;
      try {
        response = await this.fetchImpl(target.url, {
          method: "GET",
          headers: target.headers,
          signal,
          ...(options.ttlMs === 0 ? { cache: "no-store" as const } : {}),
        });
      } catch (err) {
        if (attempt < this.maxRetries) {
          const jitter = Math.floor(this.randomImpl() * 250);
          const backoffMs = this.baseBackoffMs * 2 ** attempt + jitter;
          this.pushBackRateSlot(backoffMs);
          continue;
        }
        const safeErr = sanitizeMessage(
          err instanceof Error ? err.message : "Network fetch failed",
          this.apiKey,
        );
        throw new CoinGeckoClientError(
          `Request failed for ${path}: ${safeErr}`,
          { status: 0, endpoint: path },
        );
      }

      if (response.ok) {
        const payload = (await response.json()) as unknown;
        if (this.cacheStorage && effectiveTtlMs > 0) {
          const nowMs = Date.now();
          await this.cacheStorage.setCacheEntry(
            target.cacheKey,
            JSON.stringify(payload),
            new Date(nowMs).toISOString(),
            new Date(nowMs + effectiveTtlMs).toISOString(),
          );
        }
        return payload;
      }

      if (response.status === 404 && options.allowNotFound) {
        return null;
      }

      const bodyText = await response.text().catch(() => "");
      const { errorCode, errorMessage } = extractCoinGeckoErrorInfo(bodyText);

      // Automatic fallback when a Demo key is accidentally sent to Pro host (error_code 10011).
      if (
        this.currentTier === "analyst" &&
        !demoFallbackAttempted &&
        errorCode === 10011
      ) {
        demoFallbackAttempted = true;
        this.currentTier = "demo";
        this.onWarn(
          "CoinGecko returned error 10011 (Demo key on Pro host); automatically switching to Demo tier on api.coingecko.com.",
        );
        attempt -= 1;
        continue;
      }

      const isRetryable =
        response.status === 429 ||
        (response.status >= 500 && response.status < 600);

      if (isRetryable && attempt < this.maxRetries) {
        const retryAfterMs = parseRetryAfterMs(
          response.headers.get("retry-after"),
        );
        const jitter = Math.floor(this.randomImpl() * 350);
        const expBackoff = this.baseBackoffMs * 2 ** attempt;
        const delayMs = Math.max(retryAfterMs ?? 0, expBackoff) + jitter;
        this.pushBackRateSlot(delayMs);
        continue;
      }

      const safeDetail = sanitizeMessage(
        errorMessage ?? (response.statusText || "Upstream error"),
        this.apiKey,
      );
      throw new CoinGeckoClientError(
        `CoinGecko/GeckoTerminal HTTP ${response.status} on ${path}${errorCode ? ` (code ${errorCode})` : ""}: ${safeDetail}`,
        {
          status: response.status,
          errorCode,
          endpoint: path,
        },
      );
    }

    throw new CoinGeckoClientError(
      `Exhausted retries for ${path}`,
      { status: 429, endpoint: path },
    );
  }

  private async fetchAnalystJson(
    path: string,
    query: URLSearchParams,
    ttlMs?: number,
  ): Promise<unknown | null> {
    if (this.currentTier !== "analyst") return null;
    try {
      return await this.fetchJson("onchain", path, query, {
        allowNotFound: true,
        analystOnly: true,
        ttlMs,
      });
    } catch (err) {
      if (
        err instanceof CoinGeckoClientError &&
        ([401, 402, 403].includes(err.status) ||
          err.errorCode === 10002 || err.errorCode === 10005)
      ) {
        return null;
      }
      throw err;
    }
  }

  async fetchWalletPnl(walletAddress: string, sort?: string): Promise<WalletPnlRecord | null> {
    const query = new URLSearchParams({ networks: "solana" });
    if (sort) query.set("sort", sort);
    const raw = await this.fetchAnalystJson(
      `/wallets/${encodeURIComponent(walletAddress)}/pnl`, query, 0,
    );
    return raw === null ? null : parseWalletPnl(raw);
  }

  async fetchWalletBalances(walletAddress: string): Promise<WalletBalancesRecord | null> {
    const query = new URLSearchParams({ networks: "solana" });
    const raw = await this.fetchAnalystJson(
      `/wallets/${encodeURIComponent(walletAddress)}/balances`, query, 0,
    );
    return raw === null ? null : parseWalletBalances(raw);
  }

  async fetchWalletTradesPage(
    walletAddress: string,
    opts: { cursor?: string; from?: number; to?: number } = {},
  ): Promise<WalletTradesPage> {
    const query = new URLSearchParams();
    if (opts.cursor) query.set("cursor", opts.cursor);
    if (opts.from !== undefined && opts.to !== undefined) {
      query.set("from", String(opts.from));
      query.set("to", String(opts.to));
    }
    const raw = await this.fetchAnalystJson(
      `/networks/solana/wallets/${encodeURIComponent(walletAddress)}/trades`, query, 0,
    );
    return raw === null ? { trades: [], nextCursor: null } : parseWalletTradesPage(raw);
  }

  async fetchTokenTopTraders(tokenAddress: string, traders = 20): Promise<TokenTopTraderEntry[]> {
    const limit = Number.isFinite(traders) ? Math.max(1, Math.trunc(traders)) : 20;
    const raw = await this.fetchAnalystJson(
      `/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/top_traders`,
      new URLSearchParams({ traders: String(limit) }),
    );
    return raw === null ? [] : parseTokenTopTraders(raw);
  }

  async fetchTokenHoldersChart(
    tokenAddress: string,
    days: "7" | "30" | "max" = "30",
  ): Promise<HolderChartPoint[]> {
    const raw = await this.fetchAnalystJson(
      `/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/holders_chart`,
      new URLSearchParams({ days }),
    );
    return raw === null ? [] : parseTokenHoldersChart(raw);
  }

  async fetchSolMarketChart(days = 30): Promise<SolMarketChart | null> {
    const query = new URLSearchParams({
      vs_currency: "usd",
      days: String(days),
      interval: "daily",
    });
    const raw = await this.fetchJson("market", "/coins/solana/market_chart", query);
    return raw === null ? null : parseSolMarketChart(raw, days);
  }

  async fetchOnchainCategories(page = 1): Promise<OnchainCategoryEntry[]> {
    const raw = await this.fetchAnalystJson(
      "/categories",
      new URLSearchParams({ page: String(page), sort: "h24_volume_usd_desc" }),
    );
    return raw === null ? [] : parseOnchainCategories(raw);
  }

  async fetchTokenPricesBatch(tokenAddresses: string[]): Promise<Map<string, BatchTokenPriceEntry>> {
    const addresses = [...new Set(tokenAddresses)];
    const prices = new Map<string, BatchTokenPriceEntry>();
    const query = new URLSearchParams({
      include_market_cap: "true",
      include_24hr_vol: "true",
      include_24hr_price_change: "true",
      include_total_reserve_in_usd: "true",
    });
    for (let i = 0; i < addresses.length; i += 30) {
      const chunk = addresses.slice(i, i + 30).map(encodeURIComponent).join(",");
      const raw = await this.fetchJson(
        "onchain", `/simple/networks/solana/token_price/${chunk}`, query,
        { allowNotFound: true },
      );
      if (raw !== null) {
        for (const [address, entry] of parseBatchTokenPrices(raw)) {
          prices.set(address, entry);
        }
      }
    }
    return prices;
  }

  async getSolPriceUsd(): Promise<number | null> {
    const query = new URLSearchParams({
      ids: "solana",
      vs_currencies: "usd",
    });
    const raw = await this.fetchJson("market", "/simple/price", query);
    if (!raw) {
      return null;
    }
    const parsed = RawSimplePriceResponseSchema.parse(raw);
    const usd = parsed.solana?.usd;
    return typeof usd === "number" && Number.isFinite(usd) ? usd : null;
  }

  async fetchSolanaDexes(): Promise<Array<{ id: string; name: string }>> {
    const query = new URLSearchParams({ page: "1" });
    const raw = await this.fetchJson("onchain", "/networks/solana/dexes", query);
    const parsed = RawDexesResponseSchema.parse(raw);
    return parseDexesResponse(parsed);
  }

  async fetchDexPools(
    dexId: string,
    page = 1,
  ): Promise<RawPoolListResponse> {
    const query = new URLSearchParams({
      include: "base_token,quote_token,dex",
      page: String(page),
    });
    const raw = await this.fetchJson(
      "onchain",
      `/networks/solana/dexes/${encodeURIComponent(dexId)}/pools`,
      query,
    );
    return RawPoolListResponseSchema.parse(raw);
  }

  async fetchNewSolanaPools(page = 1): Promise<RawPoolListResponse> {
    const query = new URLSearchParams({
      include: "base_token,quote_token,dex",
      page: String(page),
    });
    const raw = await this.fetchJson(
      "onchain",
      "/networks/solana/new_pools",
      query,
    );
    return RawPoolListResponseSchema.parse(raw);
  }

  async fetchMegafilterPools(
    params: MegafilterPoolsParams = {},
  ): Promise<RawPoolListResponse | null> {
    if (this.currentTier !== "analyst") {
      return null;
    }

    const query = new URLSearchParams({
      networks: "solana",
      include: "base_token,quote_token,dex",
    });
    if (params.dexes && params.dexes.length > 0) {
      query.set("dexes", params.dexes.join(","));
    }
    if (params.page !== undefined) {
      query.set("page", String(params.page));
    }
    if (params.sort) {
      query.set("sort", params.sort);
    }
    if (params.poolCreatedHourMin !== undefined) {
      query.set("pool_created_hour_min", String(params.poolCreatedHourMin));
    }
    if (params.poolCreatedHourMax !== undefined) {
      query.set("pool_created_hour_max", String(params.poolCreatedHourMax));
    }
    if (params.reserveInUsdMin !== undefined) {
      query.set("reserve_in_usd_min", String(params.reserveInUsdMin));
    }

    try {
      const raw = await this.fetchJson("onchain", "/pools/megafilter", query);
      if (!raw) {
        return null;
      }
      return RawPoolListResponseSchema.parse(raw);
    } catch (err) {
      if (
        err instanceof CoinGeckoClientError &&
        (err.status === 401 ||
          err.status === 403 ||
          err.errorCode === 10002 ||
          err.errorCode === 10005)
      ) {
        this.onWarn(
          `Megafilter endpoint gated on current key (${err.status}); skipping megafilter sweep.`,
        );
        return null;
      }
      throw err;
    }
  }

  async fetchPoolOhlcv(
    poolAddress: string,
    timeframe: "day" | "hour",
    limit = 100,
  ): Promise<OhlcvCandle[]> {
    const query = new URLSearchParams({
      aggregate: "1",
      limit: String(limit),
      currency: "usd",
      token: "base",
    });
    const raw = await this.fetchJson(
      "onchain",
      `/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}`,
      query,
      { allowNotFound: true },
    );
    if (!raw) {
      return [];
    }
    const parsed = RawOhlcvResponseSchema.parse(raw);
    return parseOhlcvResponse(parsed);
  }

  async fetchPoolTrades(
    poolAddress: string,
    options: { minVolumeUsd?: number } = {},
  ): Promise<PoolTradeEntry[]> {
    const query = new URLSearchParams();
    if (options.minVolumeUsd !== undefined && options.minVolumeUsd > 0) {
      query.set("trade_volume_in_usd_greater_than", String(options.minVolumeUsd));
    }
    const raw = await this.fetchJson(
      "onchain",
      `/networks/solana/pools/${encodeURIComponent(poolAddress)}/trades`,
      query.size > 0 ? query : undefined,
      { allowNotFound: true },
    );
    if (!raw) {
      return [];
    }
    return parsePoolTrades(raw);
  }

  async fetchTokenInfo(
    tokenAddress: string,
  ): Promise<TokenSecurityAndHolders | null> {
    const raw = await this.fetchJson(
      "onchain",
      `/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/info`,
      undefined,
      { allowNotFound: true },
    );
    if (!raw) {
      return null;
    }
    const parsed = RawTokenInfoResponseSchema.parse(raw);
    return parseTokenInfoResponse(parsed, null);
  }

  async fetchTopHolders(
    tokenAddress: string,
    limit = 40,
  ): Promise<TopHolderEntry[] | null> {
    if (this.currentTier !== "analyst") {
      return null;
    }

    const clampedLimit = Math.min(Math.max(1, Math.trunc(limit)), 40);
    const query = new URLSearchParams({
      holders: String(clampedLimit),
      include_pnl_details: "true",
    });

    try {
      const raw = await this.fetchJson(
        "onchain",
        `/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/top_holders`,
        query,
        { allowNotFound: true, analystOnly: true },
      );
      if (!raw) {
        return null;
      }
      const parsed = RawTopHoldersResponseSchema.parse(raw);
      return parseTopHoldersResponse(parsed);
    } catch (err) {
      if (
        err instanceof CoinGeckoClientError &&
        (err.status === 401 ||
          err.status === 403 ||
          err.errorCode === 10002 ||
          err.errorCode === 10005)
      ) {
        this.onWarn(
          `Top holders endpoint gated on current key (${err.status}); falling back to aggregate holder buckets.`,
        );
        return null;
      }
      throw err;
    }
  }
}

export function createCoinGeckoClient(
  options: CoinGeckoClientOptions = {},
): CoinGeckoClient {
  return new CoinGeckoClient(options);
}
