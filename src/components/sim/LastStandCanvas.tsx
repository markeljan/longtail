"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import {
  BARRICADE_X,
  EXTRACTION_GATE_Y,
  type LastStandCanvasProps,
  type SimReplayState,
} from "@/lib/sim/contracts";
import { formatClockMinute } from "@/lib/sim/waves";
import { createLastStandAudio } from "./audio";
import {
  arenaPoint,
  arenaX,
  clamp,
  COMMAND_DECK,
  createArenaView,
  drawBreachSparks,
  drawCommandPerch,
  drawFieldSprite,
  drawGate,
  drawGlow,
  drawMuzzleFlash,
  drawParticle,
  drawRifleman,
  drawTargetBracket,
  drawTokenTag,
  drawTracer,
  drawWallCourse,
  fieldSprites,
  hashSeed,
  INK,
  MONO,
  SMALL_MONO,
  paintAmbient,
  paintBackdrop,
  paintDaylight,
  paintVeil,
  resetTextMetrics,
  riflemanMuzzle,
  riflemanShoulder,
  searchlight,
  tokenTag,
  type ArenaView,
  type FieldSprite,
  type SpriteBounds,
} from "./sprites";

type Context = CanvasRenderingContext2D;
type Point = { x: number; y: number };
type Hit = { sprite: FieldSprite; bounds: SpriteBounds };

function contains(box: SpriteBounds, p: Point) {
  return (
    p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h
  );
}

function hitTest(hits: Hit[], p: Point) {
  for (let i = hits.length - 1; i >= 0; i--) {
    if (contains(hits[i].bounds, p)) return hits[i].sprite;
  }
}

function placeTag(
  view: ArenaView,
  body: SpriteBounds,
  w: number,
  h: number,
  used: SpriteBounds[],
) {
  const start = clamp(Math.round(body.x + (body.w - w) / 2), 3, view.w - w - 3);
  const idealY = Math.round(body.y - h - 6);
  // Shared rows keep even a tightly packed group readable at phone width.
  const rows = Array.from(
    { length: Math.floor((view.h - 8) / (h + 3)) },
    (_, i) => 4 + i * (h + 3),
  );
  rows.sort((a, b) => Math.abs(a - idealY) - Math.abs(b - idealY));
  let best: SpriteBounds | undefined;
  let bestDistance = Infinity;
  for (const y of rows) {
    const dy = (y - idealY) ** 2 * 1.5;
    if (dy >= bestDistance) continue;
    const occupied = used
      .filter((box) => box.y < y + h + 2 && box.y + box.h + 2 > y)
      .sort((a, b) => a.x - b.x);
    let left = 3;
    for (let i = 0; i <= occupied.length; i++) {
      const right = (occupied[i]?.x ?? view.w) - 3 - w;
      if (left <= right) {
        const x = clamp(start, left, right);
        const distance = dy + (x - start) ** 2;
        if (distance < bestDistance) {
          best = { x, y, w, h };
          bestDistance = distance;
        }
      }
      if (occupied[i]) left = Math.max(left, occupied[i].x + occupied[i].w + 3);
    }
  }
  return best;
}

function drawLabels(
  ctx: Context,
  view: ArenaView,
  sprites: FieldSprite[],
  selected: string | null,
  hovered?: string,
) {
  const nearest = sprites.slice().sort((a, b) => a.unit.x - b.unit.x);
  const active = nearest.filter(
    ({ unit }) => unit.state === "advancing" || unit.state === "at_barricade",
  );
  const candidates = new Set<FieldSprite>();
  const add = (sprite?: FieldSprite) => {
    if (sprite) candidates.add(sprite);
  };
  add(nearest.find(({ unit }) => unit.token.tokenAddress === selected));
  nearest.filter(({ unit }) => unit.verdict === "survivor").forEach(add);
  add(active.find(({ unit }) => unit.verdict === "rug"));
  add(active.find(({ unit }) => unit.verdict === "copycat"));
  active.slice(0, 10).forEach(add);
  add(nearest.find(({ unit }) => unit.id === hovered));

  const used: SpriteBounds[] = [
    { x: 6, y: 5, w: 201, h: 30 },
    { x: view.w - 164, y: view.h - 22, w: 164, h: 22 },
  ];
  const hits: Hit[] = [];
  const labels = [];
  for (const sprite of candidates) {
    const { unit, bounds } = sprite;
    const label = tokenTag(ctx, unit);
    const box = placeTag(view, bounds, label.w, label.h, used);
    if (!box) continue;
    used.push(box);
    const anchorX = clamp(sprite.pose.x, box.x + 4, box.x + box.w - 4);
    ctx.beginPath();
    ctx.moveTo(anchorX, box.y + box.h / 2);
    ctx.lineTo(sprite.pose.x, bounds.y + 3);
    ctx.lineWidth = 1;
    ctx.strokeStyle = INK[unit.verdict] + "77";
    ctx.stroke();
    if (unit.id === hovered || unit.token.tokenAddress === selected) {
      drawTargetBracket(ctx, bounds, INK[unit.verdict], 1, 0);
    }
    labels.push({ box, label, accent: INK[unit.verdict] });
    hits.push({ sprite, bounds: box });
  }
  for (const { box, label, accent } of labels)
    drawTokenTag(ctx, box, label, accent);
  return hits;
}

function watchtower(
  ctx: Context,
  view: ArenaView,
  time: number,
  night: number,
) {
  const x = view.w * 0.81;
  const y = view.groundTop * 0.35;
  const z = view.unit * 0.38;
  ctx.fillStyle = ctx.strokeStyle = INK.skyline;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - z * 0.3, y + z);
  ctx.lineTo(x - z * 0.65, view.groundTop);
  ctx.moveTo(x + z * 0.3, y + z);
  ctx.lineTo(x + z * 0.65, view.groundTop);
  ctx.moveTo(x - z * 0.44, y + z * 2);
  ctx.lineTo(x + z * 0.6, view.groundTop);
  ctx.moveTo(x + z * 0.44, y + z * 2);
  ctx.lineTo(x - z * 0.6, view.groundTop);
  ctx.stroke();
  ctx.fillRect(x - z * 0.55, y, z, z);
  ctx.fillRect(x - z * 0.7, y - 3, z * 1.3, 4);
  const lampY = y + z * 0.36;
  ctx.fillStyle = "#caa668";
  ctx.fillRect(x - z * 0.47, lampY - 2, z * 0.45, 4);
  drawGlow(ctx, INK.amber, x - z * 0.35, lampY, 14, 12, 0.2 + night * 0.6);
  if (night > 0)
    searchlight(
      ctx,
      x - z * 0.5,
      lampY,
      Math.PI - 0.12 + 0.18 * Math.sin(time / 3100),
      view.w * 0.48,
      night,
    );
}

function drawPosition(
  ctx: Context,
  view: ArenaView,
  state: SimReplayState,
  still: boolean,
  aim: number,
) {
  const course = view.courses[view.commandIndex];
  const replaying = state.phase === "replaying";
  const impact =
    replaying && !still ? clamp(state.barricadeHitFlashMs / 210, 0, 1) : 0;
  const integrity = clamp(1 - state.barricadeStrain / 100, 0.08, 1);
  const gateY = EXTRACTION_GATE_Y * view.h;
  const gatePulse = replaying ? clamp(state.gatePulseMs / 450, 0, 1) : 0;
  const pose = {
    x: course.left + view.wallWidth * 0.22,
    footY: course.y - COMMAND_DECK * course.scale,
    height: course.scale * 1.05,
    rim: INK.amber,
    seed: 37,
    commander: true,
    aim,
    flash:
      replaying && !still ? clamp(state.lookout.muzzleFlashMs / 100, 0, 1) : 0,
  };
  const shoulder = riflemanShoulder(pose);
  const target = Math.atan2(
    state.lookout.aimY * view.h - shoulder.y,
    arenaX(view, state.lookout.aimX, state.lookout.aimY) - shoulder.x,
  );
  pose.aim =
    aim + (clamp(target, -1.1, 1.1) - aim) * (still || state.paused ? 1 : 0.32);
  const muzzle = riflemanMuzzle(pose);
  let gateDrawn = false;
  for (const [index, section] of view.courses.entries()) {
    if (Math.abs(section.y - gateY) < view.unit * 0.39) continue;
    if (!gateDrawn && section.y > gateY) {
      drawGate(ctx, view, gatePulse);
      gateDrawn = true;
    }
    drawWallCourse(
      ctx,
      view,
      index,
      integrity,
      index === view.commandIndex ? impact : 0,
    );
    if (index !== view.commandIndex) continue;
    drawCommandPerch(ctx, view, integrity);
    searchlight(ctx, shoulder.x, shoulder.y, pose.aim, view.unit * 4.8, 0);
    drawRifleman(ctx, pose);
    drawMuzzleFlash(
      ctx,
      muzzle.x,
      muzzle.y,
      pose.aim,
      pose.height,
      pose.flash,
      still,
    );
    if (impact > 0)
      drawBreachSparks(
        ctx,
        section.left + view.wallWidth,
        section.y - section.scale * 0.4,
        section.scale,
        impact,
        Math.floor(state.elapsedMs / 35),
        false,
      );
  }
  if (!gateDrawn) drawGate(ctx, view, gatePulse);
  if (replaying && !still) {
    for (const shot of state.projectiles) {
      drawTracer(
        ctx,
        muzzle.x,
        muzzle.y,
        arenaX(view, shot.toX, shot.toY),
        shot.toY * view.h,
        shot.ttlMs / shot.maxTtlMs,
        shot.source === "manual",
        false,
      );
    }
    for (const p of state.particles) {
      const x = arenaX(view, p.x, p.y);
      const y = p.y * view.h;
      const life = p.ttlMs / p.maxTtlMs;
      if (p.kind === "flare" || p.kind === "clone_glitch") {
        ctx.fillStyle = p.kind === "flare" ? INK.survivor : INK.copycat;
        ctx.globalAlpha = clamp(life, 0, 1);
        ctx.fillRect(x, y, p.kind === "flare" ? 2 : 5, 2);
        ctx.globalAlpha = 1;
      } else {
        drawParticle(
          ctx,
          p.kind === "rug_burst" ? "blood" : p.kind,
          x,
          y,
          p.vx,
          p.vy,
          life,
          hashSeed(p.id),
          view.unit,
        );
      }
    }
  }
  return pose.aim;
}

function stamp(
  ctx: Context,
  view: ArenaView,
  state: SimReplayState,
  displayFont: string,
) {
  ctx.fillStyle = "rgba(13,16,13,.9)";
  ctx.fillRect(9, 8, 187, 24);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = INK.bone;
  ctx.font = MONO;
  ctx.fillText("UTC " + formatClockMinute(state.clockMinute), 17, 20);
  ctx.fillStyle = INK.ironStrong;
  ctx.fillRect(88, 12, 1, 16);
  ctx.fillStyle = INK.amber;
  ctx.font = "600 12px " + displayFont;
  ctx.fillText(
    state.phase === "summary" ? "24H COMPLETE" : "DAY REPLAY",
    99,
    20,
  );
  ctx.textAlign = "right";
  ctx.fillStyle = INK.olive;
  ctx.font = SMALL_MONO;
  ctx.fillText("CoinGecko / GeckoTerminal", view.w - 10, view.h - 10);
}

export function LastStandCanvas({
  state,
  soundEnabled,
  reducedMotion,
  onInput,
  onSelectToken,
  onSoundToggle,
}: LastStandCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audio = useRef<ReturnType<typeof createLastStandAudio> | null>(null);
  const latest = useRef({
    state,
    reducedMotion,
    soundEnabled,
    onInput,
    onSelectToken,
  });
  useLayoutEffect(() => {
    latest.current = {
      state,
      reducedMotion,
      soundEnabled,
      onInput,
      onSelectToken,
    };
  });
  useEffect(() => {
    const rig = createLastStandAudio();
    audio.current = rig;
    function unlock(event: Event) {
      if (event.isTrusted && latest.current.soundEnabled) rig.unlock();
    }
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      rig.dispose();
      audio.current = null;
    };
  }, []);
  useEffect(() => {
    audio.current?.setEnabled(soundEnabled);
    if (soundEnabled && navigator.userActivation?.isActive)
      audio.current?.unlock();
  }, [soundEnabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    let view = createArenaView(canvas.clientWidth, canvas.clientHeight);
    const scenery = document.createElement("canvas");
    const foreground = document.createElement("canvas");
    let ratio = 1;
    let dirty = true;
    let request = 0;
    let previous: SimReplayState | undefined;
    let previousStill = false;
    let aim = 0;
    let hits: Hit[] = [];
    let pointer: Point | null = null;
    let pendingAim = false;
    let hovered: string | undefined;
    const displayFont =
      getComputedStyle(canvas).getPropertyValue("--font-oswald").trim() ||
      '"Oswald", sans-serif';

    function resize() {
      if (!canvas || !ctx) return;
      ratio = Math.min(2, window.devicePixelRatio || 1);
      view = createArenaView(canvas.clientWidth, canvas.clientHeight);
      for (const layer of [canvas, scenery, foreground]) {
        layer.width = Math.round(view.w * ratio);
        layer.height = Math.round(view.h * ratio);
        const context = layer.getContext("2d");
        context?.setTransform(ratio, 0, 0, ratio, 0, 0);
        if (!context) continue;
        if (layer === scenery) paintBackdrop(context, view);
        if (layer === foreground) paintVeil(context, view);
      }
      dirty = true;
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const fontsReady = () => {
      resetTextMetrics();
      dirty = true;
    };
    document.fonts.addEventListener("loadingdone", fontsReady);
    void document.fonts.load(MONO).then(fontsReady, fontsReady);

    function frame() {
      if (!canvas || !ctx) return;
      const { state, reducedMotion: still, onInput } = latest.current;
      if (ratio !== Math.min(2, window.devicePixelRatio || 1)) resize();
      if (pointer && pendingAim) {
        const p = arenaPoint(view, pointer.x, pointer.y);
        pendingAim = false;
        onInput({ aimAt: { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) } });
      }
      if (dirty || state !== previous || still !== previousStill) {
        const summary = state.phase === "summary";
        const time = still || summary ? 0 : state.elapsedMs;
        const night = paintDaylight(ctx, view, state.clockMinute, summary);
        ctx.drawImage(scenery, 0, 0, view.w, view.h);
        watchtower(ctx, view, time, night);
        paintAmbient(ctx, view, time, 1 - night, still || summary);
        const sprites = fieldSprites(view, state, still || summary);
        const bodyHits = sprites.map((sprite) => ({
          sprite,
          bounds: sprite.bounds,
        }));
        // Behind the wall after crossing, in front while approaching.
        for (const sprite of sprites) {
          if (sprite.unit.x < BARRICADE_X) drawFieldSprite(ctx, sprite);
        }
        aim = drawPosition(ctx, view, state, still, aim);
        for (const sprite of sprites) {
          if (sprite.unit.x >= BARRICADE_X) drawFieldSprite(ctx, sprite);
        }
        ctx.drawImage(foreground, 0, 0, view.w, view.h);
        const oldHit = pointer ? hitTest(hits, pointer) : undefined;
        const body = pointer ? hitTest(bodyHits, pointer) : undefined;
        hovered = oldHit?.unit.id ?? body?.unit.id;
        hits = bodyHits.concat(
          drawLabels(ctx, view, sprites, state.selectedTokenAddress, hovered),
        );
        canvas.style.cursor =
          pointer && hitTest(hits, pointer) ? "pointer" : "crosshair";
        stamp(ctx, view, state, displayFont);

        if (
          latest.current.soundEnabled &&
          previous &&
          !summary &&
          !state.paused &&
          state.sectorId === previous.sectorId &&
          state.elapsedMs >= previous.elapsedMs &&
          state.elapsedMs - previous.elapsedMs < 500
        ) {
          if (state.lookout.shotsFired > previous.lookout.shotsFired)
            audio.current?.lookoutPop();
          const prior = previous;
          const newRugBurst =
            state.nextEntitySeq !== prior.nextEntitySeq &&
            state.particles.some(
              (p) =>
                p.kind === "rug_burst" &&
                !prior.particles.some((old) => old.id === p.id),
            );
          if (
            newRugBurst ||
            state.barricadeHitFlashMs > prior.barricadeHitFlashMs
          )
            audio.current?.barricadeThud();
          if (state.loggedCounts.copycat > previous.loggedCounts.copycat)
            audio.current?.copyChirp();
          if (state.gatePulseMs > previous.gatePulseMs)
            audio.current?.extractionChime();
        }
        previous = state;
        previousStill = still;
        dirty = false;
      }
      request = requestAnimationFrame(frame);
    }

    function locate(event: MouseEvent): Point {
      const box = canvas!.getBoundingClientRect();
      return {
        x: ((event.clientX - box.left) * view.w) / box.width,
        y: ((event.clientY - box.top) * view.h) / box.height,
      };
    }
    function move(event: PointerEvent) {
      pointer = locate(event);
      pendingAim = dirty = true;
    }
    function leave() {
      pointer = null;
      pendingAim = false;
      dirty = true;
    }
    function click(event: MouseEvent) {
      const p = locate(event);
      const hit = hitTest(hits, p)?.unit;
      if (hit) {
        latest.current.onSelectToken(hit.token.tokenAddress);
        latest.current.onInput({ clickAt: { x: hit.x, y: hit.y } });
      } else {
        const target = arenaPoint(view, p.x, p.y);
        latest.current.onInput({
          clickAt: { x: clamp(target.x, 0, 1), y: clamp(target.y, 0, 1) },
        });
      }
    }
    function keydown(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const units = Array.from(new Set(hits.map((hit) => hit.sprite.unit)));
      if (!units.length) return;
      event.preventDefault();
      units.sort((a, b) => a.x - b.x);
      const index = units.findIndex(
        (unit) =>
          unit.token.tokenAddress === latest.current.state.selectedTokenAddress,
      );
      const step = event.key === "ArrowLeft" ? -1 : 1;
      const next = index < 0 ? 0 : (index + step + units.length) % units.length;
      latest.current.onSelectToken(units[next].token.tokenAddress);
    }
    frame();
    canvas.addEventListener("keydown", keydown);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("click", click);
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fontsReady);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("click", click);
      canvas.removeEventListener("keydown", keydown);
    };
  }, []);

  return (
    <div className="relative w-full min-w-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block h-[360px] w-full sm:h-[438px]"
        role="group"
        tabIndex={0}
        aria-label={`24-hour trench replay for ${state.sectorLabel}. Click a token or use the left and right arrow keys to inspect its launch.`}
      />
      {onSoundToggle && (
        <button
          type="button"
          aria-pressed={soundEnabled}
          onClick={onSoundToggle}
          className="absolute top-2 right-2 border border-border-strong bg-bg-recessed px-2 py-1 font-numeric text-xs text-text-secondary"
        >
          {soundEnabled ? "Sound on" : "Sound off"}
        </button>
      )}
    </div>
  );
}
