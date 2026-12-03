"use client";

import { useEffect, useId, useRef } from "react";

import type {
  SimInputCommand,
  SimState,
  SimTokenPayload,
} from "@/lib/sim/contracts";
import {
  ARENA_GROUND_BOTTOM_Y,
  ARENA_GROUND_TOP_Y,
  BARRICADE_X,
} from "@/lib/sim/contracts";

import { createLastStandAudio } from "./audio";
import {
  COMMAND_DECK,
  FIRING_STEP,
  INK,
  arenaPoint,
  arenaX,
  clamp,
  crawlerBounds,
  createArenaView,
  depthScale,
  drawBreachSparks,
  drawCommandMarker,
  drawCommandPerch,
  drawContactShadow,
  drawCrawler,
  drawFiringStep,
  drawMuzzleFlash,
  drawParticle,
  drawReticle,
  drawRifleman,
  drawSightline,
  drawTag,
  drawTargetBracket,
  drawTracer,
  drawVitalBar,
  drawWalker,
  drawWallCourse,
  hashSeed,
  paintAmbient,
  paintBackdrop,
  paintVeil,
  resetTextMetrics,
  riflemanBounds,
  riflemanMuzzle,
  riflemanShoulder,
  tagSize,
  walkerBounds,
  wallLeftAt,
  type ArenaView,
  type HostilePose,
  type ReticleMode,
  type RiflemanPose,
  type SpriteBounds,
} from "./sprites";

export interface LastStandCanvasProps {
  simState: SimState;
  soundEnabled: boolean;
  reducedMotion?: boolean;
  onInput: (command: SimInputCommand) => void;
  onSelectToken: (tokenAddress: string) => void;
  className?: string;
}

interface FieldInputs {
  simState: SimState;
  soundEnabled: boolean;
  reducedMotion: boolean | undefined;
  onInput: (command: SimInputCommand) => void;
  onSelectToken: (tokenAddress: string) => void;
}

interface UnitRecord {
  tokenAddress: string;
  hostile: boolean;
  crawler: boolean;
  live: boolean;
  /** Engine coordinates of the unit, used to land shots on it. */
  anchorX: number;
  anchorY: number;
  bounds: SpriteBounds;
  footX: number;
  footY: number;
  height: number;
  /** Height above the feet where impacts should read. */
  chest: number;
  label: string;
  accent: string;
  /** Remaining health 0..1, or -1 when no bar is shown. */
  vital: number;
  seed: number;
  tag: SpriteBounds | null;
}

interface DepthItem {
  y: number;
  rank: number;
  kind: "defender" | "course" | "hostile";
  index: number;
}

interface Snapshot {
  key: string;
  shots: number;
  hits: number;
  flash: number;
  reload: number;
  defenderShots: number;
}

const MAX_PIXEL_RATIO = 2;
const FLASH_MS = 90;
const HIT_MS = 140;
const FALL_MS = 380;
const BREACH_MS = 180;
const TOUCH_SLOP = 12;
const TAP_MS = 700;
const MAX_TAGS = 48;
const FALLBACK_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

function outcomeInk(outcome: SimTokenPayload["outcomeClass"]): string {
  switch (outcome) {
    case "thriving":
      return INK.thriving;
    case "surviving":
      return INK.surviving;
    case "zombie":
      return INK.zombie;
    default:
      return INK.dead;
  }
}

function symbolLabel(token: SimTokenPayload, hostile: boolean): string {
  const source = token.symbol.trim() || token.name.trim() || token.tokenAddress;
  const glyphs = Array.from(source.replace(/\s+/g, "")).slice(0, 7).join("");
  const text = glyphs.toUpperCase();
  return hostile ? `$${text}` : text;
}

function overlaps(a: SpriteBounds, b: SpriteBounds, gap: number): boolean {
  return (
    a.x < b.x + b.w + gap &&
    a.x + a.w + gap > b.x &&
    a.y < b.y + b.h + gap &&
    a.y + a.h + gap > b.y
  );
}

class Battlefield {
  private inputs: FieldInputs;
  private view: ArenaView = createArenaView(1, 1);
  private pixelRatio = 1;
  private frameId = 0;
  private running = false;
  private visible = true;
  private systemStill = false;
  private clock = 0;
  private lastFrame = 0;
  private frameCount = 0;

  private dusk: HTMLCanvasElement | null = null;
  private dawn: HTMLCanvasElement | null = null;
  private veil: HTMLCanvasElement | null = null;
  private dawnMix = 0;

  private shakeMs = 0;
  private shakeSpan = 1;
  private shakeAmp = 0;
  private hitPulse = 0;
  private reloadSpan = 0;
  private previous: Snapshot | null = null;

  private fontFamily = FALLBACK_FONT;
  private cursor = "";
  private readonly pointer = { x: 0, y: 0, inside: false, fine: true };
  private touch: { id: number; x: number; y: number; at: number } | null = null;
  private pendingAim: { x: number; y: number } | null = null;
  private holdAim = false;

  private records: UnitRecord[] = [];
  private readonly tagMemo = new Map<string, SpriteBounds>();
  private readonly fades = new Map<string, { span: number; seen: number }>();
  private readonly lifts = new Map<string, { lift: number; seen: number }>();
  private readonly labels = new Map<string, string>();
  private readonly muzzles: { lane: number; x: number; y: number }[] = [];
  private readonly commandMuzzle = { x: 0, y: 0 };

  private readonly audio = createLastStandAudio();
  private readonly cleanups: (() => void)[] = [];

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
    inputs: FieldInputs,
  ) {
    this.inputs = inputs;
    this.audio.setEnabled(inputs.soundEnabled);
    canvas.style.setProperty("-webkit-tap-highlight-color", "transparent");

    const family = getComputedStyle(canvas)
      .getPropertyValue("--font-martian-mono")
      .trim();
    if (family) this.fontFamily = `${family}, ${FALLBACK_FONT}`;

    const listen = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
    ) => {
      canvas.addEventListener(type, handler);
      this.cleanups.push(() => canvas.removeEventListener(type, handler));
    };
    listen("pointermove", this.onPointerMove);
    listen("pointerdown", this.onPointerDown);
    listen("pointerup", this.onPointerUp);
    listen("pointercancel", this.onPointerEnd);
    listen("pointerleave", this.onPointerEnd);
    listen("contextmenu", this.onContextMenu);

    window.addEventListener("keydown", this.onKeyDown);
    this.cleanups.push(() => window.removeEventListener("keydown", this.onKeyDown));

    if (typeof ResizeObserver !== "undefined") {
      const resizer = new ResizeObserver(() => this.resize());
      resizer.observe(host);
      this.cleanups.push(() => resizer.disconnect());
    }

    if (typeof IntersectionObserver !== "undefined") {
      const watcher = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        this.visible = entry.isIntersecting;
        if (this.visible) this.start();
        else this.stop();
      });
      watcher.observe(host);
      this.cleanups.push(() => watcher.disconnect());
    }

    if (typeof window.matchMedia === "function") {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.systemStill = query.matches;
      const onChange = (event: MediaQueryListEvent) => {
        this.systemStill = event.matches;
      };
      query.addEventListener("change", onChange);
      this.cleanups.push(() => query.removeEventListener("change", onChange));
    }

    const fonts = document.fonts;
    if (fonts && typeof fonts.addEventListener === "function") {
      fonts.addEventListener("loadingdone", resetTextMetrics);
      this.cleanups.push(() =>
        fonts.removeEventListener("loadingdone", resetTextMetrics),
      );
      try {
        void fonts.load(`600 10px ${this.fontFamily}`).catch(() => undefined);
      } catch {
        /* the fallback stack stays in use */
      }
    }

    this.resize();
    this.start();
  }

  update(inputs: FieldInputs): void {
    const soundChanged = inputs.soundEnabled !== this.inputs.soundEnabled;
    this.inputs = inputs;
    if (!soundChanged) return;
    this.audio.setEnabled(inputs.soundEnabled);
    if (inputs.soundEnabled && navigator.userActivation?.isActive) {
      this.audio.unlock();
    }
  }

  destroy(): void {
    this.stop();
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.audio.dispose();
  }

  // -------------------------------------------------------------------------
  // Sizing and loop
  // -------------------------------------------------------------------------

  private get still(): boolean {
    return this.inputs.reducedMotion ?? this.systemStill;
  }

  private start(): void {
    if (this.running || !this.visible) return;
    this.running = true;
    this.lastFrame = 0;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frameId);
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    if (width < 2 || height < 2) return;
    if (
      width === this.view.w &&
      height === this.view.h &&
      ratio === this.pixelRatio
    ) {
      return;
    }
    this.pixelRatio = ratio;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.view = createArenaView(width, height);
    this.dusk = null;
    this.dawn = null;
    this.veil = null;
    this.draw(this.clock || performance.now());
  }

  private layer(paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
    const sheet = document.createElement("canvas");
    sheet.width = this.canvas.width;
    sheet.height = this.canvas.height;
    const ctx = sheet.getContext("2d");
    if (ctx) {
      ctx.scale(this.pixelRatio, this.pixelRatio);
      paint(ctx);
    }
    return sheet;
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    this.frameId = requestAnimationFrame(this.tick);
    const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    if (ratio !== this.pixelRatio) this.resize();
    this.flushAim();
    this.draw(now);
  };

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  private locate(event: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private normalized(px: number, py: number): { x: number; y: number } {
    const point = arenaPoint(this.view, px, py);
    return { x: clamp(point.x, 0, 1.05), y: clamp(point.y, 0, 1) };
  }

  private wake(): void {
    if (this.inputs.soundEnabled) this.audio.unlock();
  }

  private flushAim(): void {
    const aim = this.pendingAim;
    this.pendingAim = null;
    if (this.holdAim) {
      this.holdAim = false;
      return;
    }
    if (aim) this.inputs.onInput({ aimAt: aim });
  }

  private unitAt(px: number, py: number, slack: number): UnitRecord | null {
    let best: UnitRecord | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const record of this.records) {
      const b = record.bounds;
      if (
        px < b.x - slack ||
        px > b.x + b.w + slack ||
        py < b.y - slack ||
        py > b.y + b.h + slack
      ) {
        continue;
      }
      const dx = (px - (b.x + b.w / 2)) / (b.w / 2 + slack);
      const dy = (py - (b.y + b.h / 2)) / (b.h / 2 + slack);
      const score = Math.hypot(dx, dy) - (record.live ? 0.3 : 0);
      if (score < bestScore) {
        best = record;
        bestScore = score;
      }
    }
    return best;
  }

  private unitNear(px: number, py: number, radius: number): UnitRecord | null {
    let best: UnitRecord | null = null;
    let bestDistance = radius;
    for (const record of this.records) {
      const b = record.bounds;
      const distance = Math.hypot(px - (b.x + b.w / 2), py - (b.y + b.h / 2));
      if (distance < bestDistance) {
        best = record;
        bestDistance = distance;
      }
    }
    return best;
  }

  private tagAt(px: number, py: number): UnitRecord | null {
    for (const record of this.records) {
      const tag = record.tag;
      if (!tag) continue;
      if (
        px >= tag.x - 3 &&
        px <= tag.x + tag.w + 3 &&
        py >= tag.y - 3 &&
        py <= tag.y + tag.h + 3
      ) {
        return record;
      }
    }
    return null;
  }

  private inspect(px: number, py: number): void {
    const slack = this.pointer.fine ? 4 : 10;
    const record =
      this.tagAt(px, py) ??
      this.unitAt(px, py, slack) ??
      this.unitNear(px, py, this.view.unit * 0.9);
    if (record) this.inputs.onSelectToken(record.tokenAddress);
  }

  /** Primary click, tap or keyboard fire at a canvas position. */
  private engage(px: number, py: number, inspectOnly: boolean): void {
    this.wake();
    const sim = this.inputs.simState;
    const combat = sim.phase === "wave" && !sim.paused;
    if (inspectOnly || !combat) {
      this.inspect(px, py);
      return;
    }

    // A unit's tag stands in for the unit itself, so a click on it still fires.
    const record =
      this.tagAt(px, py) ?? this.unitAt(px, py, this.pointer.fine ? 3 : 9);
    const aimAt = this.normalized(px, py);
    const shootAt =
      record && record.hostile && record.live
        ? { x: record.anchorX, y: record.anchorY }
        : aimAt;
    // A dry trigger pull still reports the shot and asks for a fresh magazine.
    const dry = sim.playerAmmo <= 0 && sim.playerReloadMs <= 0;
    this.inputs.onInput(dry ? { shootAt, aimAt, reload: true } : { shootAt, aimAt });
    this.pendingAim = null;
    this.holdAim = true;

    if (
      record &&
      record.live &&
      record.tokenAddress !== sim.selectedTokenAddress
    ) {
      this.inputs.onSelectToken(record.tokenAddress);
    }
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    const point = this.locate(event);
    this.pointer.x = point.x;
    this.pointer.y = point.y;
    this.pointer.inside = true;
    this.pointer.fine = event.pointerType !== "touch";
    this.pendingAim = this.normalized(point.x, point.y);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    const point = this.locate(event);
    this.pointer.x = point.x;
    this.pointer.y = point.y;
    this.pointer.inside = true;
    this.pointer.fine = event.pointerType !== "touch";
    if (event.pointerType === "touch") {
      this.touch = {
        id: event.pointerId,
        x: point.x,
        y: point.y,
        at: event.timeStamp,
      };
      this.pendingAim = this.normalized(point.x, point.y);
      return;
    }
    this.engage(point.x, point.y, event.shiftKey);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const touch = this.touch;
    if (!touch || touch.id !== event.pointerId) return;
    this.touch = null;
    this.pointer.inside = false;
    const point = this.locate(event);
    const moved = Math.hypot(point.x - touch.x, point.y - touch.y);
    if (moved <= TOUCH_SLOP && event.timeStamp - touch.at <= TAP_MS) {
      this.engage(point.x, point.y, false);
    }
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (this.touch && this.touch.id === event.pointerId) this.touch = null;
    this.pointer.inside = false;
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    this.touch = null;
    const point = this.locate(event);
    this.wake();
    this.inspect(point.x, point.y);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
    ) {
      return;
    }
    if (event.key === "r" || event.key === "R") {
      if (!this.visible || event.repeat) return;
      this.wake();
      this.inputs.onInput({ reload: true });
      return;
    }
    if (document.activeElement !== this.host) return;

    const sim = this.inputs.simState;
    const step = event.shiftKey ? 0.06 : 0.02;
    let dx = 0;
    let dy = 0;
    switch (event.key) {
      case "ArrowLeft":
        dx = -step;
        break;
      case "ArrowRight":
        dx = step;
        break;
      case "ArrowUp":
        dy = -step * 1.5;
        break;
      case "ArrowDown":
        dy = step * 1.5;
        break;
      case " ":
      case "Enter": {
        event.preventDefault();
        if (event.repeat) return;
        this.pointer.inside = false;
        this.engage(
          arenaX(this.view, sim.playerAimX, sim.playerAimY),
          sim.playerAimY * this.view.h,
          false,
        );
        return;
      }
      default:
        return;
    }
    event.preventDefault();
    this.pointer.inside = false;
    this.pendingAim = {
      x: clamp(sim.playerAimX + dx, BARRICADE_X, 1),
      y: clamp(sim.playerAimY + dy, ARENA_GROUND_TOP_Y - 0.1, ARENA_GROUND_BOTTOM_Y),
    };
  };

  // -------------------------------------------------------------------------
  // State observation: sound and local impact cues
  // -------------------------------------------------------------------------

  private kick(amp: number, ms: number): void {
    if (amp < this.shakeAmp * (this.shakeMs / this.shakeSpan)) return;
    this.shakeAmp = amp;
    this.shakeMs = ms;
    this.shakeSpan = ms;
  }

  private observe(dt: number): void {
    const sim = this.inputs.simState;
    let defenderShots = 0;
    for (const defender of sim.defenders) defenderShots += defender.shotsFired;
    const key = `${sim.sectorId}:${sim.waveNumber}`;
    const before = this.previous;

    if (before && before.key === key) {
      if (sim.playerShotsFired > before.shots) {
        this.audio.rifleCrack({ source: "player" });
        this.kick(0.9, 70);
      }
      if (sim.playerHits > before.hits) this.hitPulse = 1;
      if (defenderShots > before.defenderShots) {
        this.audio.rifleCrack({ source: "defender" });
      }
      if (sim.barricadeHitFlashMs > before.flash + 1) {
        this.audio.barricadeThud();
        this.kick(2.2, 180);
      }
      if (before.reload <= 0 && sim.playerReloadMs > 0) {
        this.audio.reloadClick("release");
      }
      if (before.reload > 0 && sim.playerReloadMs <= 0) {
        this.audio.reloadClick("seat");
      }
    }

    this.reloadSpan =
      sim.playerReloadMs > 0 ? Math.max(this.reloadSpan, sim.playerReloadMs) : 0;
    this.previous = {
      key,
      shots: sim.playerShotsFired,
      hits: sim.playerHits,
      flash: sim.barricadeHitFlashMs,
      reload: sim.playerReloadMs,
      defenderShots,
    };

    this.hitPulse = Math.max(0, this.hitPulse - dt / 170);
    this.shakeMs = Math.max(0, this.shakeMs - dt);
    const goal = sim.phase === "dawn" ? 1 : 0;
    if (this.still) {
      this.dawnMix = goal;
    } else if (this.dawnMix !== goal) {
      const step = dt / 1500;
      this.dawnMix =
        goal > this.dawnMix
          ? Math.min(goal, this.dawnMix + step)
          : Math.max(goal, this.dawnMix - step);
    }
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  private aimPoint(): { x: number; y: number } {
    if (this.pointer.inside) return { x: this.pointer.x, y: this.pointer.y };
    const sim = this.inputs.simState;
    return {
      x: arenaX(this.view, sim.playerAimX, sim.playerAimY),
      y: sim.playerAimY * this.view.h,
    };
  }

  private labelFor(token: SimTokenPayload, hostile: boolean): string {
    const key = `${hostile ? "h" : "d"}:${token.tokenAddress}`;
    let label = this.labels.get(key);
    if (label === undefined) {
      if (this.labels.size > 800) this.labels.clear();
      label = symbolLabel(token, hostile);
      this.labels.set(key, label);
    }
    return label;
  }

  /** Lift for an impact drawn at a unit's ground anchor so it reads on the body. */
  private liftAt(px: number, py: number): number {
    for (const record of this.records) {
      if (!record.hostile) continue;
      if (
        Math.abs(px - record.footX) < record.height * 0.42 &&
        Math.abs(py - record.footY) < record.height * 0.24
      ) {
        return record.chest;
      }
    }
    return 0;
  }

  private draw(now: number): void {
    const dt = this.lastFrame > 0 ? Math.min(80, now - this.lastFrame) : 16;
    this.lastFrame = now;
    this.clock = now;
    this.frameCount += 1;
    this.observe(dt);

    const { ctx, view } = this;
    const { w, h, unit } = view;
    if (w < 2 || h < 2) return;
    const sim = this.inputs.simState;
    const still = this.still;
    const ratio = this.pixelRatio;
    const sheetW = this.canvas.width / ratio;
    const sheetH = this.canvas.height / ratio;
    const combat = sim.phase === "wave" && !sim.paused;
    const integrity =
      sim.barricadeMaxHp > 0 ? clamp(sim.barricadeHp / sim.barricadeMaxHp, 0, 1) : 0;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = INK.recessed;
    ctx.fillRect(0, 0, sheetW, sheetH);

    ctx.save();
    if (!still && this.shakeMs > 0) {
      const strength = this.shakeAmp * (this.shakeMs / this.shakeSpan);
      ctx.translate(
        Math.sin(now * 0.09) * strength,
        Math.cos(now * 0.117) * strength * 0.7,
      );
    }

    this.dusk ??= this.layer((sheet) => paintBackdrop(sheet, view, false));
    ctx.drawImage(this.dusk, 0, 0, sheetW, sheetH);
    if (this.dawnMix > 0.004) {
      this.dawn ??= this.layer((sheet) => paintBackdrop(sheet, view, true));
      ctx.globalAlpha = this.dawnMix;
      ctx.drawImage(this.dawn, 0, 0, sheetW, sheetH);
      ctx.globalAlpha = 1;
    }

    // --- Pose every unit -----------------------------------------------------
    const records: UnitRecord[] = [];
    const items: DepthItem[] = [];
    const defenderPoses: RiflemanPose[] = [];
    const hostilePoses: HostilePose[] = [];
    const hostileRoles: boolean[] = [];
    const attackLanes: number[] = [];
    this.muzzles.length = 0;

    sim.defenders.forEach((defender) => {
      const py = clamp(defender.y, ARENA_GROUND_TOP_Y, ARENA_GROUND_BOTTOM_Y) * h;
      const height = unit * depthScale(view, py) * 0.95;
      const angle = Number.isFinite(defender.aimAngleRad) ? defender.aimAngleRad : 0;
      const sin = Math.sin(angle);
      const pose: RiflemanPose = {
        x: Math.max(
          unit * 0.3,
          wallLeftAt(view, py) - unit * (defender.slotIndex % 2 === 0 ? 0.24 : 0.48),
        ),
        footY: py - height * FIRING_STEP,
        height,
        aim: Math.atan2(sin * h, Math.cos(angle) * w - sin * h * view.shear),
        rim: outcomeInk(defender.token.outcomeClass),
        flash: still ? 0 : clamp(defender.muzzleFlashMs / FLASH_MS, 0, 1),
        seed: hashSeed(defender.token.tokenAddress),
        commander: false,
      };
      const index = defenderPoses.push(pose) - 1;
      items.push({ y: py, rank: 0, kind: "defender", index });
      const muzzle = riflemanMuzzle(pose);
      this.muzzles.push({ lane: defender.y, x: muzzle.x, y: muzzle.y });
      records.push({
        tokenAddress: defender.token.tokenAddress,
        hostile: false,
        crawler: false,
        live: true,
        anchorX: BARRICADE_X - 0.05,
        anchorY: defender.y,
        bounds: riflemanBounds(pose),
        footX: pose.x,
        footY: pose.footY,
        height,
        chest: height * 0.6,
        label: this.labelFor(defender.token, false),
        accent: pose.rim,
        vital: -1,
        seed: pose.seed,
        tag: null,
      });
    });

    view.courses.forEach((course, index) => {
      items.push({ y: course.y, rank: 1, kind: "course", index });
    });

    for (const hostile of sim.hostiles) {
      if (!hostile.spawned) continue;
      const py = hostile.y * h;
      const crawler = hostile.role === "crawler";
      const scale = clamp(Number.isFinite(hostile.scale) ? hostile.scale : 1, 0.6, 1.8);
      const height = unit * depthScale(view, py) * scale * (crawler ? 0.96 : 1);
      const fallen = hostile.state === "neutralized";
      let collapse = 0;
      let alpha = 1;
      if (fallen) {
        const known = this.fades.get(hostile.id);
        const span = Math.max(known?.span ?? 0, hostile.fadeMs);
        this.fades.set(hostile.id, { span, seen: this.frameCount });
        if (hostile.fadeMs <= 0 || span <= 0) continue;
        collapse = still
          ? 1
          : clamp((span - hostile.fadeMs) / Math.min(FALL_MS, span * 0.6), 0, 1);
        alpha = clamp(hostile.fadeMs / (span * 0.45), 0, 1);
      }
      const hit = clamp(hostile.hitFlashMs / HIT_MS, 0, 1);
      const seed = hashSeed(hostile.token.tokenAddress);
      const pose: HostilePose = {
        x: arenaX(view, hostile.x, hostile.y) + (still ? 0 : hit * height * 0.05),
        footY: py,
        height,
        stride: Number.isFinite(hostile.stridePhase) ? hostile.stridePhase : 0,
        seed,
        hit: still ? hit * 0.45 : hit,
        collapse,
        alpha,
        attacking: hostile.state === "attacking",
        clock: now,
        still,
      };
      const index = hostilePoses.push(pose) - 1;
      hostileRoles.push(crawler);
      items.push({ y: py, rank: 2, kind: "hostile", index });
      if (pose.attacking) attackLanes.push(py);
      records.push({
        tokenAddress: hostile.token.tokenAddress,
        hostile: true,
        crawler,
        live: !fallen,
        anchorX: hostile.x,
        anchorY: hostile.y,
        bounds: crawler ? crawlerBounds(pose) : walkerBounds(pose),
        footX: pose.x,
        footY: py,
        height,
        chest: height * (crawler ? 0.16 : 0.56),
        label: this.labelFor(hostile.token, true),
        accent: crawler ? INK.zombie : INK.dead,
        vital:
          !fallen && hostile.maxHp > 0 && hostile.hp < hostile.maxHp
            ? clamp(hostile.hp / hostile.maxHp, 0, 1)
            : -1,
        seed,
        tag: null,
      });
    }
    // Carry last frame's tag boxes so hover and clicks resolve the same target.
    const memo = this.tagMemo;
    memo.clear();
    for (const record of this.records) {
      if (record.tag) memo.set(record.tokenAddress, record.tag);
    }
    for (const record of records) record.tag = memo.get(record.tokenAddress) ?? null;
    this.records = records;

    // --- Command rifleman ----------------------------------------------------
    const perch = view.courses[view.commandIndex];
    const aim = this.aimPoint();
    const command: RiflemanPose = {
      x: (perch?.left ?? 0) + view.wallWidth * 0.5,
      footY: (perch?.y ?? view.midY) - (perch?.scale ?? unit) * COMMAND_DECK,
      height: (perch?.scale ?? unit) * 1.08,
      aim: 0,
      rim: INK.amber,
      flash: still ? 0 : clamp(sim.playerMuzzleFlashMs / FLASH_MS, 0, 1),
      seed: 0x51c0de,
      commander: true,
    };
    const shoulder = riflemanShoulder(command);
    command.aim = Math.atan2(aim.y - shoulder.y, aim.x - shoulder.x);
    const commandMuzzle = riflemanMuzzle(command);
    this.commandMuzzle.x = commandMuzzle.x;
    this.commandMuzzle.y = commandMuzzle.y;

    // --- Ground glow, then shadows ------------------------------------------
    for (let i = 0; i < hostilePoses.length; i++) {
      const pose = hostilePoses[i];
      if (!pose) continue;
      const crawler = hostileRoles[i] === true;
      drawContactShadow(
        ctx,
        pose.x + (crawler ? pose.height * 0.1 : 0),
        pose.footY,
        pose.height * (crawler ? 0.5 : 0.3),
        0.5 * pose.alpha,
      );
    }

    // --- Depth-sorted pass ---------------------------------------------------
    items.sort((a, b) => a.y - b.y || a.rank - b.rank);
    const breach = clamp(sim.barricadeHitFlashMs / BREACH_MS, 0, 1);
    for (const item of items) {
      if (item.kind === "defender") {
        const pose = defenderPoses[item.index];
        if (pose) {
          drawFiringStep(ctx, pose.x, item.y, pose.height, integrity);
          drawRifleman(ctx, pose);
        }
      } else if (item.kind === "course") {
        let alarm = 0;
        for (const lane of attackLanes) {
          if (Math.abs(lane - item.y) < unit * 0.5) {
            alarm = still ? 0.6 : breach;
            break;
          }
        }
        drawWallCourse(ctx, view, item.index, integrity, alarm);
        if (item.index === view.commandIndex) {
          drawCommandPerch(ctx, view, integrity);
          drawRifleman(ctx, command);
        }
      } else {
        const pose = hostilePoses[item.index];
        if (!pose) continue;
        if (hostileRoles[item.index] === true) drawCrawler(ctx, pose);
        else drawWalker(ctx, pose);
      }
    }
    ctx.globalAlpha = 1;

    // --- Breach sparks, muzzle flashes, tracers, particles -------------------
    if (!still && breach > 0) {
      const lanes = attackLanes.length > 0 ? attackLanes : [view.midY];
      const tick = Math.floor(now / 70);
      const shown = Math.min(3, lanes.length);
      for (let i = 0; i < shown; i++) {
        const lane = lanes[(tick + i * 2) % lanes.length] ?? view.midY;
        const size = unit * depthScale(view, lane);
        drawBreachSparks(
          ctx,
          wallLeftAt(view, lane) + view.wallWidth * 1.04,
          lane - size * 0.42,
          size * 0.9,
          breach,
          tick + i,
          false,
        );
      }
    } else if (still && sim.phase === "wave") {
      for (let i = 0; i < attackLanes.length && i < 6; i++) {
        const lane = attackLanes[i] ?? view.midY;
        const size = unit * depthScale(view, lane);
        drawBreachSparks(
          ctx,
          wallLeftAt(view, lane) + view.wallWidth * 1.04,
          lane - size * 0.42,
          size * 0.9,
          1,
          0,
          true,
        );
      }
    }

    sim.defenders.forEach((defender, index) => {
      const pose = defenderPoses[index];
      const muzzle = this.muzzles[index];
      if (!pose || !muzzle || defender.muzzleFlashMs <= 0) return;
      drawMuzzleFlash(
        ctx,
        muzzle.x,
        muzzle.y,
        clamp(pose.aim, -1.1, 1.1),
        pose.height,
        clamp(defender.muzzleFlashMs / FLASH_MS, 0, 1),
        still,
      );
    });
    if (sim.playerMuzzleFlashMs > 0) {
      drawMuzzleFlash(
        ctx,
        commandMuzzle.x,
        commandMuzzle.y,
        clamp(command.aim, -1.1, 1.1),
        command.height * 1.15,
        clamp(sim.playerMuzzleFlashMs / FLASH_MS, 0, 1),
        still,
      );
    }

    for (const shot of sim.projectiles) {
      if (shot.ttlMs <= 0 || shot.maxTtlMs <= 0) continue;
      let fromX = arenaX(view, shot.fromX, shot.fromY);
      let fromY = shot.fromY * h;
      if (shot.source === "player") {
        fromX = commandMuzzle.x;
        fromY = commandMuzzle.y;
      } else {
        let nearest = 0.07;
        for (const muzzle of this.muzzles) {
          const gap = Math.abs(muzzle.lane - shot.fromY);
          if (gap < nearest) {
            nearest = gap;
            fromX = muzzle.x;
            fromY = muzzle.y;
          }
        }
      }
      const toX = arenaX(view, shot.toX, shot.toY);
      const toY = shot.toY * h;
      drawTracer(
        ctx,
        fromX,
        fromY,
        toX,
        toY - this.liftAt(toX, toY),
        shot.ttlMs / shot.maxTtlMs,
        shot.source === "player",
        still,
      );
    }

    for (const particle of sim.particles) {
      if (particle.ttlMs <= 0 || particle.maxTtlMs <= 0) continue;
      const px = arenaX(view, particle.x, particle.y);
      let py = particle.y * h;
      if (particle.kind === "spark" || particle.kind === "blood") {
        let entry = this.lifts.get(particle.id);
        if (!entry) {
          entry = { lift: this.liftAt(px, py), seen: this.frameCount };
          this.lifts.set(particle.id, entry);
        }
        entry.seen = this.frameCount;
        py -= entry.lift;
      }
      drawParticle(
        ctx,
        particle.kind,
        px,
        py,
        particle.vx * w,
        particle.vy * h,
        particle.ttlMs / particle.maxTtlMs,
        hashSeed(particle.id),
        unit,
      );
    }

    paintAmbient(ctx, view, now, this.dawnMix, still);
    this.veil ??= this.layer((sheet) => paintVeil(sheet, view));
    ctx.drawImage(this.veil, 0, 0, sheetW, sheetH);
    ctx.restore();

    if (sim.paused) {
      ctx.fillStyle = "rgba(13,16,12,0.34)";
      ctx.fillRect(0, 0, sheetW, sheetH);
    }

    // --- Overlays ------------------------------------------------------------
    const hovered =
      this.pointer.inside && this.pointer.fine
        ? (this.tagAt(this.pointer.x, this.pointer.y) ??
          this.unitAt(this.pointer.x, this.pointer.y, 3))
        : null;
    for (const record of records) record.tag = null;
    const selectedAddress = sim.selectedTokenAddress;

    for (const record of records) {
      if (!record.live || record.vital < 0) continue;
      drawVitalBar(
        ctx,
        record.bounds.x + record.bounds.w / 2,
        record.bounds.y - 6,
        clamp(record.height * 0.5, 14, 30),
        record.vital,
        record.accent,
      );
    }

    if (hovered && hovered.tokenAddress !== selectedAddress) {
      drawTargetBracket(ctx, hovered.bounds, INK.bone, 1, 0);
    }
    const spread = still ? 0 : 1.5 + 1.5 * Math.sin(now * 0.006);
    for (const record of records) {
      if (record.tokenAddress !== selectedAddress) continue;
      drawTargetBracket(ctx, record.bounds, INK.amber, 2, spread);
    }

    const fontPx = unit >= 44 ? 10 : 9;
    const font = `600 ${fontPx}px ${this.fontFamily}`;
    const queue = records
      .map((record) => {
        let priority = record.hostile ? 3 + record.footX / Math.max(1, w) : 2;
        if (!record.live) priority = 5;
        if (record.tokenAddress === selectedAddress) priority = 0;
        return { record, priority };
      })
      .sort((a, b) => a.priority - b.priority);
    const commandBounds = riflemanBounds(command);
    const placed: SpriteBounds[] = [commandBounds];
    for (const record of records) {
      if (record.hostile) continue;
      placed.push({
        x: record.bounds.x + record.bounds.w * 0.2,
        y: record.bounds.y,
        w: record.bounds.w * 1.1,
        h: record.bounds.h * 0.42,
      });
    }
    /** Preferred tag box for a unit, plus the vertical hop used to dodge clutter. */
    const seat = (
      record: UnitRecord,
      size: { w: number; h: number },
    ): { box: SpriteBounds; step: number } => {
      if (record.hostile) {
        const centre = record.bounds.x + record.bounds.w / 2;
        return {
          box: {
            x: clamp(Math.round(centre - size.w / 2), 2, Math.max(2, w - size.w - 2)),
            y: Math.max(
              2,
              Math.round(record.bounds.y - (record.vital >= 0 ? 12 : 7) - size.h),
            ),
            w: size.w,
            h: size.h,
          },
          step: 0,
        };
      }
      const beside = Math.round(record.bounds.x + record.bounds.w * 0.2 - 5 - size.w);
      if (beside >= 2) {
        return {
          box: {
            x: beside,
            y: Math.max(2, Math.round(record.bounds.y - size.h * 0.4)),
            w: size.w,
            h: size.h,
          },
          step: -(size.h + 3),
        };
      }
      // No room behind the wall on narrow fields: label the lane out front.
      return {
        box: {
          x: Math.round(wallLeftAt(view, record.footY) + view.wallWidth + 7),
          y: Math.round(record.bounds.y + record.bounds.h * 0.2),
          w: size.w,
          h: size.h,
        },
        step: size.h + 3,
      };
    };
    let drawn = 0;
    for (const { record, priority } of queue) {
      if (drawn >= MAX_TAGS) break;
      const forced = priority === 0;
      if (record.hostile && !forced && record.anchorX > 0.97) continue;
      const { box, step } = seat(record, tagSize(ctx, record.label, font, fontPx));
      const blocked = () => placed.some((other) => overlaps(box, other, 2));
      let clear = !blocked();
      if (record.hostile) {
        if (!clear && !forced) {
          box.x = Math.round(record.bounds.x + record.bounds.w + 4);
          box.y = Math.round(record.bounds.y + 2);
          clear = box.x + box.w <= w - 2 && !blocked();
        }
      } else {
        for (let hop = 0; hop < 3 && !clear; hop++) {
          box.y = Math.max(2, box.y + step);
          clear = !blocked();
        }
      }
      if (!clear && !forced) continue;
      let strength = record.live ? 1 : 0.5;
      if (record.crawler && record.live && !still && !forced && record !== hovered) {
        const flicker =
          Math.sin(now * 0.013 + (record.seed % 7)) *
          Math.sin(now * 0.031 + (record.seed % 5));
        if (flicker > 0.5) strength = 0.45;
      }
      drawTag(ctx, box, record.label, font, record.accent, record.crawler, strength);
      record.tag = box;
      placed.push(box);
      drawn += 1;
    }
    // Hovering never reorders the queue, so a tag cannot jump out from under
    // the pointer; an untagged unit just gains its label while pointed at.
    if (hovered && !hovered.tag) {
      const { box } = seat(hovered, tagSize(ctx, hovered.label, font, fontPx));
      drawTag(
        ctx,
        box,
        hovered.label,
        font,
        hovered.accent,
        hovered.crawler,
        hovered.live ? 1 : 0.5,
      );
      hovered.tag = box;
    }

    drawCommandMarker(ctx, command.x + command.height * 0.1, commandBounds.y - 11);

    if (combat) {
      drawSightline(ctx, commandMuzzle.x, commandMuzzle.y, aim.x, aim.y, 1);
    }
    if (combat || this.pointer.inside) {
      const mode: ReticleMode = !combat
        ? "idle"
        : sim.playerReloadMs > 0
          ? "reload"
          : sim.playerAmmo <= 0
            ? "empty"
            : "live";
      const progress =
        this.reloadSpan > 0 ? 1 - sim.playerReloadMs / this.reloadSpan : 0;
      drawReticle(ctx, aim.x, aim.y, mode, progress, combat ? this.hitPulse : 0, font);
    }

    const cursor =
      combat && this.pointer.inside && this.pointer.fine
        ? "none"
        : hovered
          ? "pointer"
          : "default";
    if (cursor !== this.cursor) {
      this.cursor = cursor;
      this.canvas.style.cursor = cursor;
    }

    if (this.frameCount % 120 === 0) {
      const stale = this.frameCount - 2;
      for (const [id, entry] of this.fades) {
        if (entry.seen < stale) this.fades.delete(id);
      }
      for (const [id, entry] of this.lifts) {
        if (entry.seen < stale) this.lifts.delete(id);
      }
    }
  }
}

export function LastStandCanvas({
  simState,
  soundEnabled,
  reducedMotion,
  onInput,
  onSelectToken,
  className = "",
}: LastStandCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<Battlefield | null>(null);
  const inputsRef = useRef<FieldInputs>({
    simState,
    soundEnabled,
    reducedMotion,
    onInput,
    onSelectToken,
  });
  const hintId = useId();

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;
    const field = new Battlefield(host, canvas, ctx, inputsRef.current);
    fieldRef.current = field;
    return () => {
      fieldRef.current = null;
      field.destroy();
    };
  }, []);

  useEffect(() => {
    const inputs: FieldInputs = {
      simState,
      soundEnabled,
      reducedMotion,
      onInput,
      onSelectToken,
    };
    inputsRef.current = inputs;
    fieldRef.current?.update(inputs);
  }, [simState, soundEnabled, reducedMotion, onInput, onSelectToken]);

  const sizing = /(^|\s)(h-|min-h-|aspect-)/.test(className) ? "" : "h-[440px]";

  return (
    <div
      ref={hostRef}
      role="application"
      tabIndex={0}
      aria-label={`Launchpad Survival battlefield for ${simState.sectorLabel}`}
      aria-describedby={hintId}
      className={`relative w-full min-w-0 overflow-hidden border border-border-strong bg-bg-recessed ${sizing} ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-pan-y select-none"
      />
      <p id={hintId} className="sr-only">
        Move the pointer to aim, then click or tap to fire. Press R to reload.
        Shift-click, right-click, or pick a unit tag to inspect its token. With
        the battlefield focused, arrow keys aim and Space fires.
      </p>
    </div>
  );
}
