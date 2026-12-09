import { expect, mock, spyOn, test } from "bun:test";
import activePnl from "../../fixtures/coingecko/cg-wallet-active-pnl.json";

mock.module("server-only", () => ({}));

const { fetchX4o2TraderIdentity, fetchX4o2LeaderboardWallets, isX4o2Configured } =
  await import("@/lib/x4o2/client");

test("x4o2 skips HTTP calls when no key is configured", async () => {
  const savedKey = process.env.X4O2_API_KEY;
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 402 }));
  delete process.env.X4O2_API_KEY;
  try {
    expect(isX4o2Configured()).toBe(false);
    expect(await fetchX4o2TraderIdentity(activePnl.data.id)).toBeNull();
    expect(await fetchX4o2LeaderboardWallets("daily")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    if (savedKey !== undefined) process.env.X4O2_API_KEY = savedKey;
    fetch.mockRestore();
  }
});

test("an x4o2 HTTP 402 returns null and trips the 10-minute breaker", async () => {
  const savedKey = process.env.X4O2_API_KEY;
  const testKey = crypto.randomUUID();
  process.env.X4O2_API_KEY = testKey;
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 402 }));
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now);
  try {
    expect(isX4o2Configured()).toBe(true);
    expect(await fetchX4o2TraderIdentity(activePnl.data.id)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(String(url)).toBe(`https://pump.x4o2.com/v1/user/${activePnl.data.id}`);
    expect(new Headers(options?.headers).get("authorization")?.endsWith(testKey)).toBe(true);
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(options?.redirect).toBe("error");

    clock.mockReturnValue(now + 599_999);
    expect(await fetchX4o2LeaderboardWallets("daily")).toEqual([]);
    expect(await fetchX4o2TraderIdentity(activePnl.data.id)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(now + 600_000);
    expect(await fetchX4o2LeaderboardWallets("weekly")).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[1][0])).toBe("https://fomo.x4o2.com/v1/leaderboard?period=7d");
  } finally {
    clock.mockRestore();
    fetch.mockRestore();
    if (savedKey === undefined) delete process.env.X4O2_API_KEY;
    else process.env.X4O2_API_KEY = savedKey;
  }
});
