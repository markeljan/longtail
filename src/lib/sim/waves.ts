import { LAUNCHPAD_BY_SLUG, type LaunchpadSlug } from "../contracts";
import {
  buildTrenchDaySummary,
  type TrenchToken,
  type TrenchVerdict,
} from "../scoring/trench";
import {
  ARENA_GROUND_BOTTOM_Y,
  ARENA_GROUND_TOP_Y,
  DAY_MINUTES,
  type SimFieldToken,
  type SimSectorId,
  type SimSectorSummary,
} from "./contracts";

/**
 * Sectors up to this size run every real Solana token 1-to-1 on the field.
 * Above this threshold, visual units are sampled deterministically to keep
 * rendering crisp while preserving 100% of survivors and real sector counts.
 */
export const FULL_FIDELITY_TOKEN_LIMIT = 280;
export const MAX_VISUAL_UNITS = 160;

export function hashStringToUnit(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function formatClockMinute(minute: number): string {
  const safe = Number.isFinite(minute) ? minute : 0;
  const clamped = Math.max(0, Math.min(DAY_MINUTES, Math.floor(safe)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function filterSectorTokens(
  allTokens: readonly TrenchToken[],
  sectorId: SimSectorId,
): TrenchToken[] {
  if (sectorId === "all") return [...allTokens];
  return allTokens.filter((t) => t.launchpadSlug === sectorId);
}

export function getSectorLabel(sectorId: SimSectorId): string {
  if (sectorId === "all") return "All Solana Trenches";
  return LAUNCHPAD_BY_SLUG[sectorId as LaunchpadSlug]?.name ?? sectorId;
}

export function buildSectorSummaries(
  allTokens: readonly TrenchToken[],
): SimSectorSummary[] {
  const makeSummary = (
    id: SimSectorId,
    label: string,
    shortLabel: string,
    tokens: readonly TrenchToken[],
  ): SimSectorSummary => {
    const s = buildTrenchDaySummary(tokens, { scopeLabel: label });
    return {
      id,
      label,
      shortLabel,
      totalTokens: s.totalTokens,
      survivorsCount: s.counts.survivor,
      rugsCount: s.counts.rug,
      copycatsCount: s.counts.copycat,
      deadCount: s.counts.dead,
      zombiesCount: s.counts.zombie,
      survivalRatePct: s.survivalRatePct,
    };
  };

  const summaries: SimSectorSummary[] = [
    makeSummary("all", "All Solana Trenches", "All Trenches", allTokens),
  ];

  const bySlug = new Map<LaunchpadSlug, TrenchToken[]>();
  for (const t of allTokens) {
    const arr = bySlug.get(t.launchpadSlug);
    if (arr) arr.push(t);
    else bySlug.set(t.launchpadSlug, [t]);
  }

  const sectorSummaries: SimSectorSummary[] = [];
  for (const [slug, group] of bySlug.entries()) {
    const lp = LAUNCHPAD_BY_SLUG[slug];
    sectorSummaries.push(
      makeSummary(slug, lp?.name ?? slug, lp?.shortName ?? slug, group),
    );
  }

  sectorSummaries.sort((a, b) => {
    if (b.totalTokens !== a.totalTokens) return b.totalTokens - a.totalTokens;
    if (b.survivalRatePct !== a.survivalRatePct) {
      return b.survivalRatePct - a.survivalRatePct;
    }
    return a.id.localeCompare(b.id);
  });

  summaries.push(...sectorSummaries);
  return summaries;
}

function compareChronological(a: TrenchToken, b: TrenchToken): number {
  if (a.minuteOfDayUtc !== b.minuteOfDayUtc) {
    return a.minuteOfDayUtc - b.minuteOfDayUtc;
  }
  if (b.volume24hUsd !== a.volume24hUsd) {
    return b.volume24hUsd - a.volume24hUsd;
  }
  return a.tokenAddress.localeCompare(b.tokenAddress);
}

/**
 * Selects which real TrenchTokens render on the 24-hour battlefield.
 * - `<= 280` tokens: every single token runs 1-to-1.
 * - `> 280` tokens: deterministically samples down to `MAX_VISUAL_UNITS`
 *   (or `survivors.length` if higher) while ALWAYS keeping 100% of survivors,
 *   prioritizing top rugs by volume and top copycat clones, and evenly
 *   sampling across all 24 UTC hours.
 */
export function selectVisualSectorTokens(
  sectorTokens: readonly TrenchToken[],
): TrenchToken[] {
  if (sectorTokens.length <= FULL_FIDELITY_TOKEN_LIMIT) {
    return [...sectorTokens].sort(compareChronological);
  }

  const selected = new Map<string, TrenchToken>();

  // 1. Always keep 100% of real survivors.
  for (const token of sectorTokens) {
    if (token.verdict === "survivor") {
      selected.set(token.tokenAddress, token);
    }
  }

  const targetCount = Math.max(MAX_VISUAL_UNITS, selected.size);
  let remainingBudget = targetCount - selected.size;

  if (remainingBudget > 0) {
    // 2. Top rugs by 24h volume (up to 40% of remaining budget).
    const rugBudget = Math.floor(remainingBudget * 0.4);
    const rugs = sectorTokens
      .filter((t) => t.verdict === "rug" && !selected.has(t.tokenAddress))
      .sort(
        (a, b) =>
          b.volume24hUsd - a.volume24hUsd ||
          a.score - b.score ||
          a.tokenAddress.localeCompare(b.tokenAddress),
      );
    for (let i = 0; i < Math.min(rugBudget, rugs.length); i += 1) {
      selected.set(rugs[i].tokenAddress, rugs[i]);
    }
    remainingBudget = targetCount - selected.size;
  }

  if (remainingBudget > 0) {
    // 3. Top copycat clones by swarm size & volume (up to 35% of remaining budget).
    const copyBudget = Math.floor(remainingBudget * 0.35);
    const copycats = sectorTokens
      .filter((t) => t.verdict === "copycat" && !selected.has(t.tokenAddress))
      .sort(
        (a, b) =>
          (b.copyCluster?.clusterSize ?? 0) - (a.copyCluster?.clusterSize ?? 0) ||
          b.volume24hUsd - a.volume24hUsd ||
          a.tokenAddress.localeCompare(b.tokenAddress),
      );
    for (let i = 0; i < Math.min(copyBudget, copycats.length); i += 1) {
      selected.set(copycats[i].tokenAddress, copycats[i]);
    }
    remainingBudget = targetCount - selected.size;
  }

  if (remainingBudget > 0) {
    // 4. Evenly sample remaining slots across all 24 UTC hours round-robin.
    const hourlyQueues: TrenchToken[][] = Array.from({ length: 24 }, () => []);
    const remaining = sectorTokens
      .filter((t) => !selected.has(t.tokenAddress))
      .sort(compareChronological);

    for (const token of remaining) {
      const h = clamp(Math.floor(token.hourUtc), 0, 23);
      hourlyQueues[h].push(token);
    }

    let progressed = true;
    while (remainingBudget > 0 && progressed) {
      progressed = false;
      for (let h = 0; h < 24 && remainingBudget > 0; h += 1) {
        const next = hourlyQueues[h].shift();
        if (next) {
          selected.set(next.tokenAddress, next);
          remainingBudget -= 1;
          progressed = true;
        }
      }
    }
  }

  return [...selected.values()].sort(compareChronological);
}

export function computeUnitBaseY(token: TrenchToken, index: number): number {
  const h = hashStringToUnit(`${token.tokenAddress}:laneY`);
  const laneSlot = ((index * 7) % 11) / 10; // deterministic vertical spread
  const blend = h * 0.65 + laneSlot * 0.35;
  if (token.verdict === "survivor") {
    // Survivors emerge across the upper-to-mid field so steering to the
    // Extraction Gate (y = 0.45) feels natural and readable.
    return round3(clamp(0.42 + blend * 0.32, ARENA_GROUND_TOP_Y + 0.02, 0.78));
  }
  return round3(
    clamp(0.42 + blend * 0.44, ARENA_GROUND_TOP_Y + 0.02, ARENA_GROUND_BOTTOM_Y - 0.02),
  );
}

function computeUnitStats(token: TrenchToken): {
  speed: number;
  scale: number;
  maxHp: number;
} {
  const hSpeed = hashStringToUnit(`${token.tokenAddress}:speed`);
  const hHp = hashStringToUnit(`${token.tokenAddress}:hp`);
  const volTier = clamp(
    Math.log10(Math.max(1, token.volume24hUsd + token.reserveUsd + 1)) / 7,
    0,
    1,
  );
  const rugVolTier = clamp(
    Math.log10(Math.max(1, token.volume24hUsd + 1)) / 6.5,
    0,
    1,
  );

  switch (token.verdict) {
    case "rug":
      return {
        speed: round3(0.12 + hSpeed * 0.04),
        scale: round3(1.05 + rugVolTier * 0.33),
        maxHp: token.volume24hUsd >= 50_000 || hHp >= 0.55 ? 3 : 2,
      };
    case "copycat":
      return {
        speed: round3(0.09 + hSpeed * 0.03),
        scale: round3(0.92 + volTier * 0.22),
        maxHp: (token.copyCluster?.clusterSize ?? 0) >= 3 || hHp >= 0.5 ? 2 : 1,
      };
    case "dead":
      return {
        speed: round3(0.055 + hSpeed * 0.025),
        scale: round3(0.86 + volTier * 0.18),
        maxHp: 1,
      };
    case "zombie":
      return {
        speed: round3(0.045 + hSpeed * 0.023),
        scale: round3(0.88 + volTier * 0.18),
        maxHp: token.reserveUsd >= 2_500 || hHp >= 0.55 ? 2 : 1,
      };
    case "survivor":
      return {
        speed: round3(0.11 + hSpeed * 0.03),
        scale: round3(0.96 + volTier * 0.24),
        maxHp: 3,
      };
  }
}

export function getPreSpawnCount(unitCount: number): number {
  if (unitCount <= 0) return 0;
  if (unitCount <= 4) return unitCount;
  if (unitCount >= 60) return 6;
  if (unitCount >= 12) return 5;
  return 4;
}

export function computeUnitInitialStridePhase(tokenAddress: string): number {
  return round3(hashStringToUnit(`${tokenAddress}:stride`) * Math.PI * 2);
}

export function getPreSpawnX(index: number, preSpawnCount: number, seed: string): number {
  if (preSpawnCount <= 1) return 0.84;
  const base = 0.74 + (index / (preSpawnCount - 1)) * 0.2;
  const jitter = (hashStringToUnit(`${seed}:preX`) - 0.5) * 0.025;
  return round3(clamp(base + jitter, 0.72, 0.96));
}

/**
 * Computes the honest initial UTC clock minute so the replay opens right when
 * the first 4–6 real launches have entered (never spawning tokens ahead of
 * their actual `poolCreatedAt` UTC minute!).
 */
export function getInitialStartMinute(units: readonly SimFieldToken[]): number {
  if (units.length === 0) return 0;
  const preSpawnCount = getPreSpawnCount(units.length);
  const idx = Math.min(preSpawnCount - 1, units.length - 1);
  return clamp(units[idx].spawnMinuteOfDay, 0, 1439);
}

/**
 * Builds the deterministic 24-hour field schedule for the active sector.
 * - Preserves every token's exact real `token.hourUtc` & `token.minuteOfDayUtc`
 *   so no token ever spawns earlier than its true UTC launch minute.
 * - Marks units launched at or before `initialStartMinute` as active on first
 *   paint (`x = 0.72..0.96`) so the battlefield is immediately alive.
 */
export function scheduleFieldTokens(
  sectorTokens: readonly TrenchToken[],
): SimFieldToken[] {
  const chosen = selectVisualSectorTokens(sectorTokens);
  if (chosen.length === 0) return [];

  const preSpawnCount = getPreSpawnCount(chosen.length);
  const startMinute = clamp(
    Math.floor(chosen[Math.min(preSpawnCount - 1, chosen.length - 1)].minuteOfDayUtc),
    0,
    1439,
  );

  const initialActiveCount = chosen.filter(
    (t) => clamp(Math.floor(t.minuteOfDayUtc), 0, 1439) <= startMinute,
  ).length;
  let initialActiveIdx = 0;

  return chosen.map((token, index) => {
    const spawnMinuteOfDay = clamp(Math.floor(token.minuteOfDayUtc), 0, 1439);
    const stats = computeUnitStats(token);
    const isInitialActive = spawnMinuteOfDay <= startMinute;
    const x = isInitialActive
      ? getPreSpawnX(
          initialActiveIdx++,
          Math.max(1, initialActiveCount),
          token.tokenAddress,
        )
      : 1.03;
    const y = computeUnitBaseY(token, index);
    const stridePhase = computeUnitInitialStridePhase(token.tokenAddress);

    return {
      id: `unit_${index + 1}_${token.tokenAddress.slice(0, 8)}`,
      token,
      verdict: token.verdict,
      x,
      y,
      speed: stats.speed,
      scale: stats.scale,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      stridePhase,
      hitFlashMs: 0,
      state: "advancing",
      fadeMs: 0,
      spawnMinuteOfDay,
      spawned: isInitialActive,
    };
  });
}

export function createZeroVerdictCounts(): Record<TrenchVerdict, number> {
  return {
    survivor: 0,
    rug: 0,
    copycat: 0,
    dead: 0,
    zombie: 0,
  };
}
