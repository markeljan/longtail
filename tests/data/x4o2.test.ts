import { expect, mock, spyOn, test } from "bun:test";
import activePnl from "../../fixtures/coingecko/cg-wallet-active-pnl.json";
import fomoLbFixture from "../../fixtures/x4o2/fomo-leaderboard-7d.json";
import fomoProfileFixture from "../../fixtures/x4o2/fomo-profile-kv4rl.json";
import pumpLbFixture from "../../fixtures/x4o2/pump-leaderboard-weekly.json";
import pumpUsersFixture from "../../fixtures/x4o2/pump-users-batch.json";

mock.module("server-only", () => ({}));

const {
  fetchX4o2TraderIdentity,
  fetchX4o2LeaderboardWallets,
  fetchX4o2PumpLeaderboard,
  fetchX4o2PumpUsersBatch,
  resolveX4o2FomoHandle,
  resetX4o2CachesForTests,
  isX4o2Configured,
} = await import("@/lib/x4o2/client");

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
    resetX4o2CachesForTests();
  }
});

test("parses real recorded x4o2 FOMO & pump.fun leaderboard, batch users, and handle profile fixtures", async () => {
  resetX4o2CachesForTests();
  const savedKey = process.env.X4O2_API_KEY;
  process.env.X4O2_API_KEY = "x4o2_fixture_test_key";
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("fomo.x4o2.com/v1/leaderboard")) {
          return new Response(JSON.stringify(fomoLbFixture), { status: 200 });
        }
        if (url.includes("fomo.x4o2.com/v1/profile/kv4rl")) {
          return new Response(JSON.stringify(fomoProfileFixture), { status: 200 });
        }
        if (url.includes("pump.x4o2.com/v1/leaderboard")) {
          return new Response(JSON.stringify(pumpLbFixture), { status: 200 });
        }
        if (url.includes("pump.x4o2.com/v1/users")) {
          return new Response(JSON.stringify(pumpUsersFixture), { status: 200 });
        }
        return new Response("{}", { status: 404 });
      },
      { preconnect: globalThis.fetch.preconnect },
    ),
  );
  try {
    const fomo = await fetchX4o2LeaderboardWallets("weekly");
    expect(fomo.length).toBe(5);
    expect(fomo[0]?.handle).toBe("kv4rl");
    expect(fomo[0]?.source).toBe("fomo");

    const resolved = await resolveX4o2FomoHandle("@kv4rl");
    expect(resolved?.walletAddress).toBe("CNhr7y14KEqZmXCoa9aD9Vnj1wCMuzfgCq72qMzE2DmY");
    expect(resolved?.handle).toBe("kv4rl");

    const pumpBoard = await fetchX4o2PumpLeaderboard("weekly", 5);
    expect(pumpBoard.length).toBe(5);
    expect(pumpBoard[0]?.walletAddress).toBe("9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU");
    expect(pumpBoard[0]?.identity?.handle).toBe("Aurelius");
    expect(pumpBoard[0]?.identity?.rank).toBe(1);

    const batch = await fetchX4o2PumpUsersBatch([
      "9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU",
    ]);
    expect(batch.get("9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU")?.handle).toBe("Aurelius");
  } finally {
    fetch.mockRestore();
    resetX4o2CachesForTests();
    if (savedKey === undefined) delete process.env.X4O2_API_KEY;
    else process.env.X4O2_API_KEY = savedKey;
  }
});
