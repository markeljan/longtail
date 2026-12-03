import { describe, expect, test } from "bun:test";
import type { TokenWithOutcome } from "@/lib/contracts";
import {
  classifyTrenchTokens,
  scoreTokenOutcome,
  type TrenchToken,
} from "@/lib/scoring";
import {
  ARENA_GROUND_BOTTOM_Y,
  ARENA_GROUND_TOP_Y,
  BARRICADE_X,
  DAY_MINUTES,
  DEFAULT_DAY_DURATION_MS,
  EXTRACTION_GATE_Y,
  MAX_VISUAL_UNITS,
  buildSectorSummaries,
  createInitialReplayState,
  formatClockMinute,
  getReplayHudSnapshot,
  hasActiveSummaryEffects,
  pickUnitAtPoint,
  seekReplayToMinute,
  selectVisualSectorTokens,
  stepReplay,
  type SimReplayState,
} from "@/lib/sim";
import { loadPoolListFixture } from "../scoring/fixture-loader";

const SNAPSHOT_ISO = "2026-12-01T23:00:00.000Z";

const FIXTURE_FILES = [
  "gt-dex-pumpswap-pools.json",
  "gt-dex-pump-fun-pools.json",
  "gt-dex-raydium-launchlab-pools.json",
  "gt-dex-letsbonk-fun-pools.json",
  "gt-dex-meteora-dbc-pools.json",
  "gt-dex-bags-fm-pools.json",
  "gt-dex-boop-fun-pools.json",
] as const;

function buildRealFixtureTrenchTokens(): TrenchToken[] {
  const byTokenAddress = new Map<string, TokenWithOutcome>();

  for (const file of FIXTURE_FILES) {
    const pools = loadPoolListFixture(file, SNAPSHOT_ISO);
    for (const pool of pools) {
      if (byTokenAddress.has(pool.tokenAddress)) continue;
      const outcome = scoreTokenOutcome(pool, [], SNAPSHOT_ISO);
      byTokenAddress.set(pool.tokenAddress, { ...pool, outcome });
    }
  }

  return classifyTrenchTokens([...byTokenAddress.values()], SNAPSHOT_ISO);
}

const REAL_TOKENS = buildRealFixtureTrenchTokens();
const REAL_TOKEN_BY_ADDRESS = new Map(
  REAL_TOKENS.map((t) => [t.tokenAddress, t]),
);

describe("24-Hour Day in the Trenches sector summaries & scheduling (real CoinGecko fixtures)", () => {
  test("buildSectorSummaries puts All Solana Trenches first and computes exact 5-verdict counts", () => {
    expect(REAL_TOKENS.length).toBeGreaterThan(100);

    const summaries = buildSectorSummaries(REAL_TOKENS);
    expect(summaries.length).toBe(FIXTURE_FILES.length + 1);

    const all = summaries[0];
    expect(all.id).toBe("all");
    expect(all.label).toBe("All Solana Trenches");
    expect(all.totalTokens).toBe(REAL_TOKENS.length);
    expect(
      all.survivorsCount +
        all.rugsCount +
        all.copycatsCount +
        all.deadCount +
        all.zombiesCount,
    ).toBe(all.totalTokens);

    // Every single one of the 5 forensic verdicts exists in the real fixtures
    expect(all.survivorsCount).toBeGreaterThan(0);
    expect(all.rugsCount).toBeGreaterThan(0);
    expect(all.copycatsCount).toBeGreaterThan(0);
    expect(all.deadCount).toBeGreaterThan(0);
    expect(all.zombiesCount).toBeGreaterThan(0);

    expect(all.survivalRatePct).toBeCloseTo(
      (all.survivorsCount / all.totalTokens) * 100,
      1,
    );

    // Remaining sectors sorted descending by totalTokens, then survivalRatePct
    const sectors = summaries.slice(1);
    for (let i = 1; i < sectors.length; i += 1) {
      const prev = sectors[i - 1];
      const curr = sectors[i];
      const validOrder =
        prev.totalTokens > curr.totalTokens ||
        (prev.totalTokens === curr.totalTokens &&
          prev.survivalRatePct >= curr.survivalRatePct);
      expect(validOrder).toBe(true);
    }

    // boop-fun fixture has 0 survivors and dead pools
    const boop = summaries.find((s) => s.id === "boop-fun");
    expect(boop).toBeDefined();
    expect(boop!.survivorsCount).toBe(0);
    expect(boop!.deadCount).toBeGreaterThan(0);
    expect(boop!.survivalRatePct).toBe(0);
  });

  test("initial state opens at earliest launch cluster with 4+ real units and zero early spawns (<=280)", () => {
    const state = createInitialReplayState(REAL_TOKENS, "all", {
      asOfIso: SNAPSHOT_ISO,
    });

    expect(state.phase).toBe("replaying");
    expect(state.sectorId).toBe("all");
    expect(state.sectorLabel).toBe("All Solana Trenches");
    expect(state.clockMinute).toBeGreaterThanOrEqual(0);
    expect(state.clockMinute).toBeLessThan(1440);
    expect(state.dayDurationMs).toBe(DEFAULT_DAY_DURATION_MS);
    expect(state.autoWatch).toBe(true);
    expect(state.speed).toBe(1);
    expect(state.units).toHaveLength(REAL_TOKENS.length);

    const preSpawned = state.units.filter((u) => u.spawned);
    expect(preSpawned.length).toBeGreaterThanOrEqual(4);

    for (const u of preSpawned) {
      expect(u.spawnMinuteOfDay).toBeLessThanOrEqual(state.clockMinute);
      expect(u.spawnMinuteOfDay).toBe(u.token.minuteOfDayUtc);
      expect(u.x).toBeGreaterThanOrEqual(0.72);
      expect(u.x).toBeLessThanOrEqual(0.96);
    }

    // No unit is ever spawned before its real UTC launch minute
    for (const u of state.units) {
      expect(u.spawnMinuteOfDay).toBe(u.token.minuteOfDayUtc);
      expect(u.spawned).toBe(u.spawnMinuteOfDay <= state.clockMinute);
    }

    // Every unit maps 1-to-1 to a real fixture token within contract bounds
    const seen = new Set<string>();
    for (const u of state.units) {
      const real = REAL_TOKEN_BY_ADDRESS.get(u.token.tokenAddress);
      expect(real).toBeDefined();
      expect(seen.has(u.token.tokenAddress)).toBe(false);
      seen.add(u.token.tokenAddress);

      expect(u.verdict).toBe(real!.verdict);
      expect(u.y).toBeGreaterThanOrEqual(ARENA_GROUND_TOP_Y);
      expect(u.y).toBeLessThanOrEqual(ARENA_GROUND_BOTTOM_Y);
      expect(u.scale).toBeGreaterThanOrEqual(0.85);
      expect(u.scale).toBeLessThanOrEqual(1.42);
      expect(u.spawnMinuteOfDay).toBeGreaterThanOrEqual(0);
      expect(u.spawnMinuteOfDay).toBeLessThanOrEqual(1439);

      if (u.verdict === "rug") {
        expect(u.speed).toBeGreaterThanOrEqual(0.12);
        expect(u.speed).toBeLessThanOrEqual(0.16);
        expect(u.scale).toBeGreaterThanOrEqual(1.05);
        expect(u.scale).toBeLessThanOrEqual(1.38);
        expect(u.maxHp).toBeGreaterThanOrEqual(2);
        expect(u.maxHp).toBeLessThanOrEqual(3);
      } else if (u.verdict === "copycat") {
        expect(u.speed).toBeGreaterThanOrEqual(0.09);
        expect(u.speed).toBeLessThanOrEqual(0.12);
        expect(u.maxHp).toBeGreaterThanOrEqual(1);
        expect(u.maxHp).toBeLessThanOrEqual(2);
      } else if (u.verdict === "dead") {
        expect(u.speed).toBeGreaterThanOrEqual(0.055);
        expect(u.speed).toBeLessThanOrEqual(0.08);
        expect(u.maxHp).toBe(1);
      } else if (u.verdict === "zombie") {
        expect(u.speed).toBeGreaterThanOrEqual(0.045);
        expect(u.speed).toBeLessThanOrEqual(0.068);
        expect(u.maxHp).toBeGreaterThanOrEqual(1);
        expect(u.maxHp).toBeLessThanOrEqual(2);
      } else if (u.verdict === "survivor") {
        expect(u.speed).toBeGreaterThanOrEqual(0.11);
        expect(u.speed).toBeLessThanOrEqual(0.14);
      }
    }

    // Small late-clustered sector (letsbonk-fun: 12:40-19:53 UTC) opens right at its real first launch cluster
    // while keeping every token's real UTC timestamps intact!
    const bonkState = createInitialReplayState(REAL_TOKENS, "letsbonk-fun");
    const bonkPreSpawned = bonkState.units.filter((u) => u.spawned);
    expect(bonkPreSpawned.length).toBeGreaterThanOrEqual(4);
    for (const u of bonkState.units) {
      const real = REAL_TOKEN_BY_ADDRESS.get(u.token.tokenAddress)!;
      expect(u.token.hourUtc).toBe(real.hourUtc);
      expect(u.token.minuteOfDayUtc).toBe(real.minuteOfDayUtc);
      expect(u.spawnMinuteOfDay).toBe(real.minuteOfDayUtc);
      expect(u.spawned).toBe(u.spawnMinuteOfDay <= bonkState.clockMinute);
    }
  });

  test("large sectors (>280 tokens) deterministically cap visual units to 160 while preserving 100% of survivors", () => {
    // Expand real fixtures with distinct deterministic mint addresses to exceed 280 tokens
    const expanded: TrenchToken[] = [];
    for (let copy = 0; copy < 3; copy += 1) {
      for (const token of REAL_TOKENS) {
        expanded.push({
          ...token,
          tokenAddress: `${token.tokenAddress}_c${copy}`,
        });
      }
    }
    expect(expanded.length).toBeGreaterThan(280);

    const visual = selectVisualSectorTokens(expanded);
    expect(visual.length).toBe(MAX_VISUAL_UNITS);

    const allSurvivorAddrs = expanded
      .filter((t) => t.verdict === "survivor")
      .map((t) => t.tokenAddress);
    const visualAddrs = new Set(visual.map((t) => t.tokenAddress));
    for (const addr of allSurvivorAddrs) {
      expect(visualAddrs.has(addr)).toBe(true);
    }

    // Even when visual units are capped at 160, full-day loggedCounts still matches all real sectorTokens
    const state = createInitialReplayState(expanded, "all");
    expect(state.units.length).toBe(MAX_VISUAL_UNITS);
    expect(state.sectorTokens.length).toBe(expanded.length);

    const atEnd = seekReplayToMinute(state, DAY_MINUTES);
    expect(atEnd.loggedCounts).toEqual(atEnd.daySummary.counts);
    const loggedSum = Object.values(atEnd.loggedCounts).reduce(
      (sum, n) => sum + n,
      0,
    );
    expect(loggedSum).toBe(expanded.length);
  });
});

describe("Deterministic 24-Hour Day Replay Engine mechanics", () => {
  test("stepReplay and seekReplayToMinute are 100% deterministic and strictly immutable", () => {
    const runScenario = (): SimReplayState => {
      let s = createInitialReplayState(REAL_TOKENS, "all", {
        asOfIso: SNAPSHOT_ISO,
      });
      const initialClone = structuredClone(s);

      s = stepReplay(s, 32, { aimAt: { x: 0.72, y: 0.55 } });
      expect(initialClone).toEqual(
        createInitialReplayState(REAL_TOKENS, "all", { asOfIso: SNAPSHOT_ISO }),
      );

      for (let tick = 0; tick < 60; tick += 1) {
        const threat = s.units.find(
          (u) =>
            u.spawned &&
            u.verdict !== "survivor" &&
            (u.state === "advancing" || u.state === "at_barricade"),
        );
        if (tick % 10 === 0 && threat) {
          s = stepReplay(s, 40, { clickAt: { x: threat.x, y: threat.y } });
        } else if (tick === 35) {
          const beforeSeek = structuredClone(s);
          const sought = seekReplayToMinute(s, 600);
          expect(s).toEqual(beforeSeek);
          s = sought;
        } else {
          s = stepReplay(s, 40);
        }
      }
      return s;
    };

    const runA = runScenario();
    const runB = runScenario();
    expect(runA).toEqual(runB);
    expect(runA.elapsedMs).toBeGreaterThan(0);
  });

  test("survivors cross safely through Extraction Gate and are NEVER shot by lookout or manual click", () => {
    // Use pumpswap sector (14 real survivors, 6 real rugs)
    let state = createInitialReplayState(REAL_TOKENS, "pumpswap");
    const preSurvivor = state.units.find(
      (u) => u.spawned && u.verdict === "survivor",
    );
    expect(preSurvivor).toBeDefined();

    // 1. Clicking directly on a Survivor selects it and pulses emerald flare particles,
    //    NEVER shoots it or increments shotsFired/manualClicks!
    const shotsBefore = state.lookout.shotsFired;
    const clicksBefore = state.lookout.manualClicks;
    const hpBefore = preSurvivor!.hp;

    state = stepReplay(
      { ...state, autoWatch: false },
      16,
      { clickAt: { x: preSurvivor!.x, y: preSurvivor!.y } },
    );

    const survivorAfterClick = state.units.find(
      (u) => u.id === preSurvivor!.id,
    )!;
    expect(state.selectedTokenAddress).toBe(preSurvivor!.token.tokenAddress);
    expect(state.lookout.shotsFired).toBe(shotsBefore);
    expect(state.lookout.manualClicks).toBe(clicksBefore);
    expect(state.projectiles).toHaveLength(0);
    expect(survivorAfterClick.hp).toBe(hpBefore);
    expect(survivorAfterClick.state).toBe("advancing");
    expect(state.particles.some((p) => p.kind === "flare")).toBe(true);

    // 2. Enable autoWatch and advance until survivors reach the Extraction Gate
    state = { ...state, autoWatch: true, speed: 2 };
    let sawGatePulse = false;
    let sawExtracted = false;

    for (let tick = 0; tick < 300 && state.phase === "replaying"; tick += 1) {
      state = stepReplay(state, 50);

      // Invariant: NO projectile EVER targets a survivor, NO survivor is EVER repelled
      for (const p of state.projectiles) {
        expect(p.verdict).not.toBe("survivor");
      }
      for (const u of state.units) {
        if (u.verdict === "survivor") {
          expect(u.state).not.toBe("repelled");
          expect(u.state).not.toBe("at_barricade");
          if (u.state === "extracted") {
            sawExtracted = true;
            expect(u.x).toBeCloseTo(BARRICADE_X - 0.08, 3);
            expect(u.y).toBeCloseTo(EXTRACTION_GATE_Y, 3);
          }
        }
      }
      if (state.gatePulseMs > 0) {
        sawGatePulse = true;
      }
    }

    expect(sawExtracted).toBe(true);
    expect(sawGatePulse).toBe(true);
  });

  test("threats (rugs, copycats, dead, zombies) are repelled by auto-lookout and harmless manual clicks", () => {
    // 1. Manual click repels a threat with heavy damage, tracer, and verdict burst particles
    let state: SimReplayState = {
      ...createInitialReplayState(REAL_TOKENS, "bags-fm"),
      autoWatch: false,
    };

    const targetThreat = state.units.find(
      (u) => u.spawned && u.verdict !== "survivor",
    )!;
    expect(targetThreat).toBeDefined();
    const startHp = targetThreat.hp;

    state = stepReplay(state, 16, {
      clickAt: { x: targetThreat.x, y: targetThreat.y },
    });

    const afterManual = state.units.find((u) => u.id === targetThreat.id)!;
    expect(state.selectedTokenAddress).toBe(targetThreat.token.tokenAddress);
    expect(state.lookout.manualClicks).toBe(1);
    expect(state.lookout.shotsFired).toBe(1);
    expect(afterManual.hp).toBeLessThan(startHp);
    expect(afterManual.hitFlashMs).toBeGreaterThan(0);
    expect(state.projectiles.some((p) => p.source === "manual")).toBe(true);
    expect(state.particles.length).toBeGreaterThan(0);

    // Clicking within 0.11 of another active threat fires a manual shot even off-hitbox
    const secondThreat = state.units.find(
      (u) =>
        u.spawned &&
        u.verdict !== "survivor" &&
        u.id !== targetThreat.id &&
        u.state === "advancing",
    )!;
    expect(secondThreat).toBeDefined();
    state = stepReplay(state, 16, {
      clickAt: { x: secondThreat.x + 0.075, y: secondThreat.y + 0.06 },
    });
    expect(state.lookout.manualClicks).toBe(2);
    expect(state.lookout.shotsFired).toBe(2);

    // 2. Rugs slamming the barricade raise barricadeStrain, flash barricade, and emit rug_burst
    //    WITHOUT ever aborting the 24-hour replay early!
    let rugState: SimReplayState = {
      ...createInitialReplayState(REAL_TOKENS, "meteora-dbc"),
      autoWatch: false,
      speed: 2,
    };
    let sawRugAtBarricade = false;
    let sawBarricadeFlash = false;
    let sawRugBurst = false;
    let peakStrain = 0;

    for (let tick = 0; tick < 180 && rugState.phase === "replaying"; tick += 1) {
      rugState = stepReplay(rugState, 50);
      if (
        rugState.units.some(
          (u) => u.verdict === "rug" && u.state === "at_barricade",
        )
      ) {
        sawRugAtBarricade = true;
      }
      if (rugState.barricadeHitFlashMs > 0) sawBarricadeFlash = true;
      if (rugState.particles.some((p) => p.kind === "rug_burst")) {
        sawRugBurst = true;
      }
      if (rugState.barricadeStrain > peakStrain) {
        peakStrain = rugState.barricadeStrain;
      }
    }

    expect(sawRugAtBarricade).toBe(true);
    expect(sawBarricadeFlash).toBe(true);
    expect(sawRugBurst).toBe(true);
    expect(peakStrain).toBeGreaterThan(0);
    expect(peakStrain).toBeLessThanOrEqual(100);
    // Still replaying — barricade strain NEVER aborts the 24-hour day early!
    expect(rugState.phase).toBe("replaying");
    expect(rugState.clockMinute).toBeLessThan(DAY_MINUTES);

    // 3. Auto-lookout repels threats (copycats -> clone_glitch, dead/zombies -> dust)
    let autoState: SimReplayState = {
      ...createInitialReplayState(REAL_TOKENS, "all"),
      autoWatch: true,
      speed: 4,
    };
    let sawCloneGlitch = false;
    let sawDust = false;

    for (let tick = 0; tick < 260 && autoState.phase === "replaying"; tick += 1) {
      autoState = stepReplay(autoState, 50);
      if (autoState.particles.some((p) => p.kind === "clone_glitch")) {
        sawCloneGlitch = true;
      }
      if (autoState.particles.some((p) => p.kind === "dust")) {
        sawDust = true;
      }
    }

    expect(autoState.lookout.shotsFired).toBeGreaterThan(20);
    expect(autoState.units.some((u) => u.state === "repelled")).toBe(true);
    expect(sawCloneGlitch).toBe(true);
    expect(sawDust).toBe(true);
  });

  test("paused state freezes clock and physics while honoring aim and selection without shooting", () => {
    const base = createInitialReplayState(REAL_TOKENS, "all");
    const paused: SimReplayState = { ...base, paused: true };
    const target = paused.units.find((u) => u.spawned)!;

    const next = stepReplay(paused, 80, {
      clickAt: { x: target.x, y: target.y },
    });

    expect(next.clockMinute).toBe(paused.clockMinute);
    expect(next.elapsedMs).toBe(paused.elapsedMs);
    expect(next.units[0].x).toBe(paused.units[0].x);
    expect(next.selectedTokenAddress).toBe(target.token.tokenAddress);
    expect(next.lookout.shotsFired).toBe(0);
    expect(next.lookout.manualClicks).toBe(0);
    expect(next.projectiles).toHaveLength(0);
  });

  test("seekReplayToMinute jumps accurately across 0, 720 (12:00 UTC), and 1440 (summary)", () => {
    const initial = createInitialReplayState(REAL_TOKENS, "all", {
      asOfIso: SNAPSHOT_ISO,
    });

    // Midday jump: 12:00 UTC (minute 720)
    const midday = seekReplayToMinute(initial, 720);
    expect(midday.phase).toBe("replaying");
    expect(midday.clockMinute).toBe(720);
    expect(midday.projectiles).toHaveLength(0);
    expect(midday.particles).toHaveLength(0);
    expect(midday.lookout.muzzleFlashMs).toBe(0);
    expect(midday.barricadeHitFlashMs).toBe(0);

    const activeMidday = midday.units.filter(
      (u) => u.spawned && u.state === "advancing",
    );
    expect(activeMidday.length).toBeGreaterThan(0);
    for (const u of activeMidday) {
      expect(u.spawnMinuteOfDay).toBeGreaterThanOrEqual(720 - 90);
      expect(u.spawnMinuteOfDay).toBeLessThanOrEqual(720);
      expect(u.x).toBeGreaterThanOrEqual(BARRICADE_X + 0.08);
      expect(u.x).toBeLessThanOrEqual(0.96);
    }

    const middayLoggedTotal = Object.values(midday.loggedCounts).reduce(
      (s, n) => s + n,
      0,
    );
    expect(middayLoggedTotal).toBeGreaterThan(0);
    expect(middayLoggedTotal).toBeLessThan(REAL_TOKENS.length);

    // Seeking via stepReplay input.seekMinute matches seekReplayToMinute
    const viaInput = stepReplay(initial, 50, { seekMinute: 720 });
    expect(viaInput.clockMinute).toBe(720);
    expect(viaInput.units).toEqual(midday.units);
    expect(viaInput.loggedCounts).toEqual(midday.loggedCounts);

    // Jump back to 0:00 spawns strictly only tokens launched at 00:00 UTC (zero early spawns)
    const backToZero = seekReplayToMinute(midday, 0);
    expect(backToZero.phase).toBe("replaying");
    expect(backToZero.clockMinute).toBe(0);
    for (const u of backToZero.units) {
      expect(u.spawned).toBe(u.spawnMinuteOfDay === 0);
    }

    // Jump to 24:00 (1440): clean summary phase with exact counts
    const endOfDay = seekReplayToMinute(midday, 1440);
    expect(endOfDay.phase).toBe("summary");
    expect(endOfDay.clockMinute).toBe(1440);
    expect(endOfDay.loggedCounts).toEqual(endOfDay.daySummary.counts);
    expect(hasActiveSummaryEffects(endOfDay)).toBe(false);
  });

  test("reaching 24:00 transitions cleanly to summary, clears flashes immediately, and settles residual effects", () => {
    let state: SimReplayState = {
      ...createInitialReplayState(REAL_TOKENS, "all", {
        asOfIso: SNAPSHOT_ISO,
      }),
      speed: 4,
    };

    let ticks = 0;
    while (state.phase === "replaying" && ticks < 400) {
      state = stepReplay(state, 50);
      ticks += 1;
    }

    expect(state.phase).toBe("summary");
    expect(state.clockMinute).toBe(DAY_MINUTES);
    expect(state.loggedCounts).toEqual(state.daySummary.counts);

    // Zero frozen flashes or mid-air projectiles at summary transition
    expect(state.lookout.muzzleFlashMs).toBe(0);
    expect(state.barricadeHitFlashMs).toBe(0);
    expect(state.projectiles).toHaveLength(0);
    expect(state.units.every((u) => u.hitFlashMs === 0)).toBe(true);

    // Stepping during summary settles remaining particles, gatePulseMs, and fades to 0
    // without advancing clockMinute, firing shots, or mutating loggedCounts/daySummary
    const shotsAtSummary = state.lookout.shotsFired;
    const summarySnapshot = structuredClone(state.daySummary);
    const loggedAtSummary = { ...state.loggedCounts };

    for (let i = 0; i < 60; i += 1) {
      state = stepReplay(state, 50);
    }

    expect(state.phase).toBe("summary");
    expect(state.clockMinute).toBe(DAY_MINUTES);
    expect(state.lookout.shotsFired).toBe(shotsAtSummary);
    expect(state.loggedCounts).toEqual(loggedAtSummary);
    expect(state.daySummary).toEqual(summarySnapshot);
    expect(state.particles).toHaveLength(0);
    expect(state.projectiles).toHaveLength(0);
    expect(state.gatePulseMs).toBe(0);
    expect(
      state.units.every(
        (u) =>
          u.hitFlashMs === 0 &&
          ((u.state !== "repelled" && u.state !== "extracted") ||
            u.fadeMs === 0),
      ),
    ).toBe(true);
    expect(hasActiveSummaryEffects(state)).toBe(false);

    // jumpToSummary command also transitions cleanly
    const mid = seekReplayToMinute(
      createInitialReplayState(REAL_TOKENS, "all"),
      400,
    );
    const jumped = stepReplay(mid, 16, { jumpToSummary: true });
    expect(jumped.phase).toBe("summary");
    expect(jumped.clockMinute).toBe(DAY_MINUTES);
    expect(jumped.loggedCounts).toEqual(jumped.daySummary.counts);
    expect(jumped.projectiles).toHaveLength(0);
    expect(jumped.lookout.muzzleFlashMs).toBe(0);
  });

  test("pickUnitAtPoint and getReplayHudSnapshot match state accurately", () => {
    const state = createInitialReplayState(REAL_TOKENS, "all", {
      asOfIso: SNAPSHOT_ISO,
    });

    const activeUnit = state.units.find((u) => u.spawned)!;
    const picked = pickUnitAtPoint(
      state,
      activeUnit.x + 0.015,
      activeUnit.y - 0.01,
    );
    expect(picked).not.toBeNull();
    expect(picked!.unitId).toBe(activeUnit.id);
    expect(picked!.tokenAddress).toBe(activeUnit.token.tokenAddress);
    expect(picked!.verdict).toBe(activeUnit.verdict);

    // Empty sky returns null
    expect(pickUnitAtPoint(state, 0.5, 0.05)).toBeNull();

    const hud = getReplayHudSnapshot(state);
    expect(hud.phase).toBe("replaying");
    expect(hud.sectorId).toBe("all");
    expect(hud.sectorLabel).toBe("All Solana Trenches");
    expect(hud.clockMinute).toBe(state.clockMinute);
    expect(hud.clockLabel).toBe(formatClockMinute(state.clockMinute));
    expect(hud.dayProgressPct).toBeCloseTo((state.clockMinute / 1440) * 100, 3);
    expect(hud.activeUnitsCount).toBe(
      state.units.filter((u) => u.spawned).length,
    );
    expect(hud.totalTokensInSector).toBe(REAL_TOKENS.length);
    expect(hud.loggedTotalCount).toBe(hud.activeUnitsCount);
    expect(hud.finalCounts).toEqual(state.daySummary.counts);
    expect(hud.survivalRatePct).toBe(state.daySummary.survivalRatePct);
    expect(hud.barricadeStrain).toBe(0);
    expect(hud.lookoutShotsFired).toBe(0);

    expect(formatClockMinute(0)).toBe("00:00");
    expect(formatClockMinute(75)).toBe("01:15");
    expect(formatClockMinute(720)).toBe("12:00");
    expect(formatClockMinute(1440)).toBe("24:00");
  });

  test("empty token list replays cleanly without throwing", () => {
    let state = createInitialReplayState([], "all");
    expect(state.units).toHaveLength(0);
    expect(state.selectedTokenAddress).toBeNull();
    expect(pickUnitAtPoint(state, 0.5, 0.6)).toBeNull();

    state = stepReplay(state, 100, { jumpToSummary: true });
    expect(state.phase).toBe("summary");
    expect(state.clockMinute).toBe(DAY_MINUTES);
    expect(hasActiveSummaryEffects(state)).toBe(false);
  });
});
