import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  CoinGeckoClientError,
  createCoinGeckoClient,
  detectApiTier,
  type FetchLike,
} from "@/lib/coingecko";
import { createSqliteStorage } from "@/lib/storage";

const FIXTURES_DIR = path.resolve(process.cwd(), "fixtures", "coingecko");

function readFixtureText(fileName: string): string {
  return fs.readFileSync(path.join(FIXTURES_DIR, fileName), "utf8");
}

describe("coingecko/client", () => {
  test("detectApiTier infers public, demo, and analyst correctly", () => {
    expect(detectApiTier({})).toBe("public");
    expect(detectApiTier({ COINGECKO_API_KEY: "   " })).toBe("public");
    expect(detectApiTier({ COINGECKO_API_KEY: "CG-test-key" })).toBe("analyst");
    expect(
      detectApiTier({
        COINGECKO_API_KEY: "CG-test-key",
        COINGECKO_API_TIER: "demo",
      }),
    ).toBe("demo");
    expect(
      detectApiTier({
        COINGECKO_API_KEY: "CG-test-key",
        COINGECKO_API_TIER: "public",
      }),
    ).toBe("public");
  });

  test("routes public tier to GeckoTerminal for onchain and CoinGecko for simple/price without auth headers", async () => {
    const seenRequests: Array<{ url: string; headers: Headers }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      seenRequests.push({ url, headers: new Headers(init?.headers) });
      if (url.includes("/simple/price")) {
        return new Response(readFixtureText("cg-public-simple-price.json"), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/dexes/pump-fun/pools")) {
        return new Response(readFixtureText("gt-dex-pump-fun-pools.json"), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const client = createCoinGeckoClient({
      apiKey: "",
      tier: "public",
      fetchImpl: fetchMock,
      minIntervalMs: 0,
      sleepImpl: async () => undefined,
    });

    expect(client.tier).toBe("public");
    expect(client.getDataSourceTag("onchain")).toBe("geckoterminal-public");

    const solPrice = await client.getSolPriceUsd();
    expect(solPrice).toBe(72.23);

    const pools = await client.fetchDexPools("pump-fun", 1);
    expect(pools.data).toHaveLength(20);

    expect(seenRequests[0]?.url).toBe(
      "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd",
    );
    expect(seenRequests[0]?.headers.get("x-cg-pro-api-key")).toBeNull();
    expect(seenRequests[0]?.headers.get("x-cg-demo-api-key")).toBeNull();

    expect(seenRequests[1]?.url).toBe(
      "https://api.geckoterminal.com/api/v2/networks/solana/dexes/pump-fun/pools?include=base_token%2Cquote_token%2Cdex&page=1",
    );

    // Analyst-only methods return null gracefully on public tier without HTTP calls.
    expect(await client.fetchMegafilterPools({ dexes: ["pump-fun"] })).toBeNull();
    expect(
      await client.fetchTopHolders("2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM"),
    ).toBeNull();
    expect(seenRequests).toHaveLength(2);
  });

  test("injects correct headers on analyst & demo tiers and handles 10011 fallback safely", async () => {
    const secretKey = "CG-SECRET-UNIT-TEST-KEY-999";
    const calls: Array<{ url: string; proHeader: string | null; demoHeader: string | null }> = [];
    const warnings: string[] = [];

    const fetchMock: FetchLike = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        proHeader: headers.get("x-cg-pro-api-key"),
        demoHeader: headers.get("x-cg-demo-api-key"),
      });

      if (url.startsWith("https://pro-api.coingecko.com/api/v3/")) {
        return new Response(
          JSON.stringify({
            status: {
              error_code: 10011,
              error_message: "Invalid API Key for Pro host",
            },
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(readFixtureText("cg-public-simple-price.json"), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const client = createCoinGeckoClient({
      apiKey: secretKey,
      fetchImpl: fetchMock,
      minIntervalMs: 0,
      sleepImpl: async () => undefined,
      onWarn: (msg) => warnings.push(msg),
    });

    expect(client.tier).toBe("analyst");
    const price = await client.getSolPriceUsd();
    expect(price).toBe(72.23);
    expect(client.tier).toBe("demo");
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).not.toContain(secretKey);

    expect(calls[0]?.proHeader).toBe(secretKey);
    expect(calls[0]?.demoHeader).toBeNull();
    expect(calls[1]?.url).toStartWith("https://api.coingecko.com/api/v3/");
    expect(calls[1]?.demoHeader).toBe(secretKey);
    expect(calls[1]?.proHeader).toBeNull();
  });

  test("uses SQLite api_cache before making duplicate upstream HTTP requests", async () => {
    const storage = createSqliteStorage(":memory:");
    await storage.init();

    let fetchCount = 0;
    const fetchMock: FetchLike = async () => {
      fetchCount += 1;
      return new Response(readFixtureText("gt-token-info-graduated.json"), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const client = createCoinGeckoClient({
      apiKey: "",
      tier: "public",
      fetchImpl: fetchMock,
      cacheStorage: storage,
      cacheTtlMs: 60_000,
      minIntervalMs: 0,
      sleepImpl: async () => undefined,
    });

    const first = await client.fetchTokenInfo(
      "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM",
    );
    const second = await client.fetchTokenInfo(
      "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM",
    );

    expect(fetchCount).toBe(1);
    expect(first?.holdersCount).toBe(18063);
    expect(second?.holdersCount).toBe(18063);

    await storage.close();
  });

  test("retries 429 with Retry-After backoff and never leaks API key on error", async () => {
    const secretKey = "CG-TOP-SECRET-KEY-DO-NOT-LEAK";
    const sleepDurations: number[] = [];
    let attempt = 0;

    const fetchMock: FetchLike = async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response("Too Many Requests", {
          status: 429,
          headers: { "retry-after": "2" },
        });
      }
      return new Response(readFixtureText("gt-ohlcv-day-graduated.json"), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const client = createCoinGeckoClient({
      apiKey: secretKey,
      tier: "analyst",
      fetchImpl: fetchMock,
      minIntervalMs: 0,
      baseBackoffMs: 100,
      maxRetries: 2,
      randomImpl: () => 0,
      sleepImpl: async (ms) => {
        sleepDurations.push(ms);
      },
    });

    const candles = await client.fetchPoolOhlcv(
      "Fe7bpDYCs74GqiCUF14HwgUMToPKV1d9mDYVX5BTohFr",
      "day",
      90,
    );
    expect(attempt).toBe(2);
    expect(candles).toHaveLength(56);
    expect(sleepDurations).toHaveLength(1);
    expect(sleepDurations[0]).toBeGreaterThanOrEqual(1990);
    expect(sleepDurations[0]).toBeLessThanOrEqual(2000);

    // Now test error message sanitization when retries are exhausted and upstream echoes key.
    const failingClient = createCoinGeckoClient({
      apiKey: secretKey,
      tier: "analyst",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            status: {
              error_code: 10010,
              error_message: `Rejected key ${secretKey}`,
            },
          }),
          { status: 401, headers: { "content-type": "application/json" } },
        ),
      minIntervalMs: 0,
      maxRetries: 0,
      sleepImpl: async () => undefined,
    });

    let caughtError: unknown = null;
    try {
      await failingClient.getSolPriceUsd();
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeInstanceOf(CoinGeckoClientError);
    expect((caughtError as Error).message).not.toContain(secretKey);
    expect((caughtError as Error).message).toContain("[REDACTED]");
  });

  test("executes Analyst megafilter and top_holders endpoints when tier is analyst", async () => {
    const requestedUrls: string[] = [];
    const client = createCoinGeckoClient({
      apiKey: "CG-ANALYST-KEY",
      tier: "analyst",
      minIntervalMs: 0,
      sleepImpl: async () => undefined,
      fetchImpl: async (input) => {
        const url = typeof input === "string" ? input : input.toString();
        requestedUrls.push(url);
        if (url.includes("/pools/megafilter")) {
          return new Response(readFixtureText("gt-dex-pumpswap-pools.json"), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            data: [
              {
                attributes: {
                  rank: 1,
                  address: "Holder1111111111111111111111111111111111111",
                  label: "Whale 1",
                  percentage: "5.2",
                  value_usd: "25000",
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });

    const mega = await client.fetchMegafilterPools({
      dexes: ["pump-fun", "pumpswap"],
      sort: "pool_created_at_desc",
      poolCreatedHourMin: 24,
      poolCreatedHourMax: 168,
    });
    expect(mega?.data).toHaveLength(20);
    expect(requestedUrls[0]).toContain(
      "https://pro-api.coingecko.com/api/v3/onchain/pools/megafilter?",
    );

    const holders = await client.fetchTopHolders(
      "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM",
      40,
    );
    expect(holders).toHaveLength(1);
    expect(holders?.[0]?.rank).toBe(1);
    expect(requestedUrls[1]).toContain(
      "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM/top_holders?holders=40",
    );
  });
});
