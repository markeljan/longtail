import { LAUNCHPAD_BY_SLUG, type LaunchpadSlug } from "../contracts";
import { SCORING_FORMULA_SPEC, computeMedian } from "../scoring";
import type {
  SimSectorId,
  SimSectorSummary,
  SimTokenPayload,
  SimWaveDefinition,
} from "./contracts";

export const MAX_HOSTILES_PER_WAVE = 24;
export const MAX_DEFENDER_SLOTS = 6;
export const ALL_SECTORS_LABEL = "All Solana Perimeter";
export const ALL_SECTORS_SHORT_LABEL = "All Solana";

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Deterministic 32-bit FNV-1a hash for reproducible simulation seeding.
 */
export function hashSeed32(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Deterministic PRNG mapping an arbitrary seed string onto `[0, 1)`.
 * Zero `Math.random()` usage anywhere in the simulation engine.
 */
export function seededUnit(seed: string): number {
  let t = (hashSeed32(seed) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function seededRange(seed: string, min: number, max: number): number {
  if (max <= min) return min;
  return min + seededUnit(seed) * (max - min);
}

export function isDefenderToken(token: SimTokenPayload): boolean {
  return (
    token.outcomeClass === "thriving" || token.outcomeClass === "surviving"
  );
}

export function isHostileToken(token: SimTokenPayload): boolean {
  return token.outcomeClass === "dead" || token.outcomeClass === "zombie";
}

function isSimTokenAlive(token: SimTokenPayload): boolean {
  const { minReserveUsd, minVolume24hUsd, minTx24h } =
    SCORING_FORMULA_SPEC.survivalDefinition;
  const reserve = Number.isFinite(token.reserveUsd) ? token.reserveUsd : 0;
  const volume = Number.isFinite(token.volume24hUsd) ? token.volume24hUsd : 0;
  const txTotal = Number.isFinite(token.txTotal24h) ? token.txTotal24h : 0;
  return (
    reserve >= minReserveUsd &&
    (volume >= minVolume24hUsd || txTotal >= minTx24h)
  );
}

function computeHorizonSurvivalPct(
  tokens: readonly SimTokenPayload[],
  horizonDays: 1 | 7 | 30,
): number | null {
  let eligible = 0;
  let survived = 0;

  for (const token of tokens) {
    if (!Number.isFinite(token.ageDays) || token.ageDays < horizonDays) {
      continue;
    }
    eligible += 1;
    if (isSimTokenAlive(token)) {
      survived += 1;
    }
  }

  if (eligible === 0) return null;
  return roundTo((survived / eligible) * 100, 1);
}

export function resolveSectorLabels(
  sectorId: SimSectorId,
  tokens: readonly SimTokenPayload[],
): { label: string; shortLabel: string } {
  if (sectorId === "all") {
    return {
      label: ALL_SECTORS_LABEL,
      shortLabel: ALL_SECTORS_SHORT_LABEL,
    };
  }

  const lp = LAUNCHPAD_BY_SLUG[sectorId];
  const fallbackName = tokens[0]?.launchpadName ?? sectorId;
  return {
    label: lp?.name ?? fallbackName,
    shortLabel: lp?.shortName ?? fallbackName,
  };
}

function summarizeSectorGroup(
  id: SimSectorId,
  group: readonly SimTokenPayload[],
): SimSectorSummary {
  const { label, shortLabel } = resolveSectorLabels(id, group);
  const totalTokens = group.length;

  let defendersCount = 0;
  let crawlersCount = 0;
  let walkersCount = 0;

  for (const token of group) {
    if (token.outcomeClass === "dead") {
      walkersCount += 1;
    } else if (token.outcomeClass === "zombie") {
      crawlersCount += 1;
    } else {
      defendersCount += 1;
    }
  }

  const rawMedian = computeMedian(group.map((t) => t.score));
  const medianScore = rawMedian === null ? null : roundTo(rawMedian, 1);
  const overrunPct =
    totalTokens === 0
      ? 0
      : roundTo(((walkersCount + crawlersCount) / totalTokens) * 100, 1);

  return {
    id,
    label,
    shortLabel,
    totalTokens,
    defendersCount,
    crawlersCount,
    walkersCount,
    medianScore,
    survival1dPct: computeHorizonSurvivalPct(group, 1),
    survival7dPct: computeHorizonSurvivalPct(group, 7),
    survival30dPct: computeHorizonSurvivalPct(group, 30),
    overrunPct,
  };
}

/**
 * Builds perimeter summaries for `"all"` ("All Solana Perimeter") first,
 * followed by every Solana launchpad present in `tokens`, sorted by
 * `totalTokens` desc, then `medianScore` desc, then `id` asc.
 */
export function buildSectorSummaries(
  tokens: readonly SimTokenPayload[],
): SimSectorSummary[] {
  const allSummary = summarizeSectorGroup("all", tokens);

  const byLaunchpad = new Map<LaunchpadSlug, SimTokenPayload[]>();
  for (const token of tokens) {
    const bucket = byLaunchpad.get(token.launchpadSlug);
    if (bucket) {
      bucket.push(token);
    } else {
      byLaunchpad.set(token.launchpadSlug, [token]);
    }
  }

  const sectorSummaries: SimSectorSummary[] = [];
  for (const [slug, group] of byLaunchpad.entries()) {
    sectorSummaries.push(summarizeSectorGroup(slug, group));
  }

  sectorSummaries.sort((a, b) => {
    if (b.totalTokens !== a.totalTokens) {
      return b.totalTokens - a.totalTokens;
    }
    const aMedian = a.medianScore ?? -1;
    const bMedian = b.medianScore ?? -1;
    if (bMedian !== aMedian) {
      return bMedian - aMedian;
    }
    return a.id.localeCompare(b.id);
  });

  return [allSummary, ...sectorSummaries];
}

function compareDefenders(a: SimTokenPayload, b: SimTokenPayload): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.reserveUsd !== a.reserveUsd) return b.reserveUsd - a.reserveUsd;
  if (b.volume24hUsd !== a.volume24hUsd) return b.volume24hUsd - a.volume24hUsd;
  const addrCmp = a.tokenAddress.localeCompare(b.tokenAddress);
  if (addrCmp !== 0) return addrCmp;
  return a.poolAddress.localeCompare(b.poolAddress);
}

function compareHostilesWithinCohort(
  a: SimTokenPayload,
  b: SimTokenPayload,
): number {
  const dayCmp = b.cohortDay.localeCompare(a.cohortDay);
  if (dayCmp !== 0) return dayCmp;

  const aVal = a.peakValuationUsd ?? a.effectiveValuationUsd ?? 0;
  const bVal = b.peakValuationUsd ?? b.effectiveValuationUsd ?? 0;
  if (bVal !== aVal) return bVal - aVal;

  if (a.outcomeClass !== b.outcomeClass) {
    return a.outcomeClass === "dead" ? -1 : 1;
  }

  const addrCmp = a.tokenAddress.localeCompare(b.tokenAddress);
  if (addrCmp !== 0) return addrCmp;
  return a.poolAddress.localeCompare(b.poolAddress);
}

function formatCohortLabel(
  waveNumber: number,
  hostiles: readonly SimTokenPayload[],
  partInfo?: { part: number; totalParts: number; cohortWeek: string },
): string {
  if (partInfo) {
    return partInfo.totalParts > 1
      ? `Cohort ${partInfo.cohortWeek} (${partInfo.part}/${partInfo.totalParts})`
      : `Cohort ${partInfo.cohortWeek}`;
  }

  const uniqueWeeks = Array.from(new Set(hostiles.map((h) => h.cohortWeek)))
    .filter((w) => w.length > 0)
    .sort((a, b) => b.localeCompare(a));

  if (uniqueWeeks.length === 0) {
    return `Wave ${waveNumber} · Recent Launches`;
  }
  if (uniqueWeeks.length === 1) {
    return `Cohort ${uniqueWeeks[0]}`;
  }
  if (waveNumber === 1) {
    return `Wave 1 · Recent Launches (${uniqueWeeks[0]})`;
  }
  return `Wave ${waveNumber} · Cohorts ${uniqueWeeks[0]}–${uniqueWeeks[uniqueWeeks.length - 1]}`;
}

/**
 * Splits a sector's real tokens into deterministic, playable barricade defense waves.
 *
 * - Defenders (`thriving` + `surviving`) are sorted by score desc and capped to up
 *   to 6 barricade slots per wave (debrief counts always use ALL real sector tokens).
 * - Hostiles (`dead` + `zombie`) are partitioned into waves of at most 24 units,
 *   grouped by `cohortWeek` descending (chunked deterministically when a single week
 *   exceeds 24 hostiles), preserving 1-to-1 fidelity with the input tokens.
 * - Sectors with 0 defenders remain 100% playable via the player's marksman rifle.
 */
export function buildWavesForSector(
  tokens: readonly SimTokenPayload[],
  sectorId: SimSectorId,
): SimWaveDefinition[] {
  const scoped =
    sectorId === "all"
      ? [...tokens]
      : tokens.filter((t) => t.launchpadSlug === sectorId);

  const { label: sectorLabel } = resolveSectorLabels(sectorId, scoped);

  const defenders = scoped
    .filter(isDefenderToken)
    .sort(compareDefenders)
    .slice(0, MAX_DEFENDER_SLOTS);

  const allHostiles = scoped.filter(isHostileToken);

  if (allHostiles.length === 0) {
    const latestWeek = scoped
      .map((t) => t.cohortWeek)
      .filter((w) => w.length > 0)
      .sort((a, b) => b.localeCompare(a))[0];

    return [
      {
        waveNumber: 1,
        sectorId,
        sectorLabel,
        cohortLabel: latestWeek ? `Cohort ${latestWeek}` : "Wave 1 · Clear Perimeter",
        totalTokensInSector: scoped.length,
        defenders,
        hostiles: [],
      },
    ];
  }

  if (allHostiles.length <= MAX_HOSTILES_PER_WAVE) {
    const sortedHostiles = [...allHostiles].sort((a, b) => {
      const weekCmp = b.cohortWeek.localeCompare(a.cohortWeek);
      if (weekCmp !== 0) return weekCmp;
      return compareHostilesWithinCohort(a, b);
    });

    return [
      {
        waveNumber: 1,
        sectorId,
        sectorLabel,
        cohortLabel: formatCohortLabel(1, sortedHostiles),
        totalTokensInSector: scoped.length,
        defenders,
        hostiles: sortedHostiles,
      },
    ];
  }

  // Group hostiles by cohortWeek descending, then pack deterministically into <= 24-unit waves.
  const byWeek = new Map<string, SimTokenPayload[]>();
  for (const hostile of allHostiles) {
    const key = hostile.cohortWeek || "unknown";
    const bucket = byWeek.get(key);
    if (bucket) {
      bucket.push(hostile);
    } else {
      byWeek.set(key, [hostile]);
    }
  }

  const sortedWeeks = Array.from(byWeek.keys()).sort((a, b) =>
    b.localeCompare(a),
  );

  interface WaveDraft {
    hostiles: SimTokenPayload[];
    partInfo?: { part: number; totalParts: number; cohortWeek: string };
  }

  const drafts: WaveDraft[] = [];
  let pendingBuffer: SimTokenPayload[] = [];

  const flushBuffer = () => {
    if (pendingBuffer.length === 0) return;
    drafts.push({ hostiles: pendingBuffer });
    pendingBuffer = [];
  };

  for (const week of sortedWeeks) {
    const group = (byWeek.get(week) ?? []).sort(compareHostilesWithinCohort);
    if (group.length === 0) continue;

    if (group.length > MAX_HOSTILES_PER_WAVE) {
      flushBuffer();
      const totalParts = Math.ceil(group.length / MAX_HOSTILES_PER_WAVE);
      for (let partIdx = 0; partIdx < totalParts; partIdx += 1) {
        const slice = group.slice(
          partIdx * MAX_HOSTILES_PER_WAVE,
          (partIdx + 1) * MAX_HOSTILES_PER_WAVE,
        );
        drafts.push({
          hostiles: slice,
          partInfo: {
            part: partIdx + 1,
            totalParts,
            cohortWeek: week,
          },
        });
      }
      continue;
    }

    if (
      pendingBuffer.length > 0 &&
      pendingBuffer.length + group.length > MAX_HOSTILES_PER_WAVE
    ) {
      flushBuffer();
    }

    if (pendingBuffer.length === 0 && group.length >= MAX_HOSTILES_PER_WAVE / 2) {
      drafts.push({
        hostiles: group,
        partInfo: {
          part: 1,
          totalParts: 1,
          cohortWeek: week,
        },
      });
    } else {
      pendingBuffer.push(...group);
    }
  }

  flushBuffer();

  return drafts.map((draft, idx) => {
    const waveNumber = idx + 1;
    return {
      waveNumber,
      sectorId,
      sectorLabel,
      cohortLabel: formatCohortLabel(waveNumber, draft.hostiles, draft.partInfo),
      totalTokensInSector: scoped.length,
      defenders: [...defenders],
      hostiles: draft.hostiles,
    };
  });
}
