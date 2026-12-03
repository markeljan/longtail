import { buildTrenchDaySummary, type TrenchToken, type TrenchVerdict } from "../scoring/trench";
import {
  DEFAULT_DAY_DURATION_MS,
  type SimHudSnapshot,
  type SimInputCommand,
  type SimReplayState,
  type SimSectorId,
} from "./contracts";
import { filterSectorTokens, formatClockMinute, getSectorLabel } from "./waves";

/**
 * Gate 1 stub — replaced by the `trench-engine` Orca worker with full
 * deterministic 24-hour Day Replay simulation mechanics.
 */

export interface CreateReplayOptions {
  asOfIso?: string | null;
  dayDurationMs?: number;
}

export function createInitialReplayState(
  allTokens: readonly TrenchToken[],
  sectorId: SimSectorId = "all",
  options: CreateReplayOptions = {},
): SimReplayState {
  const sectorTokens = filterSectorTokens(allTokens, sectorId);
  const sectorLabel = getSectorLabel(sectorId);
  const daySummary = buildTrenchDaySummary(sectorTokens, {
    scopeLabel: sectorLabel,
    asOfIso: options.asOfIso ?? null,
  });

  return {
    phase: "replaying",
    sectorId,
    sectorLabel,
    clockMinute: 0,
    dayDurationMs: options.dayDurationMs ?? DEFAULT_DAY_DURATION_MS,
    elapsedMs: 0,
    paused: false,
    autoWatch: true,
    speed: 1,
    barricadeStrain: 0,
    barricadeHitFlashMs: 0,
    gatePulseMs: 0,
    lookout: {
      aimX: 0.65,
      aimY: 0.62,
      muzzleFlashMs: 0,
      fireCooldownMs: 0,
      shotsFired: 0,
      manualClicks: 0,
    },
    units: [],
    projectiles: [],
    particles: [],
    selectedTokenAddress: sectorTokens[0]?.tokenAddress ?? null,
    loggedCounts: {
      survivor: 0,
      rug: 0,
      copycat: 0,
      dead: 0,
      zombie: 0,
    },
    sectorTokens,
    daySummary,
    nextEntitySeq: 1,
  };
}

export function seekReplayToMinute(
  state: SimReplayState,
  minute: number,
): SimReplayState {
  return {
    ...state,
    clockMinute: Math.max(0, Math.min(1440, minute)),
    phase: minute >= 1440 ? "summary" : "replaying",
  };
}

export function stepReplay(
  state: SimReplayState,
  _dtMs: number,
  _input?: SimInputCommand,
): SimReplayState {
  return state;
}

export function pickUnitAtPoint(
  _state: SimReplayState,
  _x: number,
  _y: number,
): { unitId: string; tokenAddress: string; verdict: TrenchVerdict } | null {
  return null;
}

export function hasActiveSummaryEffects(state: SimReplayState): boolean {
  return (
    state.lookout.muzzleFlashMs > 0 ||
    state.barricadeHitFlashMs > 0 ||
    state.gatePulseMs > 0 ||
    state.projectiles.length > 0 ||
    state.particles.length > 0 ||
    state.units.some(
      (u) =>
        u.hitFlashMs > 0 ||
        ((u.state === "repelled" || u.state === "extracted") && u.fadeMs > 0),
    )
  );
}

export function getReplayHudSnapshot(state: SimReplayState): SimHudSnapshot {
  const loggedTotalCount =
    state.loggedCounts.survivor +
    state.loggedCounts.rug +
    state.loggedCounts.copycat +
    state.loggedCounts.dead +
    state.loggedCounts.zombie;

  return {
    phase: state.phase,
    sectorId: state.sectorId,
    sectorLabel: state.sectorLabel,
    clockMinute: state.clockMinute,
    clockLabel: formatClockMinute(state.clockMinute),
    dayProgressPct: Math.min(100, Math.max(0, (state.clockMinute / 1440) * 100)),
    activeUnitsCount: state.units.filter(
      (u) =>
        u.spawned && (u.state === "advancing" || u.state === "at_barricade"),
    ).length,
    loggedTotalCount,
    totalTokensInSector: state.sectorTokens.length,
    loggedCounts: { ...state.loggedCounts },
    finalCounts: { ...state.daySummary.counts },
    survivalRatePct: state.daySummary.survivalRatePct,
    barricadeStrain: Math.round(state.barricadeStrain),
    lookoutShotsFired: state.lookout.shotsFired,
  };
}
