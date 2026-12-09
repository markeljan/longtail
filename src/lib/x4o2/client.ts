import "server-only";
import { z } from "zod";
import {
  isValidSolanaAddress,
  type WrappedPeriod,
  type X4o2TraderIdentity,
} from "../contracts";

const PUMP_BASE = "https://pump.x4o2.com";
const FOMO_BASE = "https://fomo.x4o2.com";
const UNAVAILABLE_MS = 10 * 60 * 1_000;
const MEMORY_CACHE_TTL_MS = 15 * 60 * 1_000;

const addressSchema = z.string().trim().refine(isValidSolanaAddress);
const handleSchema = z.string().trim().min(1);

const pumpProfileSchema = z.object({
  address: addressSchema,
  canonical_svm_wallet: addressSchema.nullish(),
  username: handleSchema,
  x_username: z.string().trim().min(1).nullish(),
  profile_image: z.unknown(),
  followers: z.unknown(),
  bio: z.string().nullish(),
});

const fomoTraderSchema = z.object({
  address: addressSchema,
  userHandle: handleSchema,
  profilePictureLink: z.unknown().optional(),
  coverPhotoLink: z.unknown().optional(),
  description: z.string().nullish(),
  rank: z.unknown().optional(),
  followers: z.unknown().optional(),
  twitter: z.unknown().optional(),
});

const pumpLeaderboardEntrySchema = z.object({
  rank: z.number(),
  walletAddress: addressSchema,
  pnlUsd: z.number().nullish(),
  realizedPnlUsd: z.number().nullish(),
  unrealizedPnlUsd: z.number().nullish(),
  topPositions: z
    .array(
      z.object({
        mint: z.string().optional(),
        symbol: z.string().optional(),
        name: z.string().optional(),
      }),
    )
    .optional(),
});

const pumpResponseSchema = z.object({ data: z.object({ user: z.unknown() }) });
const pumpUsersBatchResponseSchema = z.object({
  data: z.object({ users: z.array(z.unknown()) }),
});
const pumpLeaderboardResponseSchema = z.object({
  data: z.object({
    leaderboard: z.object({ entries: z.array(z.unknown()) }),
  }),
});
const fomoResponseSchema = z.object({
  data: z.object({ leaderboard: z.array(z.unknown()) }),
});
const fomoProfileResponseSchema = z.object({
  data: z.object({
    profile: z.unknown(),
    rank: z
      .object({
        "7d": z.object({ rank: z.unknown().optional() }).optional(),
        all: z.object({ rank: z.unknown().optional() }).optional(),
      })
      .nullish(),
  }),
});

const fomoPeriodQuery: Record<WrappedPeriod, string> = {
  daily: "24h",
  weekly: "7d",
  monthly: "30d",
};

export interface X4o2PumpLeaderboardItem {
  rank: number;
  walletAddress: string;
  pnlUsd: number | null;
  realizedPnlUsd: number | null;
  unrealizedPnlUsd: number | null;
  topSymbol: string | null;
  topMint: string | null;
  identity: X4o2TraderIdentity | null;
}

let unavailableUntilMs = 0;

const fomoLbCache = new Map<
  WrappedPeriod,
  { items: X4o2TraderIdentity[]; fetchedAtMs: number }
>();
const pumpLbCache = new Map<
  WrappedPeriod,
  { items: X4o2PumpLeaderboardItem[]; fetchedAtMs: number }
>();
const identityCache = new Map<
  string,
  { identity: X4o2TraderIdentity | null; fetchedAtMs: number }
>();

export function isX4o2Configured(): boolean {
  return Boolean(process.env.X4O2_API_KEY?.trim());
}

export function resetX4o2CachesForTests(): void {
  unavailableUntilMs = 0;
  fomoLbCache.clear();
  pumpLbCache.clear();
  identityCache.clear();
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = URL.parse(value);
  return url?.protocol === "https:" && !url.username && !url.password
    ? url.href
    : null;
}

function nullableCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function parsePumpIdentity(rawUser: unknown): X4o2TraderIdentity | null {
  const profile = pumpProfileSchema.safeParse(rawUser);
  if (!profile.success) return null;
  const user = profile.data;
  const wallet = user.canonical_svm_wallet ?? user.address;
  return {
    walletAddress: wallet,
    handle: user.username,
    avatarUrl: httpsUrl(user.profile_image),
    source: "pump",
    rank: null,
    thesis: user.x_username ? `X: @${user.x_username.replace(/^@/, "")}` : null,
    followersCount: nullableCount(user.followers),
    profileUrl: `https://pump.fun/profile/${wallet}`,
    bannerUrl: null,
    bio: user.bio?.trim() || null,
  };
}

function parseFomoIdentity(rawEntry: unknown): X4o2TraderIdentity | null {
  const parsed = fomoTraderSchema.safeParse(rawEntry);
  if (!parsed.success) return null;
  const trader = parsed.data;
  return {
    walletAddress: trader.address,
    handle: trader.userHandle,
    avatarUrl: httpsUrl(trader.profilePictureLink),
    source: "fomo",
    rank: nullableCount(trader.rank),
    thesis: null,
    followersCount: nullableCount(trader.followers),
    profileUrl: httpsUrl(trader.twitter),
    bannerUrl: httpsUrl(trader.coverPhotoLink),
    bio: trader.description?.trim() || null,
  };
}

async function fetchEnrichment(
  base: typeof PUMP_BASE | typeof FOMO_BASE,
  path: string,
): Promise<unknown> {
  const key = process.env.X4O2_API_KEY?.trim();
  if (!key || Date.now() < unavailableUntilMs) return null;

  try {
    const response = await fetch(`${base}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(4_000),
      redirect: "error",
    });
    if ([401, 402, 429].includes(response.status) || response.status >= 500) {
      unavailableUntilMs = Date.now() + UNAVAILABLE_MS;
    }
    return response.ok ? await response.json() : null;
  } catch {
    unavailableUntilMs = Date.now() + UNAVAILABLE_MS;
    return null;
  }
}

export async function fetchX4o2LeaderboardWallets(
  period: WrappedPeriod,
): Promise<X4o2TraderIdentity[]> {
  if (!isX4o2Configured()) return [];
  const cached = fomoLbCache.get(period);
  if (cached && Date.now() - cached.fetchedAtMs < MEMORY_CACHE_TTL_MS) {
    return cached.items;
  }
  const raw = await fetchEnrichment(
    FOMO_BASE,
    `/v1/leaderboard?period=${fomoPeriodQuery[period]}`,
  );
  const envelope = fomoResponseSchema.safeParse(raw);
  if (!envelope.success) return [];

  const identities = new Map<string, X4o2TraderIdentity>();
  for (const row of envelope.data.data.leaderboard) {
    const id = parseFomoIdentity(row);
    if (!id || identities.has(id.walletAddress)) continue;
    identities.set(id.walletAddress, id);
    identityCache.set(id.walletAddress, {
      identity: id,
      fetchedAtMs: Date.now(),
    });
  }
  const items = [...identities.values()];
  fomoLbCache.set(period, { items, fetchedAtMs: Date.now() });
  return items;
}

export async function fetchX4o2PumpUsersBatch(
  wallets: readonly string[],
): Promise<Map<string, X4o2TraderIdentity>> {
  const result = new Map<string, X4o2TraderIdentity>();
  if (!isX4o2Configured() || wallets.length === 0) return result;

  const unique = [
    ...new Set(wallets.map((w) => w.trim()).filter(isValidSolanaAddress)),
  ];
  const uncached: string[] = [];
  const now = Date.now();
  for (const addr of unique) {
    const hit = identityCache.get(addr);
    if (hit && now - hit.fetchedAtMs < MEMORY_CACHE_TTL_MS) {
      if (hit.identity) result.set(addr, hit.identity);
    } else {
      uncached.push(addr);
    }
  }

  // Pump /v1/users accepts up to 100 wallets per single call
  for (let i = 0; i < uncached.length; i += 100) {
    const chunk = uncached.slice(i, i + 100);
    const raw = await fetchEnrichment(
      PUMP_BASE,
      `/v1/users?wallets=${chunk.map(encodeURIComponent).join(",")}`,
    );
    const envelope = pumpUsersBatchResponseSchema.safeParse(raw);
    const found = new Set<string>();
    if (envelope.success) {
      for (const row of envelope.data.data.users) {
        const id = parsePumpIdentity(row);
        if (!id) continue;
        found.add(id.walletAddress);
        result.set(id.walletAddress, id);
        identityCache.set(id.walletAddress, {
          identity: id,
          fetchedAtMs: Date.now(),
        });
      }
    }
    for (const addr of chunk) {
      if (!found.has(addr)) {
        identityCache.set(addr, { identity: null, fetchedAtMs: Date.now() });
      }
    }
  }
  return result;
}

export async function fetchX4o2PumpLeaderboard(
  period: WrappedPeriod,
  limit = 10,
): Promise<X4o2PumpLeaderboardItem[]> {
  if (!isX4o2Configured()) return [];
  const cached = pumpLbCache.get(period);
  if (cached && Date.now() - cached.fetchedAtMs < MEMORY_CACHE_TTL_MS) {
    return cached.items.slice(0, limit);
  }
  const raw = await fetchEnrichment(
    PUMP_BASE,
    `/v1/leaderboard?period=${period}`,
  );
  const envelope = pumpLeaderboardResponseSchema.safeParse(raw);
  if (!envelope.success) return [];

  const parsedEntries: Array<z.infer<typeof pumpLeaderboardEntrySchema>> = [];
  for (const row of envelope.data.data.leaderboard.entries) {
    const p = pumpLeaderboardEntrySchema.safeParse(row);
    if (p.success) parsedEntries.push(p.data);
    if (parsedEntries.length >= 20) break;
  }

  const batchMap = await fetchX4o2PumpUsersBatch(
    parsedEntries.map((e) => e.walletAddress),
  );

  const items: X4o2PumpLeaderboardItem[] = parsedEntries.map((e) => {
    const topPos = e.topPositions?.[0];
    const baseIdentity = batchMap.get(e.walletAddress) ?? null;
    const identity = baseIdentity
      ? { ...baseIdentity, rank: e.rank }
      : null;
    if (identity) {
      identityCache.set(e.walletAddress, {
        identity,
        fetchedAtMs: Date.now(),
      });
    }
    return {
      rank: e.rank,
      walletAddress: e.walletAddress,
      pnlUsd: e.pnlUsd ?? null,
      realizedPnlUsd: e.realizedPnlUsd ?? null,
      unrealizedPnlUsd: e.unrealizedPnlUsd ?? null,
      topSymbol: topPos?.symbol ?? null,
      topMint: topPos?.mint ?? null,
      identity,
    };
  });

  pumpLbCache.set(period, { items, fetchedAtMs: Date.now() });
  return items.slice(0, limit);
}

export async function resolveX4o2FomoHandle(
  rawHandle: string,
): Promise<X4o2TraderIdentity | null> {
  if (!isX4o2Configured()) return null;
  const cleaned = rawHandle.trim().replace(/^@+/, "");
  if (!/^[a-zA-Z0-9_.-]{2,32}$/.test(cleaned)) return null;
  const raw = await fetchEnrichment(
    FOMO_BASE,
    `/v1/profile/${encodeURIComponent(cleaned)}?include=rank`,
  );
  const envelope = fomoProfileResponseSchema.safeParse(raw);
  if (!envelope.success) return null;
  const base = parseFomoIdentity(envelope.data.data.profile);
  const rankFromProfile =
    nullableCount(envelope.data.data.rank?.["7d"]?.rank) ??
    nullableCount(envelope.data.data.rank?.all?.rank);
  const id = base ? { ...base, rank: base.rank ?? rankFromProfile } : null;
  if (id) {
    identityCache.set(id.walletAddress, {
      identity: id,
      fetchedAtMs: Date.now(),
    });
  }
  return id;
}

export async function fetchX4o2TraderIdentity(
  walletAddress: string,
): Promise<X4o2TraderIdentity | null> {
  if (!isX4o2Configured() || !isValidSolanaAddress(walletAddress)) return null;
  const address = walletAddress.trim();
  const cached = identityCache.get(address);
  if (cached && Date.now() - cached.fetchedAtMs < MEMORY_CACHE_TTL_MS) {
    return cached.identity;
  }

  const raw = await fetchEnrichment(
    PUMP_BASE,
    `/v1/user/${encodeURIComponent(address)}`,
  );
  const envelope = pumpResponseSchema.safeParse(raw);
  if (envelope.success) {
    const id = parsePumpIdentity(envelope.data.data.user);
    if (id && id.walletAddress === address) {
      identityCache.set(address, { identity: id, fetchedAtMs: Date.now() });
      return id;
    }
  }

  // Check cached FOMO weekly leaderboard for a matching Solana wallet handle
  const fomoList = await fetchX4o2LeaderboardWallets("weekly");
  const fomoMatch = fomoList.find((item) => item.walletAddress === address) ?? null;
  identityCache.set(address, { identity: fomoMatch, fetchedAtMs: Date.now() });
  return fomoMatch;
}
