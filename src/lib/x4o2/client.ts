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

const addressSchema = z.string().trim().refine(isValidSolanaAddress);
const handleSchema = z.string().trim().min(1);
const pumpProfileSchema = z.object({
  address: addressSchema,
  canonical_svm_wallet: addressSchema.nullish(),
  username: handleSchema,
  profile_image: z.unknown(),
  followers: z.unknown(),
});
const fomoTraderSchema = z.object({
  address: addressSchema,
  userHandle: handleSchema,
  profilePictureLink: z.unknown(),
  rank: z.unknown(),
  followers: z.unknown(),
});
const pumpResponseSchema = z.object({ data: z.object({ user: z.unknown() }) });
const fomoResponseSchema = z.object({ data: z.object({ leaderboard: z.array(z.unknown()) }) });
const periodQuery: Record<WrappedPeriod, string> = { daily: "24h", weekly: "7d", monthly: "30d" };

let unavailableUntilMs = 0;

export function isX4o2Configured(): boolean {
  return Boolean(process.env.X4O2_API_KEY?.trim());
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = URL.parse(value);
  return url?.protocol === "https:" && !url.username && !url.password ? url.href : null;
}

function nullableCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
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
      cache: "no-store",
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

export async function fetchX4o2TraderIdentity(
  walletAddress: string,
): Promise<X4o2TraderIdentity | null> {
  if (!isX4o2Configured() || !isValidSolanaAddress(walletAddress)) return null;
  const address = walletAddress.trim();
  const raw = await fetchEnrichment(PUMP_BASE, `/v1/user/${encodeURIComponent(address)}`);
  const envelope = pumpResponseSchema.safeParse(raw);
  if (!envelope.success) return null;
  const profile = pumpProfileSchema.safeParse(envelope.data.data.user);
  if (!profile.success || (
    profile.data.address !== address && profile.data.canonical_svm_wallet !== address
  )) return null;
  const user = profile.data;
  return {
    walletAddress: address,
    handle: user.username,
    avatarUrl: httpsUrl(user.profile_image),
    source: "pump",
    rank: null,
    thesis: null,
    followersCount: nullableCount(user.followers),
    profileUrl: `https://pump.fun/profile/${address}`,
  };
}

export async function fetchX4o2LeaderboardWallets(
  period: WrappedPeriod,
): Promise<X4o2TraderIdentity[]> {
  if (!isX4o2Configured()) return [];
  const raw = await fetchEnrichment(FOMO_BASE, `/v1/leaderboard?period=${periodQuery[period]}`);
  const envelope = fomoResponseSchema.safeParse(raw);
  if (!envelope.success) return [];

  const identities = new Map<string, X4o2TraderIdentity>();
  for (const row of envelope.data.data.leaderboard) {
    const parsed = fomoTraderSchema.safeParse(row);
    if (!parsed.success || identities.has(parsed.data.address)) continue;
    const trader = parsed.data;
    identities.set(trader.address, {
      walletAddress: trader.address,
      handle: trader.userHandle,
      avatarUrl: httpsUrl(trader.profilePictureLink),
      source: "fomo",
      rank: nullableCount(trader.rank),
      thesis: null,
      followersCount: nullableCount(trader.followers),
      profileUrl: null,
    });
  }
  return [...identities.values()];
}
