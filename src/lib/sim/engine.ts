import {
  BARRICADE_X,
  type SimDawnDebrief,
  type SimDefender,
  type SimHostile,
  type SimHudSnapshot,
  type SimInputCommand,
  type SimParticle,
  type SimProjectile,
  type SimSectorId,
  type SimState,
  type SimTokenPayload,
} from "./contracts";
import {
  buildWavesForSector,
  clamp,
  roundTo,
  seededRange,
  seededUnit,
} from "./waves";

const DEFENDER_X = BARRICADE_X - 0.05;
const DEFENDER_MUZZLE_X = DEFENDER_X + 0.03;
const DEFENDER_LANE_MIN_Y = 0.42;
const DEFENDER_LANE_MAX_Y = 0.84;

const HOSTILE_LANE_MIN_Y = 0.42;
const HOSTILE_LANE_MAX_Y = 0.88;
const HOSTILE_BARRICADE_CONTACT_X = BARRICADE_X + 0.02;
const HOSTILE_SPAWN_INTERVAL_MS = 280;
const HOSTILE_CORPSE_FADE_MS = 1400;

const PLAYER_MUZZLE_X = BARRICADE_X - 0.02;
const PLAYER_MUZZLE_Y = 0.58;
const PLAYER_MAX_AMMO = 12;
const PLAYER_RELOAD_DURATION_MS = 1100;
const PLAYER_AUTO_FIRE_COOLDOWN_MS = 440;
const PLAYER_SHOT_DAMAGE = 38;
const PLAYER_HIT_POINT_RADIUS = 0.065;
const PLAYER_HIT_RAY_RADIUS = 0.036;
const PLAYER_KNOCKBACK_X = 0.015;
const DEFENDER_KNOCKBACK_X = 0.008;

const PICK_UNIT_RADIUS = 0.075;
const MAX_DT_MS = 100;
const MAX_PARTICLES = 120;
const MAX_PROJECTILES = 48;

function buildDefender(
  token: SimTokenPayload,
  slotIndex: number,
  totalDefenders: number,
  waveNumber: number,
): SimDefender {
  const y =
    totalDefenders <= 1
      ? (DEFENDER_LANE_MIN_Y + DEFENDER_LANE_MAX_Y) / 2
      : roundTo(
          DEFENDER_LANE_MIN_Y +
            (slotIndex / (totalDefenders - 1)) *
              (DEFENDER_LANE_MAX_Y - DEFENDER_LANE_MIN_Y),
          4,
        );

  const scoreNorm = clamp(token.score / 100, 0, 1);
  const volNorm = clamp(
    Math.log10(Math.max(100, token.volume24hUsd) / 100) / 4,
    0,
    1,
  );
  const reserveNorm = clamp(
    Math.log10(Math.max(1_000, token.reserveUsd) / 1_000) / 3,
    0,
    1,
  );

  const cadencePower = 0.65 * scoreNorm + 0.35 * volNorm;
  const fireCooldownMs = Math.round(
    clamp(1600 - cadencePower * (1600 - 650), 650, 1600),
  );

  const damagePower = 0.6 * reserveNorm + 0.4 * scoreNorm;
  const damagePerShot = Math.round(
    clamp(16 + damagePower * (42 - 16), 16, 42),
  );

  const cooldownRemainingMs = Math.round(
    seededRange(
      `def-cd:${token.tokenAddress}:${waveNumber}:${slotIndex}`,
      180,
      fireCooldownMs * 0.65,
    ),
  );

  return {
    id: `def-${waveNumber}-${slotIndex}-${token.tokenAddress.slice(0, 8)}`,
    token,
    slotIndex,
    y,
    fireCooldownMs,
    cooldownRemainingMs,
    damagePerShot,
    muzzleFlashMs: 0,
    aimAngleRad: 0,
    shotsFired: 0,
    kills: 0,
  };
}

function buildHostile(
  token: SimTokenPayload,
  index: number,
  preSpawnCount: number,
  waveNumber: number,
): SimHostile {
  const role: "walker" | "crawler" =
    token.outcomeClass === "dead" ? "walker" : "crawler";

  const rawValuation =
    token.peakValuationUsd ?? token.effectiveValuationUsd ?? 10_000;
  const safeValuation =
    Number.isFinite(rawValuation) && rawValuation > 0 ? rawValuation : 10_000;
  const logVal = Math.log10(Math.max(1_000, safeValuation));
  const valNorm = clamp((logVal - 3.5) / 3.5, 0, 1);

  const scale = roundTo(clamp(0.85 + valNorm * (1.45 - 0.85), 0.85, 1.45), 3);

  const seedBase = `${token.tokenAddress}:${token.poolAddress}:${waveNumber}:${index}`;
  const hpNorm = clamp(
    0.72 * valNorm + 0.28 * seededUnit(`hp:${seedBase}`),
    0,
    1,
  );
  const maxHp =
    role === "walker"
      ? Math.round(clamp(35 + hpNorm * (120 - 35), 35, 120))
      : Math.round(clamp(28 + hpNorm * (85 - 28), 28, 85));

  // Walkers advance slightly faster than crawlers; heavier high-FDV targets move slightly steadier.
  const baseSpeed =
    role === "walker"
      ? seededRange(`spd:${seedBase}`, 0.046, 0.068) - valNorm * 0.005
      : seededRange(`spd:${seedBase}`, 0.032, 0.050) - valNorm * 0.003;
  const speed = roundTo(clamp(baseSpeed, 0.032, 0.068), 4);

  const attackDps = roundTo(
    role === "walker"
      ? clamp(5.0 + valNorm * (9.5 - 5.0), 3.5, 9.5)
      : clamp(3.5 + valNorm * (7.2 - 3.5), 3.5, 9.5),
    2,
  );

  // Golden-ratio stratification blended with deterministic jitter prevents vertical stacking.
  const goldenFrac = (index * 0.61803398875) % 1;
  const yJitter = (seededUnit(`lane:${seedBase}`) - 0.5) * 0.12;
  const yNorm = clamp(goldenFrac + yJitter, 0, 1);
  const y = roundTo(
    HOSTILE_LANE_MIN_Y + yNorm * (HOSTILE_LANE_MAX_Y - HOSTILE_LANE_MIN_Y),
    4,
  );

  const isPreSpawned = index < preSpawnCount;
  const spawnAtMs = isPreSpawned
    ? 0
    : (index - preSpawnCount + 1) * HOSTILE_SPAWN_INTERVAL_MS;
  const x = isPreSpawned
    ? roundTo(seededRange(`prex:${seedBase}`, 0.76, 0.96), 4)
    : roundTo(seededRange(`spnx:${seedBase}`, 1.01, 1.05), 4);

  const stridePhase = roundTo(
    seededRange(`stride:${seedBase}`, 0, Math.PI * 2),
    3,
  );

  return {
    id: `hos-${waveNumber}-${index}-${token.tokenAddress.slice(0, 8)}`,
    token,
    role,
    x,
    y,
    speed,
    scale,
    hp: maxHp,
    maxHp,
    attackDps,
    stridePhase,
    hitFlashMs: 0,
    state: "advancing",
    fadeMs: 0,
    spawnAtMs,
    spawned: isPreSpawned,
  };
}

/**
 * Creates a fully initialized, deterministic simulation state for a Solana
 * launchpad sector (or `"all"`) and wave number.
 */
export function createInitialSimState(
  tokens: readonly SimTokenPayload[],
  sectorId: SimSectorId = "all",
  waveNumber = 1,
): SimState {
  const sectorTokens =
    sectorId === "all"
      ? [...tokens]
      : tokens.filter((t) => t.launchpadSlug === sectorId);

  const waves = buildWavesForSector(tokens, sectorId);
  const safeWaveIdx = clamp(
    Math.floor(waveNumber) - 1,
    0,
    Math.max(0, waves.length - 1),
  );
  const wave = waves[safeWaveIdx];

  const defenders = wave.defenders.map((token, slotIndex) =>
    buildDefender(token, slotIndex, wave.defenders.length, wave.waveNumber),
  );

  // Pre-spawn 3-5 hostiles inside [0.76..0.96] so t=0 is immediately alive on screen.
  const preSpawnCount =
    wave.hostiles.length === 0
      ? 0
      : Math.min(
          wave.hostiles.length,
          wave.hostiles.length >= 12 ? 5 : wave.hostiles.length >= 6 ? 4 : 3,
        );

  const hostiles = wave.hostiles.map((token, index) =>
    buildHostile(token, index, preSpawnCount, wave.waveNumber),
  );

  const initialAimTarget = hostiles[0] ?? null;
  const selectedTokenAddress =
    hostiles[0]?.token.tokenAddress ??
    defenders[0]?.token.tokenAddress ??
    sectorTokens[0]?.tokenAddress ??
    null;

  return {
    phase: "wave",
    sectorId,
    sectorLabel: wave.sectorLabel,
    waveNumber: wave.waveNumber,
    totalWavesInSector: waves.length,
    cohortLabel: wave.cohortLabel,
    elapsedMs: 0,
    paused: false,
    autoDefend: true,
    speed: 1,
    barricadeHp: 100,
    barricadeMaxHp: 100,
    barricadeHitFlashMs: 0,
    playerAimX: initialAimTarget ? initialAimTarget.x : 0.68,
    playerAimY: initialAimTarget ? initialAimTarget.y : 0.62,
    playerAmmo: PLAYER_MAX_AMMO,
    playerMaxAmmo: PLAYER_MAX_AMMO,
    playerReloadMs: 0,
    playerFireCooldownMs: 0,
    playerMuzzleFlashMs: 0,
    playerShotsFired: 0,
    playerHits: 0,
    defenders,
    hostiles,
    projectiles: [],
    particles: [],
    selectedTokenAddress,
    dawnDebrief: null,
    sectorTokens,
    nextEntitySeq: 1,
  };
}

function nextSeq(state: SimState): number {
  const seq = state.nextEntitySeq;
  state.nextEntitySeq += 1;
  return seq;
}

function spawnProjectile(
  state: SimState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  source: "player" | "defender",
): void {
  const seq = nextSeq(state);
  const maxTtlMs = source === "player" ? 130 : 110;
  const proj: SimProjectile = {
    id: `proj-${seq}`,
    fromX,
    fromY,
    toX,
    toY,
    ttlMs: maxTtlMs,
    maxTtlMs,
    source,
  };
  state.projectiles.push(proj);
}

function spawnParticles(
  state: SimState,
  x: number,
  y: number,
  kind: SimParticle["kind"],
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const seq = nextSeq(state);
    const seed = `part:${seq}:${kind}`;
    let vx: number;
    let vy: number;
    let ttlMs: number;

    if (kind === "casing") {
      vx = seededRange(`${seed}:vx`, -0.09, -0.03);
      vy = seededRange(`${seed}:vy`, -0.14, -0.06);
      ttlMs = Math.round(seededRange(`${seed}:ttl`, 260, 420));
    } else if (kind === "blood") {
      vx = seededRange(`${seed}:vx`, 0.02, 0.14);
      vy = seededRange(`${seed}:vy`, -0.11, 0.06);
      ttlMs = Math.round(seededRange(`${seed}:ttl`, 240, 460));
    } else if (kind === "spark") {
      vx = seededRange(`${seed}:vx`, -0.11, 0.11);
      vy = seededRange(`${seed}:vy`, -0.13, 0.05);
      ttlMs = Math.round(seededRange(`${seed}:ttl`, 150, 280));
    } else {
      vx = seededRange(`${seed}:vx`, -0.06, 0.06);
      vy = seededRange(`${seed}:vy`, -0.08, 0.03);
      ttlMs = Math.round(seededRange(`${seed}:ttl`, 220, 380));
    }

    state.particles.push({
      id: `part-${seq}`,
      x,
      y,
      vx,
      vy,
      ttlMs,
      maxTtlMs: ttlMs,
      kind,
    });
  }
}

function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(px - closestX, py - closestY);
}

function findPlayerShotTarget(
  hostiles: readonly SimHostile[],
  aimX: number,
  aimY: number,
): SimHostile | null {
  // 1. Direct proximity around click / aim point (favors closest to click).
  let bestPoint: { hostile: SimHostile; dist: number } | null = null;
  for (const h of hostiles) {
    if (!h.spawned || h.state === "neutralized") continue;
    const dist = Math.hypot(h.x - aimX, h.y - aimY);
    const radius = PLAYER_HIT_POINT_RADIUS * h.scale;
    if (dist <= radius) {
      if (
        !bestPoint ||
        dist < bestPoint.dist - 1e-9 ||
        (Math.abs(dist - bestPoint.dist) <= 1e-9 && h.x < bestPoint.hostile.x)
      ) {
        bestPoint = { hostile: h, dist };
      }
    }
  }
  if (bestPoint) return bestPoint.hostile;

  // 2. Ray proximity along muzzle -> aimPoint segment (catches targets directly in line of fire).
  let bestRay: { hostile: SimHostile; dist: number } | null = null;
  for (const h of hostiles) {
    if (!h.spawned || h.state === "neutralized") continue;
    if (h.x < PLAYER_MUZZLE_X) continue;
    const segDist = distancePointToSegment(
      h.x,
      h.y,
      PLAYER_MUZZLE_X,
      PLAYER_MUZZLE_Y,
      aimX,
      aimY,
    );
    const rayRadius = PLAYER_HIT_RAY_RADIUS * h.scale;
    if (segDist <= rayRadius) {
      const clickDist = Math.hypot(h.x - aimX, h.y - aimY);
      if (
        !bestRay ||
        clickDist < bestRay.dist - 1e-9 ||
        (Math.abs(clickDist - bestRay.dist) <= 1e-9 && h.x < bestRay.hostile.x)
      ) {
        bestRay = { hostile: h, dist: clickDist };
      }
    }
  }
  return bestRay?.hostile ?? null;
}

function executePlayerShot(state: SimState, aimX: number, aimY: number): void {
  state.playerAimX = clamp(aimX, 0, 1);
  state.playerAimY = clamp(aimY, 0, 1);
  state.playerAmmo = Math.max(0, state.playerAmmo - 1);
  state.playerShotsFired += 1;
  state.playerMuzzleFlashMs = 95;
  state.playerFireCooldownMs = PLAYER_AUTO_FIRE_COOLDOWN_MS;

  if (state.playerAmmo === 0) {
    state.playerReloadMs = PLAYER_RELOAD_DURATION_MS;
  }

  spawnParticles(state, PLAYER_MUZZLE_X - 0.01, PLAYER_MUZZLE_Y - 0.01, "casing", 1);

  const hit = findPlayerShotTarget(
    state.hostiles,
    state.playerAimX,
    state.playerAimY,
  );

  if (hit) {
    state.playerHits += 1;
    spawnProjectile(
      state,
      PLAYER_MUZZLE_X,
      PLAYER_MUZZLE_Y,
      hit.x,
      hit.y,
      "player",
    );

    hit.hp = Math.max(0, hit.hp - PLAYER_SHOT_DAMAGE);
    hit.hitFlashMs = 140;
    hit.x = Math.min(1.04, roundTo(hit.x + PLAYER_KNOCKBACK_X, 4));
    if (hit.state === "attacking" && hit.x > HOSTILE_BARRICADE_CONTACT_X) {
      hit.state = "advancing";
    }

    spawnParticles(state, hit.x, hit.y, "blood", 2);
    spawnParticles(state, hit.x, hit.y, "spark", 1);

    if (hit.hp <= 0) {
      hit.hp = 0;
      hit.state = "neutralized";
      hit.fadeMs = HOSTILE_CORPSE_FADE_MS;
      spawnParticles(state, hit.x, hit.y, "blood", 2);
      spawnParticles(state, hit.x, hit.y, "dust", 1);
    }
  } else {
    spawnProjectile(
      state,
      PLAYER_MUZZLE_X,
      PLAYER_MUZZLE_Y,
      state.playerAimX,
      state.playerAimY,
      "player",
    );
    spawnParticles(state, state.playerAimX, state.playerAimY, "dust", 1);
  }
}

function findNearestActiveHostile(
  hostiles: readonly SimHostile[],
): SimHostile | null {
  let nearest: SimHostile | null = null;
  for (const h of hostiles) {
    if (!h.spawned || h.state === "neutralized") continue;
    if (
      !nearest ||
      h.x < nearest.x - 1e-9 ||
      (Math.abs(h.x - nearest.x) <= 1e-9 && h.id.localeCompare(nearest.id) < 0)
    ) {
      nearest = h;
    }
  }
  return nearest;
}

function findDefenderTarget(
  defender: SimDefender,
  hostiles: readonly SimHostile[],
): SimHostile | null {
  let best: { hostile: SimHostile; threatScore: number } | null = null;
  for (const h of hostiles) {
    if (!h.spawned || h.state === "neutralized") continue;
    // Lower score = higher priority: closest to barricade with lane preference.
    const threatScore = h.x + Math.abs(h.y - defender.y) * 0.25;
    if (
      !best ||
      threatScore < best.threatScore - 1e-9 ||
      (Math.abs(threatScore - best.threatScore) <= 1e-9 &&
        h.id.localeCompare(best.hostile.id) < 0)
    ) {
      best = { hostile: h, threatScore };
    }
  }
  return best?.hostile ?? null;
}

function selectTopDefender(
  defenders: readonly SimDefender[],
): SimTokenPayload | null {
  if (defenders.length === 0) return null;
  const sorted = [...defenders].sort((a, b) => {
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (b.shotsFired !== a.shotsFired) return b.shotsFired - a.shotsFired;
    if (b.token.score !== a.token.score) return b.token.score - a.token.score;
    if (b.token.reserveUsd !== a.token.reserveUsd) {
      return b.token.reserveUsd - a.token.reserveUsd;
    }
    return a.token.tokenAddress.localeCompare(b.token.tokenAddress);
  });
  return sorted[0].token;
}

function selectDeadliestHostile(
  hostiles: readonly SimHostile[],
): SimTokenPayload | null {
  if (hostiles.length === 0) return null;
  const sorted = [...hostiles].sort((a, b) => {
    const aReached =
      a.state === "attacking" || a.x <= HOSTILE_BARRICADE_CONTACT_X + 0.025
        ? 1
        : 0;
    const bReached =
      b.state === "attacking" || b.x <= HOSTILE_BARRICADE_CONTACT_X + 0.025
        ? 1
        : 0;
    if (bReached !== aReached) return bReached - aReached;
    if (b.attackDps !== a.attackDps) return b.attackDps - a.attackDps;
    if (a.x !== b.x) return a.x - b.x;
    const aVal = a.token.peakValuationUsd ?? a.token.effectiveValuationUsd ?? 0;
    const bVal = b.token.peakValuationUsd ?? b.token.effectiveValuationUsd ?? 0;
    if (bVal !== aVal) return bVal - aVal;
    return a.token.tokenAddress.localeCompare(b.token.tokenAddress);
  });
  return sorted[0].token;
}

function buildDawnDebrief(state: SimState): SimDawnDebrief {
  let realThrivingCount = 0;
  let realSurvivingCount = 0;
  let realZombieCount = 0;
  let realDeadCount = 0;

  for (const token of state.sectorTokens) {
    if (token.outcomeClass === "thriving") {
      realThrivingCount += 1;
    } else if (token.outcomeClass === "surviving") {
      realSurvivingCount += 1;
    } else if (token.outcomeClass === "zombie") {
      realZombieCount += 1;
    } else {
      realDeadCount += 1;
    }
  }

  const neutralizedCount = state.hostiles.filter(
    (h) => h.state === "neutralized",
  ).length;

  const barricadeIntegrityPct =
    state.barricadeMaxHp > 0
      ? roundTo((state.barricadeHp / state.barricadeMaxHp) * 100, 1)
      : 0;

  const accuracyPct =
    state.playerShotsFired > 0
      ? roundTo((state.playerHits / state.playerShotsFired) * 100, 1)
      : 0;

  const ogCardPath =
    state.sectorId === "all"
      ? "/api/og/cohort/latest"
      : `/api/og/launchpad/${state.sectorId}`;

  return {
    sectorId: state.sectorId,
    sectorLabel: state.sectorLabel,
    waveNumber: state.waveNumber,
    barricadeHeld: state.barricadeHp > 0,
    barricadeIntegrityPct,
    realTotalTokens: state.sectorTokens.length,
    realThrivingCount,
    realSurvivingCount,
    realZombieCount,
    realDeadCount,
    neutralizedCount,
    shotsFired: state.playerShotsFired,
    accuracyPct,
    topDefender: selectTopDefender(state.defenders),
    deadliestHostile: selectDeadliestHostile(state.hostiles),
    ogCardPath,
  };
}

function cloneState(state: SimState): SimState {
  return {
    ...state,
    defenders: state.defenders.map((d) => ({ ...d })),
    hostiles: state.hostiles.map((h) => ({ ...h })),
    projectiles: state.projectiles.map((p) => ({ ...p })),
    particles: state.particles.map((p) => ({ ...p })),
    dawnDebrief: state.dawnDebrief ? { ...state.dawnDebrief } : null,
  };
}

/**
 * Picks the closest interactive unit (hostile or defender) within a generous
 * hit radius (`0.075`) for click-to-inspect UX.
 */
export function pickUnitAtPoint(
  state: SimState,
  x: number,
  y: number,
): SimTokenPayload | null {
  let bestActive: { token: SimTokenPayload; dist: number } | null = null;
  let bestFading: { token: SimTokenPayload; dist: number } | null = null;

  for (const h of state.hostiles) {
    if (!h.spawned) continue;
    const dist = Math.hypot(h.x - x, h.y - y);
    if (dist > PICK_UNIT_RADIUS) continue;

    if (h.state !== "neutralized") {
      if (!bestActive || dist < bestActive.dist) {
        bestActive = { token: h.token, dist };
      }
    } else if (h.fadeMs > 0) {
      if (!bestFading || dist < bestFading.dist) {
        bestFading = { token: h.token, dist };
      }
    }
  }

  for (const d of state.defenders) {
    const dist = Math.hypot(DEFENDER_X - x, d.y - y);
    if (dist <= PICK_UNIT_RADIUS && (!bestActive || dist < bestActive.dist)) {
      bestActive = { token: d.token, dist };
    }
  }

  return bestActive?.token ?? bestFading?.token ?? null;
}

/**
 * Pure, deterministic simulation tick. Never mutates input `state`.
 *
 * - Clamps `dtMs` to `[0..100]`, scales by `state.speed`.
 * - Always processes `input.aimAt` and `input.inspectAt`, even when paused or in `"dawn"`.
 * - Advances player shooting (manual + optional `autoDefend`), defender AI,
 *   hostile march/barricade attacks, particles, and `"dawn"` wave debrief.
 */
export function stepSimulation(
  state: SimState,
  dtMs: number,
  input?: SimInputCommand,
): SimState {
  const next = cloneState(state);

  // Pointer aim & click-to-inspect always work even when paused or at dawn.
  if (input?.aimAt) {
    next.playerAimX = clamp(input.aimAt.x, 0, 1);
    next.playerAimY = clamp(input.aimAt.y, 0, 1);
  }
  if (input?.inspectAt) {
    const picked = pickUnitAtPoint(next, input.inspectAt.x, input.inspectAt.y);
    if (picked) {
      next.selectedTokenAddress = picked.tokenAddress;
    }
  }

  const clampedDt = clamp(dtMs, 0, MAX_DT_MS);
  if (next.paused || clampedDt <= 0) {
    return next;
  }

  // In dawn debrief, allow remaining particles & corpse fades to settle cleanly
  // without advancing wave timers, combat, or debrief figures.
  if (next.phase === "dawn") {
    const dawnDtSec = clampedDt / 1000;
    next.barricadeHitFlashMs = Math.max(0, next.barricadeHitFlashMs - clampedDt);
    next.playerMuzzleFlashMs = Math.max(0, next.playerMuzzleFlashMs - clampedDt);
    for (const defender of next.defenders) {
      defender.muzzleFlashMs = Math.max(0, defender.muzzleFlashMs - clampedDt);
    }

    const settlingProjectiles: SimProjectile[] = [];
    for (const proj of next.projectiles) {
      const ttlMs = proj.ttlMs - clampedDt;
      if (ttlMs > 0) {
        proj.ttlMs = ttlMs;
        settlingProjectiles.push(proj);
      }
    }
    next.projectiles = settlingProjectiles;

    const settlingParticles: SimParticle[] = [];
    for (const part of next.particles) {
      const ttlMs = part.ttlMs - clampedDt;
      if (ttlMs > 0) {
        part.ttlMs = ttlMs;
        part.x += part.vx * dawnDtSec;
        part.y += part.vy * dawnDtSec;
        if (part.kind === "casing" || part.kind === "blood") {
          part.vy += 0.32 * dawnDtSec;
        }
        settlingParticles.push(part);
      }
    }
    next.particles = settlingParticles;

    for (const h of next.hostiles) {
      if (h.hitFlashMs > 0) {
        h.hitFlashMs = Math.max(0, h.hitFlashMs - clampedDt);
      }
      if (h.state === "neutralized" && h.fadeMs > 0) {
        h.fadeMs = Math.max(0, h.fadeMs - clampedDt);
      }
    }

    return next;
  }

  if (next.phase !== "wave") {
    return next;
  }

  const simDtMs = clampedDt * next.speed;
  const simDtSec = simDtMs / 1000;
  next.elapsedMs += simDtMs;

  // 1. Decay transient timers & update reload.
  next.barricadeHitFlashMs = Math.max(0, next.barricadeHitFlashMs - simDtMs);
  next.playerMuzzleFlashMs = Math.max(0, next.playerMuzzleFlashMs - simDtMs);
  next.playerFireCooldownMs = Math.max(0, next.playerFireCooldownMs - simDtMs);

  if (next.playerReloadMs > 0) {
    next.playerReloadMs = Math.max(0, next.playerReloadMs - simDtMs);
    if (next.playerReloadMs === 0) {
      next.playerAmmo = next.playerMaxAmmo;
    }
  }

  if (
    input?.reload &&
    next.playerReloadMs === 0 &&
    next.playerAmmo < next.playerMaxAmmo
  ) {
    next.playerReloadMs = PLAYER_RELOAD_DURATION_MS;
  } else if (next.playerAmmo <= 0 && next.playerReloadMs === 0) {
    next.playerAmmo = 0;
    next.playerReloadMs = PLAYER_RELOAD_DURATION_MS;
  }

  // 2. Age & prune existing projectiles and particles.
  const remainingProjectiles: SimProjectile[] = [];
  for (const proj of next.projectiles) {
    const ttlMs = proj.ttlMs - simDtMs;
    if (ttlMs > 0) {
      proj.ttlMs = ttlMs;
      remainingProjectiles.push(proj);
    }
  }
  next.projectiles = remainingProjectiles;

  const remainingParticles: SimParticle[] = [];
  for (const part of next.particles) {
    const ttlMs = part.ttlMs - simDtMs;
    if (ttlMs > 0) {
      part.ttlMs = ttlMs;
      part.x += part.vx * simDtSec;
      part.y += part.vy * simDtSec;
      if (part.kind === "casing" || part.kind === "blood") {
        part.vy += 0.32 * simDtSec;
      }
      remainingParticles.push(part);
    }
  }
  next.particles = remainingParticles;

  // 3. Spawn scheduled hostiles and decay hit/corpse timers.
  for (const h of next.hostiles) {
    if (!h.spawned && h.spawnAtMs <= next.elapsedMs) {
      h.spawned = true;
    }
    if (h.hitFlashMs > 0) {
      h.hitFlashMs = Math.max(0, h.hitFlashMs - simDtMs);
    }
    if (h.state === "neutralized" && h.fadeMs > 0) {
      h.fadeMs = Math.max(0, h.fadeMs - simDtMs);
    }
  }

  // 4. Player Quarantine Command marksman rifle (manual shot takes priority over autoDefend).
  const manualReloadTriggered = Boolean(input?.reload);
  if (input?.shootAt) {
    next.playerAimX = clamp(input.shootAt.x, 0, 1);
    next.playerAimY = clamp(input.shootAt.y, 0, 1);
    if (
      !manualReloadTriggered &&
      next.playerReloadMs === 0 &&
      next.playerAmmo > 0
    ) {
      executePlayerShot(next, input.shootAt.x, input.shootAt.y);
    }
  } else if (
    next.autoDefend &&
    !manualReloadTriggered &&
    next.playerReloadMs === 0 &&
    next.playerAmmo > 0 &&
    next.playerFireCooldownMs <= 0
  ) {
    const autoTarget = findNearestActiveHostile(next.hostiles);
    if (autoTarget) {
      executePlayerShot(next, autoTarget.x, autoTarget.y);
    }
  }

  // 5. Defenders independently track & engage active hostiles.
  for (const defender of next.defenders) {
    defender.muzzleFlashMs = Math.max(0, defender.muzzleFlashMs - simDtMs);
    defender.cooldownRemainingMs = Math.max(
      0,
      defender.cooldownRemainingMs - simDtMs,
    );

    const target = findDefenderTarget(defender, next.hostiles);
    if (!target) continue;

    defender.aimAngleRad = Math.atan2(
      target.y - defender.y,
      target.x - DEFENDER_X,
    );

    if (defender.cooldownRemainingMs <= 0) {
      defender.cooldownRemainingMs = defender.fireCooldownMs;
      defender.muzzleFlashMs = 90;
      defender.shotsFired += 1;

      spawnProjectile(
        next,
        DEFENDER_MUZZLE_X,
        defender.y,
        target.x,
        target.y,
        "defender",
      );

      target.hp = Math.max(0, target.hp - defender.damagePerShot);
      target.hitFlashMs = 110;
      target.x = Math.min(1.04, roundTo(target.x + DEFENDER_KNOCKBACK_X, 4));
      if (
        target.state === "attacking" &&
        target.x > HOSTILE_BARRICADE_CONTACT_X
      ) {
        target.state = "advancing";
      }

      spawnParticles(next, target.x, target.y, "blood", 1);
      spawnParticles(next, target.x, target.y, "spark", 1);

      if (target.hp <= 0) {
        target.hp = 0;
        target.state = "neutralized";
        target.fadeMs = HOSTILE_CORPSE_FADE_MS;
        defender.kills += 1;
        spawnParticles(next, target.x, target.y, "blood", 2);
      }
    }
  }

  // 6. Active hostiles march leftward and attack the barricade upon contact.
  let barricadeDamage = 0;
  let attackerImpactY: number | null = null;

  for (const h of next.hostiles) {
    if (!h.spawned || h.state === "neutralized") continue;

    const strideSpeed = h.role === "walker" ? 6.5 : 4.8;
    h.stridePhase = (h.stridePhase + simDtSec * strideSpeed) % (Math.PI * 2);

    if (h.state === "advancing") {
      h.x -= h.speed * simDtSec;
      if (h.x <= HOSTILE_BARRICADE_CONTACT_X) {
        h.x = HOSTILE_BARRICADE_CONTACT_X;
        h.state = "attacking";
      }
    }

    if (h.state === "attacking") {
      barricadeDamage += h.attackDps * simDtSec;
      if (attackerImpactY === null) {
        attackerImpactY = h.y;
      }
    }
  }

  if (barricadeDamage > 0) {
    next.barricadeHp = Math.max(0, next.barricadeHp - barricadeDamage);
    next.barricadeHitFlashMs = 160;
    if (attackerImpactY !== null && next.particles.length < MAX_PARTICLES - 2) {
      spawnParticles(next, BARRICADE_X + 0.005, attackerImpactY, "dust", 1);
    }
  }

  // Cap transient visual buffers.
  if (next.particles.length > MAX_PARTICLES) {
    next.particles = next.particles.slice(-MAX_PARTICLES);
  }
  if (next.projectiles.length > MAX_PROJECTILES) {
    next.projectiles = next.projectiles.slice(-MAX_PROJECTILES);
  }

  // 7. Wave resolution -> Dawn debrief.
  const allHostilesNeutralized = next.hostiles.every(
    (h) => h.state === "neutralized",
  );
  const barricadeBreached = next.barricadeHp <= 0;

  if (allHostilesNeutralized || barricadeBreached) {
    next.phase = "dawn";
    next.barricadeHp = Math.max(0, roundTo(next.barricadeHp, 2));
    // Clear instantaneous gunfire flashes & mid-air tracers immediately on dawn
    // so daylight debrief never displays a frozen gunshot or muzzle flash.
    next.playerMuzzleFlashMs = 0;
    next.barricadeHitFlashMs = 0;
    next.projectiles = [];
    for (const defender of next.defenders) {
      defender.muzzleFlashMs = 0;
    }
    for (const h of next.hostiles) {
      h.hitFlashMs = 0;
    }
    next.dawnDebrief = buildDawnDebrief(next);
  }

  return next;
}

/**
 * Extracts a compact HUD projection directly from `SimState` with exact real
 * sector token counts (never fabricated).
 */
export function getSimHudSnapshot(state: SimState): SimHudSnapshot {
  let realDeadCount = 0;
  let realZombieCount = 0;
  let realAliveCount = 0;

  for (const token of state.sectorTokens) {
    if (token.outcomeClass === "dead") {
      realDeadCount += 1;
    } else if (token.outcomeClass === "zombie") {
      realZombieCount += 1;
    } else {
      realAliveCount += 1;
    }
  }

  let activeHostilesCount = 0;
  let remainingHostilesCount = 0;
  let neutralizedHostilesCount = 0;

  for (const h of state.hostiles) {
    if (h.state === "neutralized") {
      neutralizedHostilesCount += 1;
    } else {
      remainingHostilesCount += 1;
      if (h.spawned) {
        activeHostilesCount += 1;
      }
    }
  }

  return {
    phase: state.phase,
    sectorId: state.sectorId,
    sectorLabel: state.sectorLabel,
    waveNumber: state.waveNumber,
    totalWavesInSector: state.totalWavesInSector,
    cohortLabel: state.cohortLabel,
    barricadeIntegrityPct:
      state.barricadeMaxHp > 0
        ? roundTo((state.barricadeHp / state.barricadeMaxHp) * 100, 1)
        : 0,
    activeHostilesCount,
    remainingHostilesCount,
    neutralizedHostilesCount,
    defendersCount: state.defenders.length,
    playerAmmo: state.playerAmmo,
    playerMaxAmmo: state.playerMaxAmmo,
    reloading: state.playerReloadMs > 0,
    realDeadCount,
    realZombieCount,
    realAliveCount,
  };
}
