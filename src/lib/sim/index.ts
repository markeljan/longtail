import type {
  SimHudSnapshot,
  SimInputCommand,
  SimSectorId,
  SimSectorSummary,
  SimState,
  SimTokenPayload,
  SimWaveDefinition,
} from "./contracts";
import { BARRICADE_X } from "./contracts";

export * from "./contracts";

/**
 * Gate 1 typed exports — replaced by `@sim-engine` worker with the full
 * deterministic simulation engine and unit-tested wave mechanics.
 */
export function buildSectorSummaries(
  _tokens: readonly SimTokenPayload[],
): SimSectorSummary[] {
  void _tokens;
  return [];
}

export function buildWavesForSector(
  tokens: readonly SimTokenPayload[],
  sectorId: SimSectorId,
): SimWaveDefinition[] {
  const scoped =
    sectorId === "all"
      ? [...tokens]
      : tokens.filter((t) => t.launchpadSlug === sectorId);
  return [
    {
      waveNumber: 1,
      sectorId,
      sectorLabel: sectorId === "all" ? "All Solana Sectors" : sectorId,
      cohortLabel: "Live Snapshot",
      totalTokensInSector: scoped.length,
      defenders: scoped.filter(
        (t) => t.outcomeClass === "thriving" || t.outcomeClass === "surviving",
      ),
      hostiles: scoped.filter(
        (t) => t.outcomeClass === "dead" || t.outcomeClass === "zombie",
      ),
    },
  ];
}

export function createInitialSimState(
  tokens: readonly SimTokenPayload[],
  sectorId: SimSectorId = "all",
  waveNumber = 1,
): SimState {
  const scoped =
    sectorId === "all"
      ? [...tokens]
      : tokens.filter((t) => t.launchpadSlug === sectorId);
  return {
    phase: "wave",
    sectorId,
    sectorLabel: sectorId === "all" ? "All Solana Sectors" : sectorId,
    waveNumber,
    totalWavesInSector: 1,
    cohortLabel: "Live Snapshot",
    elapsedMs: 0,
    paused: false,
    autoDefend: true,
    speed: 1,
    barricadeHp: 100,
    barricadeMaxHp: 100,
    barricadeHitFlashMs: 0,
    playerAimX: 0.65,
    playerAimY: 0.62,
    playerAmmo: 12,
    playerMaxAmmo: 12,
    playerReloadMs: 0,
    playerFireCooldownMs: 0,
    playerMuzzleFlashMs: 0,
    playerShotsFired: 0,
    playerHits: 0,
    defenders: [],
    hostiles: [],
    projectiles: [],
    particles: [],
    selectedTokenAddress: scoped[0]?.tokenAddress ?? null,
    dawnDebrief: null,
    sectorTokens: scoped,
    nextEntitySeq: 1,
  };
}

export function stepSimulation(
  state: SimState,
  _dtMs: number,
  _input?: SimInputCommand,
): SimState {
  void _dtMs;
  void _input;
  return state;
}

export function getSimHudSnapshot(state: SimState): SimHudSnapshot {
  const realDeadCount = state.sectorTokens.filter(
    (t) => t.outcomeClass === "dead",
  ).length;
  const realZombieCount = state.sectorTokens.filter(
    (t) => t.outcomeClass === "zombie",
  ).length;
  const realAliveCount = state.sectorTokens.length - realDeadCount - realZombieCount;

  return {
    phase: state.phase,
    sectorId: state.sectorId,
    sectorLabel: state.sectorLabel,
    waveNumber: state.waveNumber,
    totalWavesInSector: state.totalWavesInSector,
    cohortLabel: state.cohortLabel,
    barricadeIntegrityPct:
      state.barricadeMaxHp > 0
        ? Math.round((state.barricadeHp / state.barricadeMaxHp) * 1000) / 10
        : 0,
    activeHostilesCount: state.hostiles.filter(
      (h) => h.spawned && h.state !== "neutralized",
    ).length,
    remainingHostilesCount: state.hostiles.filter(
      (h) => h.state !== "neutralized",
    ).length,
    neutralizedHostilesCount: state.hostiles.filter(
      (h) => h.state === "neutralized",
    ).length,
    defendersCount: state.defenders.length,
    playerAmmo: state.playerAmmo,
    playerMaxAmmo: state.playerMaxAmmo,
    reloading: state.playerReloadMs > 0,
    realDeadCount,
    realZombieCount,
    realAliveCount,
  };
}

export function pickUnitAtPoint(
  state: SimState,
  x: number,
  y: number,
): SimTokenPayload | null {
  let best: { token: SimTokenPayload; dist: number } | null = null;
  for (const h of state.hostiles) {
    if (!h.spawned || h.state === "neutralized") continue;
    const dist = Math.hypot(h.x - x, h.y - y);
    if (dist <= 0.08 && (!best || dist < best.dist)) {
      best = { token: h.token, dist };
    }
  }
  for (const d of state.defenders) {
    const dist = Math.hypot(BARRICADE_X - 0.05 - x, d.y - y);
    if (dist <= 0.08 && (!best || dist < best.dist)) {
      best = { token: d.token, dist };
    }
  }
  return best?.token ?? null;
}
