import { describe, expect, test } from "bun:test";
import {
  LAUNCHPAD_BY_SLUG,
  type TokenPoolRecord,
} from "@/lib/contracts";
import { scoreTokenOutcome } from "@/lib/scoring";
import {
  BARRICADE_X,
  MAX_DEFENDER_SLOTS,
  MAX_HOSTILES_PER_WAVE,
  buildSectorSummaries,
  buildWavesForSector,
  createInitialSimState,
  getSimHudSnapshot,
  pickUnitAtPoint,
  stepSimulation,
  type SimState,
  type SimTokenPayload,
} from "@/lib/sim";
import { loadPoolListFixture } from "../scoring/fixture-loader";

const SNAPSHOT_ISO = "2026-12-01T23:00:00Z";

const FIXTURE_FILES = [
  "gt-dex-pumpswap-pools.json",
  "gt-dex-pump-fun-pools.json",
  "gt-dex-raydium-launchlab-pools.json",
  "gt-dex-letsbonk-fun-pools.json",
  "gt-dex-meteora-dbc-pools.json",
  "gt-dex-boop-fun-pools.json",
] as const;

function buildRealFixtureSimTokens(): SimTokenPayload[] {
  const byTokenAddress = new Map<string, TokenPoolRecord>();

  for (const file of FIXTURE_FILES) {
    const pools = loadPoolListFixture(file, SNAPSHOT_ISO);
    for (const pool of pools) {
      if (!byTokenAddress.has(pool.tokenAddress)) {
        byTokenAddress.set(pool.tokenAddress, pool);
      }
    }
  }

  const payloads: SimTokenPayload[] = [];
  for (const record of byTokenAddress.values()) {
    const outcome = scoreTokenOutcome(record, [], SNAPSHOT_ISO);
    const lp = LAUNCHPAD_BY_SLUG[record.launchpadSlug];
    payloads.push({
      tokenAddress: record.tokenAddress,
      poolAddress: record.poolAddress,
      launchpadSlug: record.launchpadSlug,
      launchpadName: lp?.shortName ?? record.launchpadSlug,
      symbol: record.symbol,
      name: record.name,
      imageUrl: record.imageUrl,
      outcomeClass: outcome.outcomeClass,
      score: outcome.score,
      reserveUsd: record.reserveUsd,
      volume24hUsd: record.volume24hUsd,
      effectiveValuationUsd: record.effectiveValuationUsd,
      peakValuationUsd: outcome.peakValuationUsd,
      athDrawdownPct: outcome.athDrawdownPct,
      txTotal24h: record.txBuys24h + record.txSells24h,
      ageDays: outcome.ageDays,
      estimatedDaysToDeath: outcome.estimatedDaysToDeath,
      cohortDay: outcome.cohortDay,
      cohortWeek: outcome.cohortWeek,
      holdersCount: record.securityAndHolders?.holdersCount ?? null,
      hasTop40Holders: false,
      graduationCompleted:
        record.securityAndHolders?.graduationCompleted ?? null,
    });
  }

  return payloads;
}

const REAL_TOKENS = buildRealFixtureSimTokens();
const REAL_TOKEN_BY_ADDRESS = new Map(
  REAL_TOKENS.map((t) => [t.tokenAddress, t]),
);

describe("Launchpad Survival simulation wave builder (real CoinGecko fixtures)", () => {
  test("buildSectorSummaries puts All Solana Perimeter first and computes exact counts", () => {
    expect(REAL_TOKENS.length).toBeGreaterThan(50);

    const summaries = buildSectorSummaries(REAL_TOKENS);
    expect(summaries.length).toBe(FIXTURE_FILES.length + 1);

    const all = summaries[0];
    expect(all.id).toBe("all");
    expect(all.label).toBe("All Solana Perimeter");
    expect(all.totalTokens).toBe(REAL_TOKENS.length);
    expect(
      all.defendersCount + all.crawlersCount + all.walkersCount,
    ).toBe(all.totalTokens);
    expect(all.medianScore).not.toBeNull();
    expect(all.overrunPct).toBeCloseTo(
      ((all.crawlersCount + all.walkersCount) / all.totalTokens) * 100,
      1,
    );

    // Remaining sectors sorted by totalTokens desc, then medianScore desc
    const sectors = summaries.slice(1);
    for (let i = 1; i < sectors.length; i += 1) {
      const prev = sectors[i - 1];
      const curr = sectors[i];
      const validOrder =
        prev.totalTokens > curr.totalTokens ||
        (prev.totalTokens === curr.totalTokens &&
          (prev.medianScore ?? -1) >= (curr.medianScore ?? -1));
      expect(validOrder).toBe(true);
    }

    // boop-fun fixture is historically dead/overrun with 0 defenders
    const boop = summaries.find((s) => s.id === "boop-fun");
    expect(boop).toBeDefined();
    expect(boop!.defendersCount).toBe(0);
    expect(boop!.walkersCount).toBeGreaterThan(0);
    expect(boop!.overrunPct).toBe(100);
  });

  test("buildWavesForSector partitions all hostiles 1-to-1 into <= 24-unit waves and caps defender slots to 6", () => {
    const waves = buildWavesForSector(REAL_TOKENS, "all");
    expect(waves.length).toBeGreaterThan(1);

    const expectedHostiles = REAL_TOKENS.filter(
      (t) => t.outcomeClass === "dead" || t.outcomeClass === "zombie",
    );
    const seenHostileAddresses = new Set<string>();

    for (let idx = 0; idx < waves.length; idx += 1) {
      const wave = waves[idx];
      expect(wave.waveNumber).toBe(idx + 1);
      expect(wave.sectorId).toBe("all");
      expect(wave.sectorLabel).toBe("All Solana Perimeter");
      expect(wave.cohortLabel.length).toBeGreaterThan(0);
      expect(wave.totalTokensInSector).toBe(REAL_TOKENS.length);
      expect(wave.defenders.length).toBeLessThanOrEqual(MAX_DEFENDER_SLOTS);
      expect(wave.hostiles.length).toBeGreaterThan(0);
      expect(wave.hostiles.length).toBeLessThanOrEqual(MAX_HOSTILES_PER_WAVE);

      for (const h of wave.hostiles) {
        expect(seenHostileAddresses.has(h.tokenAddress)).toBe(false);
        seenHostileAddresses.add(h.tokenAddress);
      }
    }

    expect(seenHostileAddresses.size).toBe(expectedHostiles.length);

    // Zero-defender sector (boop-fun) remains 100% playable
    const boopWaves = buildWavesForSector(REAL_TOKENS, "boop-fun");
    expect(boopWaves.length).toBeGreaterThanOrEqual(1);
    expect(boopWaves[0].defenders).toHaveLength(0);
    expect(boopWaves[0].hostiles.length).toBeGreaterThan(0);
  });
});

describe("Deterministic simulation engine & mechanics", () => {
  test("initial state pre-spawns 3-5 real hostiles at t=0 and maps every unit 1-to-1 to fixture tokens", () => {
    const state = createInitialSimState(REAL_TOKENS, "all", 1);

    expect(state.phase).toBe("wave");
    expect(state.sectorId).toBe("all");
    expect(state.waveNumber).toBe(1);
    expect(state.totalWavesInSector).toBeGreaterThan(1);
    expect(state.defenders.length).toBeGreaterThan(0);
    expect(state.defenders.length).toBeLessThanOrEqual(MAX_DEFENDER_SLOTS);
    expect(state.hostiles.length).toBeGreaterThan(0);
    expect(state.hostiles.length).toBeLessThanOrEqual(MAX_HOSTILES_PER_WAVE);

    const preSpawned = state.hostiles.filter((h) => h.spawned);
    expect(preSpawned.length).toBeGreaterThanOrEqual(3);
    expect(preSpawned.length).toBeLessThanOrEqual(5);

    for (const h of preSpawned) {
      expect(h.spawnAtMs).toBe(0);
      expect(h.x).toBeGreaterThanOrEqual(0.76);
      expect(h.x).toBeLessThanOrEqual(0.96);
    }

    const queued = state.hostiles.filter((h) => !h.spawned);
    for (let i = 0; i < queued.length; i += 1) {
      expect(queued[i].spawnAtMs).toBe((i + 1) * 280);
    }

    // Validate every defender maps 1-to-1 to a real fixture token within contract bounds
    for (const d of state.defenders) {
      const real = REAL_TOKEN_BY_ADDRESS.get(d.token.tokenAddress);
      expect(real).toBeDefined();
      expect(d.token.symbol).toBe(real!.symbol);
      expect(["thriving", "surviving"]).toContain(d.token.outcomeClass);
      expect(d.y).toBeGreaterThanOrEqual(0.42);
      expect(d.y).toBeLessThanOrEqual(0.84);
      expect(d.fireCooldownMs).toBeGreaterThanOrEqual(650);
      expect(d.fireCooldownMs).toBeLessThanOrEqual(1600);
      expect(d.damagePerShot).toBeGreaterThanOrEqual(16);
      expect(d.damagePerShot).toBeLessThanOrEqual(42);
    }

    // Validate every hostile maps 1-to-1 to a real fixture token within contract bounds
    for (const h of state.hostiles) {
      const real = REAL_TOKEN_BY_ADDRESS.get(h.token.tokenAddress);
      expect(real).toBeDefined();
      expect(h.token.symbol).toBe(real!.symbol);
      expect(h.role).toBe(real!.outcomeClass === "dead" ? "walker" : "crawler");
      expect(h.y).toBeGreaterThanOrEqual(0.42);
      expect(h.y).toBeLessThanOrEqual(0.88);
      expect(h.scale).toBeGreaterThanOrEqual(0.85);
      expect(h.scale).toBeLessThanOrEqual(1.45);
      expect(h.speed).toBeGreaterThanOrEqual(0.032);
      expect(h.speed).toBeLessThanOrEqual(0.068);
      expect(h.attackDps).toBeGreaterThanOrEqual(3.5);
      expect(h.attackDps).toBeLessThanOrEqual(9.5);
      if (h.role === "walker") {
        expect(h.maxHp).toBeGreaterThanOrEqual(35);
        expect(h.maxHp).toBeLessThanOrEqual(120);
      } else {
        expect(h.maxHp).toBeGreaterThanOrEqual(28);
        expect(h.maxHp).toBeLessThanOrEqual(85);
      }
    }
  });

  test("simulation is 100% deterministic and pure (never mutates prior state)", () => {
    const runScenario = (): SimState => {
      let s = createInitialSimState(REAL_TOKENS, "all", 1);
      const initialSnapshot = structuredClone(s);

      s = stepSimulation(s, 32, { aimAt: { x: 0.72, y: 0.55 } });
      expect(initialSnapshot).toEqual(createInitialSimState(REAL_TOKENS, "all", 1));

      for (let tick = 0; tick < 80; tick += 1) {
        const target = s.hostiles.find(
          (h) => h.spawned && h.state !== "neutralized",
        );
        if (tick % 7 === 0 && target) {
          s = stepSimulation(s, 40, { shootAt: { x: target.x, y: target.y } });
        } else if (tick === 25) {
          s = stepSimulation(s, 40, { reload: true });
        } else {
          s = stepSimulation(s, 40);
        }
      }
      return s;
    };

    const runA = runScenario();
    const runB = runScenario();
    expect(runA).toEqual(runB);
    expect(runA.elapsedMs).toBeGreaterThan(0);
  });

  test("manual shooting damages/neutralizes hostiles, consumes ammo, triggers reload, and tracks accuracy", () => {
    let state: SimState = {
      ...createInitialSimState(REAL_TOKENS, "boop-fun", 1),
      autoDefend: false,
    };

    const initialTarget = state.hostiles.find((h) => h.spawned)!;
    expect(initialTarget).toBeDefined();
    const initialHp = initialTarget.hp;
    const initialX = initialTarget.x;

    // 1. Direct manual shot hits target, knocks it back, spawns tracer + particles
    state = stepSimulation(state, 16, {
      shootAt: { x: initialTarget.x, y: initialTarget.y },
    });
    const afterHit = state.hostiles.find((h) => h.id === initialTarget.id)!;
    expect(afterHit.hp).toBeLessThan(initialHp);
    expect(afterHit.hitFlashMs).toBeGreaterThan(0);
    expect(afterHit.x).toBeGreaterThan(initialX);
    expect(state.playerAmmo).toBe(state.playerMaxAmmo - 1);
    expect(state.playerShotsFired).toBe(1);
    expect(state.playerHits).toBe(1);
    expect(state.projectiles.some((p) => p.source === "player")).toBe(true);
    expect(state.particles.length).toBeGreaterThan(0);

    // 2. Keep firing at the same target until neutralized
    let safety = 0;
    while (
      state.hostiles.find((h) => h.id === initialTarget.id)!.state !==
        "neutralized" &&
      safety < 10
    ) {
      const t = state.hostiles.find((h) => h.id === initialTarget.id)!;
      state = stepSimulation(state, 16, { shootAt: { x: t.x, y: t.y } });
      safety += 1;
    }
    const neutralized = state.hostiles.find((h) => h.id === initialTarget.id)!;
    expect(neutralized.state).toBe("neutralized");
    expect(neutralized.hp).toBe(0);
    expect(neutralized.fadeMs).toBe(1400);

    // 3. Fire missed shots into empty sky until magazine hits 0 -> auto-reload triggers
    const hitsBeforeMisses = state.playerHits;
    while (state.playerAmmo > 0) {
      state = stepSimulation(state, 16, { shootAt: { x: 0.92, y: 0.08 } });
    }
    expect(state.playerAmmo).toBe(0);
    expect(state.playerReloadMs).toBe(1100);
    expect(state.playerHits).toBe(hitsBeforeMisses);
    expect(state.playerShotsFired).toBe(state.playerMaxAmmo);

    // Cannot shoot while reloading
    const shotsWhileReloading = state.playerShotsFired;
    state = stepSimulation(state, 50, { shootAt: { x: 0.92, y: 0.08 } });
    expect(state.playerShotsFired).toBe(shotsWhileReloading);
    expect(state.playerReloadMs).toBeGreaterThan(0);

    // Advance past 1100ms reload -> full magazine restored
    for (let i = 0; i < 15; i += 1) {
      state = stepSimulation(state, 100);
    }
    expect(state.playerReloadMs).toBe(0);
    expect(state.playerAmmo).toBe(state.playerMaxAmmo);
  });

  test("paused state freezes physics while still honoring aimAt and inspectAt", () => {
    const base = createInitialSimState(REAL_TOKENS, "all", 1);
    const paused: SimState = { ...base, paused: true };
    const defender = paused.defenders[0];
    expect(defender).toBeDefined();

    const next = stepSimulation(paused, 50, {
      aimAt: { x: 0.44, y: 0.52 },
      inspectAt: { x: BARRICADE_X - 0.05, y: defender.y },
    });

    expect(next.elapsedMs).toBe(0);
    expect(next.hostiles[0].x).toBe(paused.hostiles[0].x);
    expect(next.playerAimX).toBe(0.44);
    expect(next.playerAimY).toBe(0.52);
    expect(next.selectedTokenAddress).toBe(defender.token.tokenAddress);
  });

  test("wave reaches dawn cleanly on victory (barricadeHeld: true) with exact real debrief counts and OG path", () => {
    let state: SimState = {
      ...createInitialSimState(REAL_TOKENS, "all", 1),
      autoDefend: true,
      speed: 2,
    };

    let ticks = 0;
    while (state.phase === "wave" && ticks < 2000) {
      state = stepSimulation(state, 50);
      ticks += 1;
    }

    expect(state.phase).toBe("dawn");
    expect(state.dawnDebrief).not.toBeNull();

    const debrief = state.dawnDebrief!;
    expect(debrief.barricadeHeld).toBe(true);
    expect(debrief.barricadeIntegrityPct).toBeGreaterThan(0);
    expect(debrief.neutralizedCount).toBe(state.hostiles.length);
    expect(debrief.ogCardPath).toBe("/api/og/cohort/latest");
    expect(debrief.shotsFired).toBe(state.playerShotsFired);
    expect(debrief.accuracyPct).toBeGreaterThan(0);
    expect(debrief.topDefender).not.toBeNull();
    expect(REAL_TOKEN_BY_ADDRESS.has(debrief.topDefender!.tokenAddress)).toBe(
      true,
    );
    expect(debrief.deadliestHostile).not.toBeNull();
    expect(
      REAL_TOKEN_BY_ADDRESS.has(debrief.deadliestHostile!.tokenAddress),
    ).toBe(true);

    // Debrief real counts MUST reflect ALL tokens in the sector, not capped wave counts
    const expectedThriving = REAL_TOKENS.filter(
      (t) => t.outcomeClass === "thriving",
    ).length;
    const expectedSurviving = REAL_TOKENS.filter(
      (t) => t.outcomeClass === "surviving",
    ).length;
    const expectedZombie = REAL_TOKENS.filter(
      (t) => t.outcomeClass === "zombie",
    ).length;
    const expectedDead = REAL_TOKENS.filter(
      (t) => t.outcomeClass === "dead",
    ).length;

    expect(debrief.realTotalTokens).toBe(REAL_TOKENS.length);
    expect(debrief.realThrivingCount).toBe(expectedThriving);
    expect(debrief.realSurvivingCount).toBe(expectedSurviving);
    expect(debrief.realZombieCount).toBe(expectedZombie);
    expect(debrief.realDeadCount).toBe(expectedDead);

    // Dawn immediately clears instantaneous muzzle flashes, barricade flashes, and mid-air tracers
    expect(state.playerMuzzleFlashMs).toBe(0);
    expect(state.barricadeHitFlashMs).toBe(0);
    expect(state.projectiles).toHaveLength(0);
    expect(state.defenders.every((d) => d.muzzleFlashMs === 0)).toBe(true);
    expect(state.hostiles.every((h) => h.hitFlashMs === 0)).toBe(true);

    // Stepping during dawn smoothly decays remaining particles and corpse fade timers
    // without altering elapsedMs, barricadeHp, or debrief counters.
    const elapsedAtDawn = state.elapsedMs;
    const hpAtDawn = state.barricadeHp;
    const shotsAtDawn = state.playerShotsFired;
    for (let i = 0; i < 40; i++) {
      state = stepSimulation(state, 50);
    }
    expect(state.phase).toBe("dawn");
    expect(state.elapsedMs).toBe(elapsedAtDawn);
    expect(state.barricadeHp).toBe(hpAtDawn);
    expect(state.playerShotsFired).toBe(shotsAtDawn);
    expect(state.particles).toHaveLength(0);
    expect(state.projectiles).toHaveLength(0);
    expect(state.hostiles.every((h) => h.fadeMs === 0)).toBe(true);
  });

  test("wave reaches dawn cleanly on barricade breach (barricadeHeld: false) with zero-defender sector", () => {
    let state: SimState = {
      ...createInitialSimState(REAL_TOKENS, "boop-fun", 1),
      autoDefend: false,
      speed: 4,
    };
    expect(state.defenders).toHaveLength(0);

    let sawAttacking = false;
    let sawHitFlash = false;
    let ticks = 0;

    while (state.phase === "wave" && ticks < 2000) {
      state = stepSimulation(state, 50);
      if (state.hostiles.some((h) => h.state === "attacking")) {
        sawAttacking = true;
      }
      if (state.barricadeHitFlashMs > 0) {
        sawHitFlash = true;
      }
      ticks += 1;
    }

    expect(sawAttacking).toBe(true);
    expect(sawHitFlash).toBe(true);
    expect(state.phase).toBe("dawn");
    expect(state.barricadeHp).toBe(0);
    expect(state.dawnDebrief).not.toBeNull();

    const debrief = state.dawnDebrief!;
    expect(debrief.barricadeHeld).toBe(false);
    expect(debrief.barricadeIntegrityPct).toBe(0);
    expect(debrief.topDefender).toBeNull();
    expect(debrief.deadliestHostile).not.toBeNull();
    expect(debrief.ogCardPath).toBe("/api/og/launchpad/boop-fun");

    const boopTokens = REAL_TOKENS.filter(
      (t) => t.launchpadSlug === "boop-fun",
    );
    expect(debrief.realTotalTokens).toBe(boopTokens.length);
    expect(debrief.realDeadCount).toBe(
      boopTokens.filter((t) => t.outcomeClass === "dead").length,
    );
    expect(debrief.realThrivingCount + debrief.realSurvivingCount).toBe(0);
  });

  test("pickUnitAtPoint selects real hostiles and defenders accurately and getSimHudSnapshot matches state", () => {
    const state = createInitialSimState(REAL_TOKENS, "all", 1);

    const spawnedHostile = state.hostiles.find((h) => h.spawned)!;
    const pickedHostile = pickUnitAtPoint(
      state,
      spawnedHostile.x + 0.02,
      spawnedHostile.y - 0.01,
    );
    expect(pickedHostile).not.toBeNull();
    expect(pickedHostile!.tokenAddress).toBe(spawnedHostile.token.tokenAddress);

    const defender = state.defenders[0]!;
    const pickedDefender = pickUnitAtPoint(
      state,
      BARRICADE_X - 0.05,
      defender.y + 0.015,
    );
    expect(pickedDefender).not.toBeNull();
    expect(pickedDefender!.tokenAddress).toBe(defender.token.tokenAddress);

    // Empty sky returns null
    expect(pickUnitAtPoint(state, 0.5, 0.05)).toBeNull();

    const hud = getSimHudSnapshot(state);
    expect(hud.phase).toBe("wave");
    expect(hud.sectorId).toBe("all");
    expect(hud.barricadeIntegrityPct).toBe(100);
    expect(hud.defendersCount).toBe(state.defenders.length);
    expect(hud.activeHostilesCount).toBe(
      state.hostiles.filter((h) => h.spawned).length,
    );
    expect(hud.remainingHostilesCount).toBe(state.hostiles.length);
    expect(hud.neutralizedHostilesCount).toBe(0);
    expect(hud.reloading).toBe(false);
    expect(hud.realDeadCount + hud.realZombieCount + hud.realAliveCount).toBe(
      REAL_TOKENS.length,
    );
  });
});
