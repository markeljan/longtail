import {
  buildTrenchDaySummary,
  type TrenchToken,
  type TrenchVerdict,
} from "../scoring/trench";
import {
  ARENA_GROUND_BOTTOM_Y,
  ARENA_GROUND_TOP_Y,
  BARRICADE_X,
  DAY_MINUTES,
  DEFAULT_DAY_DURATION_MS,
  EXTRACTION_GATE_Y,
  type SimFieldToken,
  type SimHudSnapshot,
  type SimInputCommand,
  type SimLookout,
  type SimParticle,
  type SimProjectile,
  type SimReplayState,
  type SimSectorId,
} from "./contracts";
import {
  computeUnitBaseY,
  computeUnitInitialStridePhase,
  createZeroVerdictCounts,
  filterSectorTokens,
  formatClockMinute,
  getInitialStartMinute,
  getPreSpawnX,
  getSectorLabel,
  hashStringToUnit,
  scheduleFieldTokens,
} from "./waves";

export const LOOKOUT_Y = 0.62;

const LOOKOUT_MUZZLE_X = BARRICADE_X + 0.015;
const LOOKOUT_MUZZLE_Y = LOOKOUT_Y - 0.025;
const LOOKOUT_FIRE_COOLDOWN_MS = 240;
const BARRICADE_STOP_X = BARRICADE_X + 0.02;
const EXTRACTED_X = BARRICADE_X - 0.08;
const MANUAL_NEAR_THREAT_RADIUS = 0.11;
const SEEK_ACTIVE_WINDOW_MINUTES = 90;
const MAX_PARTICLES = 180;
const MAX_DT_MS = 250;

export interface CreateReplayOptions {
  asOfIso?: string | null;
  dayDurationMs?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function computeLoggedCounts(
  sectorTokens: readonly TrenchToken[],
  units: readonly SimFieldToken[],
  clockMinute: number,
  daySummaryCounts: Readonly<Record<TrenchVerdict, number>>,
): Record<TrenchVerdict, number> {
  if (clockMinute >= DAY_MINUTES) {
    return { ...daySummaryCounts };
  }

  const unitMinuteByAddress = new Map<string, number>();
  for (const unit of units) {
    unitMinuteByAddress.set(unit.token.tokenAddress, unit.spawnMinuteOfDay);
  }

  const counts = createZeroVerdictCounts();
  for (const token of sectorTokens) {
    const effectiveMinute =
      unitMinuteByAddress.get(token.tokenAddress) ?? token.minuteOfDayUtc;
    if (effectiveMinute <= clockMinute) {
      counts[token.verdict] += 1;
    }
  }
  return counts;
}

function appendParticles(
  particles: SimParticle[],
  nextSeq: number,
  kind: SimParticle["kind"],
  x: number,
  y: number,
  count: number,
  seedPrefix: string,
): number {
  let seq = nextSeq;
  for (let i = 0; i < count; i += 1) {
    const hAngle = hashStringToUnit(`${seedPrefix}:a:${seq}:${i}`);
    const hSpeed = hashStringToUnit(`${seedPrefix}:s:${seq}:${i}`);
    const hTtl = hashStringToUnit(`${seedPrefix}:t:${seq}:${i}`);

    let vx: number;
    let vy: number;
    let ttlMs: number;

    if (kind === "flare") {
      // Gentle rising emerald sparkles / celebration flare
      const angle = -Math.PI * 0.5 + (hAngle - 0.5) * 1.3;
      const spd = 0.04 + hSpeed * 0.08;
      vx = Math.cos(angle) * spd;
      vy = Math.sin(angle) * spd - 0.025;
      ttlMs = Math.round(420 + hTtl * 220);
    } else if (kind === "rug_burst") {
      const angle = hAngle * Math.PI * 2;
      const spd = 0.08 + hSpeed * 0.14;
      vx = Math.cos(angle) * spd;
      vy = Math.sin(angle) * spd - 0.03;
      ttlMs = Math.round(360 + hTtl * 180);
    } else if (kind === "clone_glitch") {
      // Horizontal glitch scatter
      const dir = i % 2 === 0 ? 1 : -1;
      vx = dir * (0.07 + hSpeed * 0.12);
      vy = (hAngle - 0.5) * 0.07;
      ttlMs = Math.round(280 + hTtl * 160);
    } else if (kind === "dust") {
      const angle = -Math.PI * 0.15 - hAngle * Math.PI * 0.7;
      const spd = 0.03 + hSpeed * 0.06;
      vx = Math.cos(angle) * spd;
      vy = Math.sin(angle) * spd;
      ttlMs = Math.round(380 + hTtl * 180);
    } else {
      // "spark"
      const angle = hAngle * Math.PI * 2;
      const spd = 0.07 + hSpeed * 0.11;
      vx = Math.cos(angle) * spd;
      vy = Math.sin(angle) * spd;
      ttlMs = Math.round(210 + hTtl * 140);
    }

    particles.push({
      id: `pt_${seq}`,
      x: round4(clamp(x, 0.02, 1.02)),
      y: round4(clamp(y, 0.05, 0.96)),
      vx: round4(vx),
      vy: round4(vy),
      ttlMs,
      maxTtlMs: ttlMs,
      kind,
    });
    seq += 1;
  }

  if (particles.length > MAX_PARTICLES) {
    particles.splice(0, particles.length - MAX_PARTICLES);
  }
  return seq;
}

function isUnitPickable(unit: SimFieldToken): boolean {
  if (!unit.spawned) return false;
  if (unit.state === "advancing" || unit.state === "at_barricade") return true;
  return (
    (unit.state === "repelled" || unit.state === "extracted") && unit.fadeMs > 0
  );
}

function findUnitAtPoint(
  units: readonly SimFieldToken[],
  x: number,
  y: number,
): SimFieldToken | null {
  let best: SimFieldToken | null = null;
  let bestActive = false;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const unit of units) {
    if (!isUnitPickable(unit)) continue;
    const rx = 0.045 * unit.scale;
    const ry = 0.065 * unit.scale;
    const dx = (x - unit.x) / rx;
    const dy = (y - unit.y) / ry;
    const distSq = dx * dx + dy * dy;
    if (distSq > 1) continue;

    const isActive =
      unit.state === "advancing" || unit.state === "at_barricade";

    const better =
      best === null ||
      (isActive && !bestActive) ||
      (isActive === bestActive &&
        (distSq < bestDistSq - 1e-6 ||
          (Math.abs(distSq - bestDistSq) <= 1e-6 &&
            (unit.y > best.y ||
              (unit.y === best.y && unit.id.localeCompare(best.id) < 0)))));

    if (better) {
      best = unit;
      bestActive = isActive;
      bestDistSq = distSq;
    }
  }

  return best;
}

function isActiveThreat(unit: SimFieldToken): boolean {
  return (
    unit.spawned &&
    unit.verdict !== "survivor" &&
    (unit.state === "advancing" || unit.state === "at_barricade")
  );
}

function findNearestActiveThreatWithin(
  units: readonly SimFieldToken[],
  x: number,
  y: number,
  radius: number,
): SimFieldToken | null {
  const maxDistSq = radius * radius;
  let best: SimFieldToken | null = null;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const unit of units) {
    if (!isActiveThreat(unit)) continue;
    const dx = x - unit.x;
    const dy = y - unit.y;
    const distSq = dx * dx + dy * dy;
    if (distSq > maxDistSq) continue;

    if (
      best === null ||
      distSq < bestDistSq - 1e-9 ||
      (Math.abs(distSq - bestDistSq) <= 1e-9 &&
        unit.id.localeCompare(best.id) < 0)
    ) {
      best = unit;
      bestDistSq = distSq;
    }
  }

  return best;
}

function threatPriorityScore(unit: SimFieldToken): number {
  let bonus = 0;
  if (unit.verdict === "rug") {
    bonus = unit.state === "at_barricade" || unit.x <= BARRICADE_X + 0.3 ? 0.2 : 0.08;
  } else if (unit.verdict === "copycat") {
    bonus = 0.04;
  } else if (unit.verdict === "dead") {
    bonus = 0.015;
  } else {
    bonus = 0;
  }
  const barricadeUrgency = unit.state === "at_barricade" ? 0.14 : 0;
  return unit.x - bonus - barricadeUrgency;
}

function selectAutoLookoutTarget(
  units: readonly SimFieldToken[],
): SimFieldToken | null {
  let best: SimFieldToken | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const unit of units) {
    if (!isActiveThreat(unit)) continue;
    if (unit.x > 0.94) continue;

    const score = threatPriorityScore(unit);
    if (
      best === null ||
      score < bestScore - 1e-9 ||
      (Math.abs(score - bestScore) <= 1e-9 &&
        (unit.x < best.x ||
          (unit.x === best.x && unit.id.localeCompare(best.id) < 0)))
    ) {
      best = unit;
      bestScore = score;
    }
  }

  return best;
}

function fireLookoutShotAtThreat(
  target: SimFieldToken,
  source: "lookout" | "manual",
  lookout: SimLookout,
  projectiles: SimProjectile[],
  particles: SimParticle[],
  nextSeq: number,
): number {
  // Absolute invariant: the Trench Lookout NEVER shoots a Survivor.
  if (target.verdict === "survivor") {
    return nextSeq;
  }

  let seq = nextSeq;
  const damage = source === "manual" ? 2 : 1;

  lookout.aimX = target.x;
  lookout.aimY = target.y;
  lookout.muzzleFlashMs = source === "manual" ? 110 : 85;
  lookout.shotsFired += 1;
  if (source === "manual") {
    lookout.manualClicks += 1;
  } else {
    lookout.fireCooldownMs = LOOKOUT_FIRE_COOLDOWN_MS;
  }

  projectiles.push({
    id: `proj_${seq}`,
    fromX: LOOKOUT_MUZZLE_X,
    fromY: LOOKOUT_MUZZLE_Y,
    toX: target.x,
    toY: target.y,
    ttlMs: 110,
    maxTtlMs: 110,
    source,
    verdict: target.verdict,
  });
  seq += 1;

  target.hp = Math.max(0, target.hp - damage);
  target.hitFlashMs = source === "manual" ? 140 : 120;
  if (target.state === "advancing") {
    const knockback =
      source === "manual" ? 0.032 : target.verdict === "rug" ? 0.015 : 0.022;
    target.x = round4(Math.min(0.98, target.x + knockback));
  }

  if (target.hp <= 0) {
    target.state = "repelled";
    target.fadeMs = 1200;

    if (target.verdict === "rug") {
      seq = appendParticles(
        particles,
        seq,
        "rug_burst",
        target.x,
        target.y,
        6,
        `${target.id}:repel`,
      );
      seq = appendParticles(
        particles,
        seq,
        "spark",
        target.x,
        target.y,
        2,
        `${target.id}:repelSpark`,
      );
    } else if (target.verdict === "copycat") {
      seq = appendParticles(
        particles,
        seq,
        "clone_glitch",
        target.x,
        target.y,
        6,
        `${target.id}:glitch`,
      );
    } else {
      seq = appendParticles(
        particles,
        seq,
        "dust",
        target.x,
        target.y,
        5,
        `${target.id}:dust`,
      );
    }
  } else {
    const hitKind: SimParticle["kind"] =
      target.verdict === "rug"
        ? "rug_burst"
        : target.verdict === "copycat"
          ? "clone_glitch"
          : "spark";
    seq = appendParticles(
      particles,
      seq,
      hitKind,
      target.x,
      target.y,
      source === "manual" ? 4 : 2,
      `${target.id}:hit`,
    );
  }

  return seq;
}

function finalizeSummaryFields(
  state: SimReplayState,
  lookout: SimLookout,
  units: SimFieldToken[],
  particles: SimParticle[],
  gatePulseMs: number,
  barricadeStrain: number,
  selectedTokenAddress: string | null,
  nextEntitySeq: number,
): SimReplayState {
  const cleanUnits = units.map((u) => ({
    ...u,
    hitFlashMs: 0,
  }));

  return {
    ...state,
    phase: "summary",
    clockMinute: DAY_MINUTES,
    elapsedMs: Math.max(state.elapsedMs, state.dayDurationMs),
    barricadeStrain: round4(clamp(barricadeStrain, 0, 100)),
    barricadeHitFlashMs: 0,
    gatePulseMs,
    lookout: {
      ...lookout,
      muzzleFlashMs: 0,
      fireCooldownMs: 0,
    },
    units: cleanUnits,
    projectiles: [],
    particles,
    selectedTokenAddress,
    loggedCounts: { ...state.daySummary.counts },
    nextEntitySeq,
  };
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

  const dayDurationMs =
    options.dayDurationMs && options.dayDurationMs > 0
      ? options.dayDurationMs
      : DEFAULT_DAY_DURATION_MS;

  const units = scheduleFieldTokens(sectorTokens);
  const startMinute = getInitialStartMinute(units);
  const loggedCounts = computeLoggedCounts(
    sectorTokens,
    units,
    startMinute,
    daySummary.counts,
  );

  const firstPreSpawned = units.find((u) => u.spawned) ?? null;

  return {
    phase: "replaying",
    sectorId,
    sectorLabel,
    clockMinute: startMinute,
    dayDurationMs,
    elapsedMs: Math.round((startMinute / DAY_MINUTES) * dayDurationMs),
    paused: false,
    autoWatch: true,
    speed: 1,
    barricadeStrain: 0,
    barricadeHitFlashMs: 0,
    gatePulseMs: 0,
    lookout: {
      aimX: firstPreSpawned ? firstPreSpawned.x : 0.68,
      aimY: firstPreSpawned ? firstPreSpawned.y : LOOKOUT_Y,
      muzzleFlashMs: 0,
      fireCooldownMs: 0,
      shotsFired: 0,
      manualClicks: 0,
    },
    units,
    projectiles: [],
    particles: [],
    selectedTokenAddress:
      firstPreSpawned?.token.tokenAddress ??
      sectorTokens[0]?.tokenAddress ??
      null,
    loggedCounts,
    sectorTokens,
    daySummary,
    nextEntitySeq: 1,
  };
}

export function seekReplayToMinute(
  state: SimReplayState,
  minute: number,
): SimReplayState {
  const safeMinute = Number.isFinite(minute) ? minute : 0;
  const targetMinute = clamp(safeMinute, 0, DAY_MINUTES);
  const isSummary = targetMinute >= DAY_MINUTES;
  const windowStart = targetMinute - SEEK_ACTIVE_WINDOW_MINUTES;

  const zeroMinuteUnits = state.units.filter((u) => u.spawnMinuteOfDay === 0);
  let zeroIdx = 0;

  const units: SimFieldToken[] = state.units.map((unit, index) => {
    const baseY = computeUnitBaseY(unit.token, index);
    const baseStride = round4(
      (hashStringToUnit(`${unit.token.tokenAddress}:stride`) * Math.PI * 2 +
        targetMinute * 0.13) %
        (Math.PI * 2),
    );

    if (isSummary) {
      if (unit.verdict === "survivor") {
        return {
          ...unit,
          spawned: true,
          state: "extracted",
          x: EXTRACTED_X,
          y: EXTRACTION_GATE_Y,
          hp: unit.maxHp,
          hitFlashMs: 0,
          fadeMs: 0,
          stridePhase: baseStride,
        };
      }
      return {
        ...unit,
        spawned: true,
        state: "repelled",
        x: BARRICADE_STOP_X + 0.08,
        y: baseY,
        hp: 0,
        hitFlashMs: 0,
        fadeMs: 0,
        stridePhase: baseStride,
      };
    }

    if (targetMinute === 0) {
      const initialStride = computeUnitInitialStridePhase(
        unit.token.tokenAddress,
      );
      if (unit.spawnMinuteOfDay === 0) {
        const preX = getPreSpawnX(
          zeroIdx,
          zeroMinuteUnits.length,
          unit.token.tokenAddress,
        );
        zeroIdx += 1;
        return {
          ...unit,
          spawned: true,
          state: "advancing",
          x: preX,
          y: baseY,
          hp: unit.maxHp,
          hitFlashMs: 0,
          fadeMs: 0,
          stridePhase: initialStride,
        };
      }
      return {
        ...unit,
        spawned: false,
        state: "advancing",
        x: 1.03,
        y: baseY,
        hp: unit.maxHp,
        hitFlashMs: 0,
        fadeMs: 0,
        stridePhase: initialStride,
      };
    }

    if (unit.spawnMinuteOfDay > targetMinute) {
      return {
        ...unit,
        spawned: false,
        state: "advancing",
        x: 1.03,
        y: baseY,
        hp: unit.maxHp,
        hitFlashMs: 0,
        fadeMs: 0,
        stridePhase: baseStride,
      };
    }

    if (unit.spawnMinuteOfDay >= windowStart) {
      const ageFrac = clamp(
        (targetMinute - unit.spawnMinuteOfDay) / SEEK_ACTIVE_WINDOW_MINUTES,
        0,
        1,
      );
      const minX = BARRICADE_X + 0.08;
      const maxX = 0.96;
      const speedBias = clamp((unit.speed - 0.045) / (0.16 - 0.045), 0, 1);
      const progress = clamp(ageFrac * (0.72 + speedBias * 0.28), 0, 1);
      const x = round4(clamp(maxX - progress * (maxX - minX), minX, maxX));

      let y = baseY;
      if (unit.verdict === "survivor" && x <= BARRICADE_X + 0.22) {
        const steerFrac = clamp((BARRICADE_X + 0.22 - x) / 0.22, 0, 1);
        y = round4(
          clamp(
            baseY + (EXTRACTION_GATE_Y - baseY) * steerFrac,
            ARENA_GROUND_TOP_Y,
            ARENA_GROUND_BOTTOM_Y,
          ),
        );
      }

      return {
        ...unit,
        spawned: true,
        state: "advancing",
        x,
        y,
        hp: unit.maxHp,
        hitFlashMs: 0,
        fadeMs: 0,
        stridePhase: baseStride,
      };
    }

    // Earlier than windowStart: already resolved in the day
    if (unit.verdict === "survivor") {
      return {
        ...unit,
        spawned: true,
        state: "extracted",
        x: EXTRACTED_X,
        y: EXTRACTION_GATE_Y,
        hp: unit.maxHp,
        hitFlashMs: 0,
        fadeMs: 0,
        stridePhase: baseStride,
      };
    }

    return {
      ...unit,
      spawned: true,
      state: "repelled",
      x: BARRICADE_STOP_X + 0.08,
      y: baseY,
      hp: 0,
      hitFlashMs: 0,
      fadeMs: 0,
      stridePhase: baseStride,
    };
  });

  const loggedCounts = computeLoggedCounts(
    state.sectorTokens,
    units,
    targetMinute,
    state.daySummary.counts,
  );

  const firstActive = units.find(
    (u) => u.spawned && (u.state === "advancing" || u.state === "at_barricade"),
  );

  return {
    ...state,
    phase: isSummary ? "summary" : "replaying",
    clockMinute: targetMinute,
    elapsedMs: (targetMinute / DAY_MINUTES) * state.dayDurationMs,
    barricadeStrain: 0,
    barricadeHitFlashMs: 0,
    gatePulseMs: 0,
    lookout: {
      ...state.lookout,
      aimX: firstActive ? firstActive.x : state.lookout.aimX,
      aimY: firstActive ? firstActive.y : state.lookout.aimY,
      muzzleFlashMs: 0,
      fireCooldownMs: 0,
    },
    units,
    projectiles: [],
    particles: [],
    loggedCounts,
  };
}

function applySelectionAndAim(
  state: SimReplayState,
  input?: SimInputCommand,
): { lookout: SimLookout; selectedTokenAddress: string | null } {
  const lookout: SimLookout = { ...state.lookout };
  let selectedTokenAddress = state.selectedTokenAddress;

  if (input?.aimAt) {
    lookout.aimX = clamp(input.aimAt.x, 0, 1);
    lookout.aimY = clamp(input.aimAt.y, 0, 1);
  }

  if (input?.inspectTokenAddress !== undefined) {
    if (input.inspectTokenAddress === null) {
      selectedTokenAddress = null;
    } else if (
      state.sectorTokens.some(
        (t) => t.tokenAddress === input.inspectTokenAddress,
      )
    ) {
      selectedTokenAddress = input.inspectTokenAddress;
    }
  }

  if (input?.clickAt) {
    const cx = clamp(input.clickAt.x, 0, 1);
    const cy = clamp(input.clickAt.y, 0, 1);
    lookout.aimX = cx;
    lookout.aimY = cy;
    const picked = findUnitAtPoint(state.units, cx, cy);
    if (picked) {
      selectedTokenAddress = picked.token.tokenAddress;
    }
  }

  return { lookout, selectedTokenAddress };
}

export function stepReplay(
  state: SimReplayState,
  dtMs: number,
  input?: SimInputCommand,
): SimReplayState {
  // 1. Direct timeline seek takes precedence.
  if (
    input?.seekMinute !== undefined &&
    input.seekMinute !== null &&
    Number.isFinite(input.seekMinute)
  ) {
    const sought = seekReplayToMinute(state, input.seekMinute);
    const { lookout, selectedTokenAddress } = applySelectionAndAim(sought, {
      aimAt: input.aimAt,
      inspectTokenAddress: input.inspectTokenAddress,
    });
    return {
      ...sought,
      lookout,
      selectedTokenAddress,
    };
  }

  // 2. Direct jump to End-of-Day Trench Summary.
  if (input?.jumpToSummary) {
    const { lookout, selectedTokenAddress } = applySelectionAndAim(state, {
      aimAt: input.aimAt,
      inspectTokenAddress: input.inspectTokenAddress,
    });
    return finalizeSummaryFields(
      state,
      lookout,
      state.units,
      state.particles.map((p) => ({ ...p })),
      state.gatePulseMs,
      state.barricadeStrain,
      selectedTokenAddress,
      state.nextEntitySeq,
    );
  }

  const rawDtMs = Number.isFinite(dtMs) ? clamp(dtMs, 0, MAX_DT_MS) : 0;

  // 3. Paused: freeze physics & clock, still honor inspection/aim inputs.
  if (state.paused) {
    const { lookout, selectedTokenAddress } = applySelectionAndAim(
      state,
      input,
    );
    return {
      ...state,
      lookout,
      selectedTokenAddress,
    };
  }

  // 4. Summary phase: smoothly decay residual particles, gate pulse, and fades
  //    without advancing clockMinute, firing shots, or altering loggedCounts.
  if (state.phase === "summary") {
    const { lookout, selectedTokenAddress } = applySelectionAndAim(
      state,
      input,
    );
    const dtSec = rawDtMs / 1000;

    const particles: SimParticle[] = [];
    for (const p of state.particles) {
      const nextTtl = p.ttlMs - rawDtMs;
      if (nextTtl <= 0) continue;
      const gravity = p.kind === "flare" ? -0.02 : 0.1;
      particles.push({
        ...p,
        x: round4(p.x + p.vx * dtSec),
        y: round4(p.y + p.vy * dtSec),
        vy: round4(p.vy + gravity * dtSec),
        ttlMs: nextTtl,
      });
    }

    const units = state.units.map((u) => {
      const fadeMs =
        u.state === "repelled" || u.state === "extracted"
          ? Math.max(0, u.fadeMs - rawDtMs)
          : 0;
      return {
        ...u,
        hitFlashMs: 0,
        fadeMs,
      };
    });

    return {
      ...state,
      barricadeHitFlashMs: 0,
      gatePulseMs: Math.max(0, state.gatePulseMs - rawDtMs),
      lookout: {
        ...lookout,
        muzzleFlashMs: 0,
        fireCooldownMs: 0,
      },
      units,
      projectiles: [],
      particles,
      selectedTokenAddress,
    };
  }

  // 5. Active 24-hour replay step.
  const simDtMs = rawDtMs * state.speed;
  const simDtSec = simDtMs / 1000;

  let nextSeq = state.nextEntitySeq;
  const lookout: SimLookout = {
    ...state.lookout,
    muzzleFlashMs: Math.max(0, state.lookout.muzzleFlashMs - simDtMs),
    fireCooldownMs: Math.max(0, state.lookout.fireCooldownMs - simDtMs),
  };

  let barricadeStrain = state.barricadeStrain;
  let barricadeHitFlashMs = Math.max(0, state.barricadeHitFlashMs - simDtMs);
  let gatePulseMs = Math.max(0, state.gatePulseMs - simDtMs);
  let selectedTokenAddress = state.selectedTokenAddress;

  const nextElapsedMs = state.elapsedMs + simDtMs;
  const deltaMinute =
    state.dayDurationMs > 0
      ? (simDtMs / state.dayDurationMs) * DAY_MINUTES
      : DAY_MINUTES;
  const nextClockMinute = Math.min(DAY_MINUTES, state.clockMinute + deltaMinute);

  // Decay projectiles
  const projectiles: SimProjectile[] = [];
  for (const p of state.projectiles) {
    const nextTtl = p.ttlMs - simDtMs;
    if (nextTtl > 0) {
      projectiles.push({ ...p, ttlMs: nextTtl });
    }
  }

  // Advance & prune particles
  const particles: SimParticle[] = [];
  for (const p of state.particles) {
    const nextTtl = p.ttlMs - simDtMs;
    if (nextTtl <= 0) continue;
    const gravity = p.kind === "flare" ? -0.025 : 0.11;
    particles.push({
      ...p,
      x: round4(p.x + p.vx * simDtSec),
      y: round4(p.y + p.vy * simDtSec),
      vy: round4(p.vy + gravity * simDtSec),
      ttlMs: nextTtl,
    });
  }

  // Clone units, decay flashes/fades, spawn due tokens, and advance movement
  const units: SimFieldToken[] = state.units.map((u) => ({
    ...u,
    hitFlashMs: Math.max(0, u.hitFlashMs - simDtMs),
    fadeMs:
      u.state === "repelled" || u.state === "extracted"
        ? Math.max(0, u.fadeMs - simDtMs)
        : u.fadeMs,
  }));

  let threatsAtBarricade = 0;

  for (const u of units) {
    if (!u.spawned) {
      if (u.spawnMinuteOfDay <= nextClockMinute) {
        u.spawned = true;
        u.state = "advancing";
        u.x = 1.02;
        u.hp = u.maxHp;
        u.hitFlashMs = 0;
        u.fadeMs = 0;
      } else {
        continue;
      }
    }

    if (u.state === "advancing") {
      const prevStride = u.stridePhase;
      const nextStride = prevStride + simDtSec * (u.speed * 42);
      u.stridePhase = round4(nextStride % (Math.PI * 2));
      u.x = round4(u.x - u.speed * simDtSec);

      if (u.verdict === "survivor") {
        // Gently steer toward the Extraction Gate as survivor nears the barricade
        if (u.x <= BARRICADE_X + 0.22) {
          const steerRate = u.x <= BARRICADE_X + 0.14 ? 4.5 : 2.0;
          const blend = Math.min(1, steerRate * simDtSec);
          u.y = round4(
            clamp(
              u.y + (EXTRACTION_GATE_Y - u.y) * blend,
              ARENA_GROUND_TOP_Y,
              ARENA_GROUND_BOTTOM_Y,
            ),
          );
        }

        // Periodic emerald flare trail while running toward extraction
        if (
          simDtSec > 0 &&
          Math.floor(prevStride / 3.14) !== Math.floor(nextStride / 3.14)
        ) {
          nextSeq = appendParticles(
            particles,
            nextSeq,
            "flare",
            u.x + 0.01,
            u.y - 0.015,
            1,
            `${u.id}:trail`,
          );
        }

        // Cross safely through the Extraction Gate!
        if (u.x <= BARRICADE_X) {
          u.x = EXTRACTED_X;
          u.y = EXTRACTION_GATE_Y;
          u.state = "extracted";
          u.fadeMs = 1400;
          gatePulseMs = 550;
          nextSeq = appendParticles(
            particles,
            nextSeq,
            "flare",
            BARRICADE_X - 0.02,
            EXTRACTION_GATE_Y,
            6,
            `${u.id}:extract`,
          );
        }
      } else if (u.x <= BARRICADE_STOP_X) {
        // Threat hits the sandbag barricade
        u.x = BARRICADE_STOP_X;
        u.state = "at_barricade";
        threatsAtBarricade += 1;

        if (u.verdict === "rug") {
          barricadeStrain = Math.min(100, barricadeStrain + 9);
          barricadeHitFlashMs = 150;
          nextSeq = appendParticles(
            particles,
            nextSeq,
            "rug_burst",
            BARRICADE_X + 0.01,
            u.y,
            5,
            `${u.id}:slam`,
          );
        } else if (u.verdict === "copycat") {
          barricadeStrain = Math.min(100, barricadeStrain + 4.5);
          barricadeHitFlashMs = Math.max(barricadeHitFlashMs, 110);
          nextSeq = appendParticles(
            particles,
            nextSeq,
            "clone_glitch",
            BARRICADE_X + 0.01,
            u.y,
            3,
            `${u.id}:slam`,
          );
        } else {
          barricadeStrain = Math.min(100, barricadeStrain + 2.5);
          barricadeHitFlashMs = Math.max(barricadeHitFlashMs, 90);
          nextSeq = appendParticles(
            particles,
            nextSeq,
            "dust",
            BARRICADE_X + 0.01,
            u.y,
            2,
            `${u.id}:slam`,
          );
        }
      }
    } else if (u.state === "at_barricade") {
      threatsAtBarricade += 1;
      const prevStride = u.stridePhase;
      const nextStride = prevStride + simDtSec * 6.5;
      u.stridePhase = round4(nextStride % (Math.PI * 2));

      if (u.verdict === "rug") {
        barricadeStrain = Math.min(100, barricadeStrain + 16 * simDtSec);
        if (Math.floor(prevStride / 3.14) !== Math.floor(nextStride / 3.14)) {
          barricadeHitFlashMs = 150;
          nextSeq = appendParticles(
            particles,
            nextSeq,
            "rug_burst",
            BARRICADE_X + 0.01,
            u.y,
            4,
            `${u.id}:bang`,
          );
        }
      } else if (u.verdict === "copycat") {
        barricadeStrain = Math.min(100, barricadeStrain + 8 * simDtSec);
      } else {
        barricadeStrain = Math.min(100, barricadeStrain + 4.5 * simDtSec);
      }
    }
  }

  // Barricade strain decays slowly (-6/sec) when no threat is banging on the wall.
  if (threatsAtBarricade === 0) {
    barricadeStrain = Math.max(0, barricadeStrain - 6 * simDtSec);
  }
  barricadeStrain = round4(clamp(barricadeStrain, 0, 100));

  // User pointer aim & direct inspect
  if (input?.aimAt) {
    lookout.aimX = clamp(input.aimAt.x, 0, 1);
    lookout.aimY = clamp(input.aimAt.y, 0, 1);
  }

  if (input?.inspectTokenAddress !== undefined) {
    if (input.inspectTokenAddress === null) {
      selectedTokenAddress = null;
    } else if (
      state.sectorTokens.some(
        (t) => t.tokenAddress === input.inspectTokenAddress,
      )
    ) {
      selectedTokenAddress = input.inspectTokenAddress;
    }
  }

  // Harmless optional manual click: inspect token & repel threats (NEVER shoot survivors!)
  let firedManualThisTick = false;
  if (input?.clickAt) {
    const cx = clamp(input.clickAt.x, 0, 1);
    const cy = clamp(input.clickAt.y, 0, 1);
    lookout.aimX = cx;
    lookout.aimY = cy;

    const picked = findUnitAtPoint(units, cx, cy);
    if (picked) {
      selectedTokenAddress = picked.token.tokenAddress;
      if (picked.verdict === "survivor") {
        // NEVER shoot a Survivor — only inspect & pulse a gentle emerald flare!
        nextSeq = appendParticles(
          particles,
          nextSeq,
          "flare",
          picked.x,
          picked.y,
          3,
          `${picked.id}:inspectFlare`,
        );
      } else if (
        picked.state === "advancing" ||
        picked.state === "at_barricade"
      ) {
        nextSeq = fireLookoutShotAtThreat(
          picked,
          "manual",
          lookout,
          projectiles,
          particles,
          nextSeq,
        );
        firedManualThisTick = true;
      }
    } else {
      const nearbyThreat = findNearestActiveThreatWithin(
        units,
        cx,
        cy,
        MANUAL_NEAR_THREAT_RADIUS,
      );
      if (nearbyThreat) {
        nextSeq = fireLookoutShotAtThreat(
          nearbyThreat,
          "manual",
          lookout,
          projectiles,
          particles,
          nextSeq,
        );
        firedManualThisTick = true;
      }
    }
  }

  // Watch-first Auto-Lookout: smoothly tracks and repels incoming threats
  if (state.autoWatch && !firedManualThisTick) {
    const autoTarget = selectAutoLookoutTarget(units);
    if (autoTarget) {
      if (!input?.aimAt) {
        lookout.aimX = autoTarget.x;
        lookout.aimY = autoTarget.y;
      }
      if (lookout.fireCooldownMs <= 0) {
        nextSeq = fireLookoutShotAtThreat(
          autoTarget,
          "lookout",
          lookout,
          projectiles,
          particles,
          nextSeq,
        );
      }
    }
  }

  // End-of-day transition at 24:00 (1440 UTC minutes)
  if (nextClockMinute >= DAY_MINUTES) {
    return finalizeSummaryFields(
      {
        ...state,
        elapsedMs: nextElapsedMs,
      },
      lookout,
      units,
      particles,
      gatePulseMs,
      barricadeStrain,
      selectedTokenAddress,
      nextSeq,
    );
  }

  const loggedCounts = computeLoggedCounts(
    state.sectorTokens,
    units,
    nextClockMinute,
    state.daySummary.counts,
  );

  return {
    ...state,
    phase: "replaying",
    clockMinute: nextClockMinute,
    elapsedMs: nextElapsedMs,
    barricadeStrain,
    barricadeHitFlashMs,
    gatePulseMs,
    lookout,
    units,
    projectiles,
    particles,
    selectedTokenAddress,
    loggedCounts,
    nextEntitySeq: nextSeq,
  };
}

export function pickUnitAtPoint(
  state: SimReplayState,
  x: number,
  y: number,
): { unitId: string; tokenAddress: string; verdict: TrenchVerdict } | null {
  const picked = findUnitAtPoint(state.units, x, y);
  if (!picked) return null;
  return {
    unitId: picked.id,
    tokenAddress: picked.token.tokenAddress,
    verdict: picked.verdict,
  };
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
    dayProgressPct: Math.min(
      100,
      Math.max(0, (state.clockMinute / DAY_MINUTES) * 100),
    ),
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
