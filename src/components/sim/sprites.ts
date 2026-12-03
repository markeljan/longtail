import { IBM_Plex_Mono } from "next/font/google";
import {
  ARENA_GROUND_BOTTOM_Y,
  ARENA_GROUND_TOP_Y,
  BARRICADE_X,
  EXTRACTION_GATE_Y,
  type SimFieldToken,
  type SimReplayState,
} from "@/lib/sim/contracts";

/**
 * Procedural canvas art for the battlefield: scenery, the barricade, unit
 * silhouettes, combat effects and overlay glyphs. Every function draws in CSS
 * pixels onto a context the caller has already scaled for the device.
 */

const trenchMono = IBM_Plex_Mono({ subsets: ["latin"], weight: "600", display: "swap" });
export const MONO = "600 11px " + trenchMono.style.fontFamily;
export const SMALL_MONO = "600 10px " + trenchMono.style.fontFamily;

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

export const INK = {
  canvas: "#0d100d",
  recessed: "#0d100c",
  ironStrong: "#3b4635",
  bone: "#ecefe6",
  olive: "#a7b19e",
  oliveMuted: "#828d79",
  amber: "#e8a828",
  rug: "#ef4444",
  copycat: "#e8a828",
  survivor: "#22c55e",
  zombie: "#949a7e",
  dead: "#9e4742",
  silhouette: "#090b08",
  skyline: "#0e110d",
} as const;

// ---------------------------------------------------------------------------
// Numeric and colour helpers
// ---------------------------------------------------------------------------

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOut(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 0..1 value for a unit seed and a trait index. */
function trait(seed: number, salt: number): number {
  let x = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const rgbCache = new Map<string, readonly [number, number, number]>();

function rgbOf(hex: string): readonly [number, number, number] {
  let rgb = rgbCache.get(hex);
  if (!rgb) {
    const value = Number.parseInt(hex.slice(1), 16);
    rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
    rgbCache.set(hex, rgb);
  }
  return rgb;
}

function mix(from: string, to: string, t: number): string {
  const a = rgbOf(from);
  const b = rgbOf(to);
  const k = clamp(t, 0, 1);
  return `rgb(${Math.round(lerp(a[0], b[0], k))},${Math.round(
    lerp(a[1], b[1], k),
  )},${Math.round(lerp(a[2], b[2], k))})`;
}

function tint(hex: string, alpha: number): string {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

const glowCache = new Map<string, HTMLCanvasElement>();

function glowSprite(color: string): HTMLCanvasElement | null {
  const cached = glowCache.get(color);
  if (cached) return cached;
  if (typeof document === "undefined") return null;
  const sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const g = sprite.getContext("2d");
  if (!g) return null;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, tint(color, 1));
  gradient.addColorStop(0.3, tint(color, 0.45));
  gradient.addColorStop(1, tint(color, 0));
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  glowCache.set(color, sprite);
  return sprite;
}

export function drawGlow(
  ctx: Ctx,
  color: string,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
): void {
  if (alpha <= 0.004) return;
  const sprite = glowSprite(color);
  if (!sprite) return;
  const previous = ctx.globalAlpha;
  ctx.globalAlpha = previous * Math.min(1, alpha);
  ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = previous;
}

function pillPath(ctx: Ctx, cx: number, cy: number, rx: number, ry: number): void {
  const r = Math.min(rx, ry);
  const x0 = cx - rx;
  const x1 = cx + rx;
  const y0 = cy - ry;
  const y1 = cy + ry;
  ctx.moveTo(x0 + r, y0);
  ctx.lineTo(x1 - r, y0);
  ctx.arcTo(x1, y0, x1, y0 + r, r);
  ctx.lineTo(x1, y1 - r);
  ctx.arcTo(x1, y1, x1 - r, y1, r);
  ctx.lineTo(x0 + r, y1);
  ctx.arcTo(x0, y1, x0, y1 - r, r);
  ctx.lineTo(x0, y0 + r);
  ctx.arcTo(x0, y0, x0 + r, y0, r);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Arena projection
// ---------------------------------------------------------------------------

export interface WallCourse {
  /** Ground line of this slice in px. */
  y: number;
  /** Left edge of the wall panel in px. */
  left: number;
  /** Local figure unit (base unit scaled by depth). */
  scale: number;
  kind: "bags" | "timber" | "sheet";
  board: boolean;
  jitter: readonly number[];
  /** Integrity thresholds below which pieces of this course fail. */
  breakAt: readonly number[];
}

export interface Mote {
  x: number;
  y: number;
  drift: number;
  rise: number;
  phase: number;
  size: number;
  ember: boolean;
}

export interface ArenaView {
  w: number;
  h: number;
  /** Height in px of a scale-1 standing figure at mid depth. */
  unit: number;
  groundTop: number;
  groundBottom: number;
  midY: number;
  /** Horizontal px shift per px of depth; gives the wall its lean. */
  shear: number;
  wallWidth: number;
  /** Front (hostile-facing) edge of the wall at mid depth. */
  wallRight: number;
  courses: WallCourse[];
  /** Course the command rifleman stands on. */
  commandIndex: number;
  motes: Mote[];
  campfire: { x: number; y: number } | null;
}

function depthAt(groundTop: number, groundBottom: number, py: number): number {
  const span = Math.max(1, groundBottom - groundTop);
  return 0.82 + 0.32 * clamp((py - groundTop) / span, 0, 1);
}

export function depthScale(view: ArenaView, py: number): number {
  return depthAt(view.groundTop, view.groundBottom, py);
}

export function createArenaView(width: number, height: number): ArenaView {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const groundTop = h * ARENA_GROUND_TOP_Y;
  const groundBottom = h * ARENA_GROUND_BOTTOM_Y;
  const span = Math.max(1, groundBottom - groundTop);
  const unit = clamp(Math.min(h * 0.135, w * 0.125), 22, 72);
  const shear = Math.min(span * 0.32, w * 0.12) / span;
  const midY = (groundTop + groundBottom) / 2;
  const wallWidth = unit * 0.72;
  const wallRight = w * BARRICADE_X - unit * 0.1;

  const rand = seededRandom(0x5eedba5e);
  const firstY = groundTop + unit * 0.2;
  const raw: number[] = [];
  for (let y = firstY; y <= groundBottom + unit * 0.24 && raw.length < 48; ) {
    raw.push(y);
    y += unit * depthAt(groundTop, groundBottom, y) * 0.5;
  }
  const lastRaw = raw[raw.length - 1] ?? firstY;
  const stretch = lastRaw > firstY ? (groundBottom - firstY) / (lastRaw - firstY) : 1;
  const ys = raw.map((value) => firstY + (value - firstY) * stretch);

  let commandIndex = 0;
  const commandY = lerp(groundTop, groundBottom, 0.54);
  ys.forEach((y, index) => {
    if (Math.abs(y - commandY) < Math.abs((ys[commandIndex] ?? y) - commandY)) {
      commandIndex = index;
    }
  });

  const cycle: WallCourse["kind"][] = ["timber", "sheet", "bags"];
  const courses: WallCourse[] = ys.map((y, index) => {
    const last = index === ys.length - 1;
    const turn = (index - commandIndex + 2 + cycle.length * 16) % cycle.length;
    return {
      y,
      left: wallRight - wallWidth + (midY - y) * shear,
      scale: unit * depthAt(groundTop, groundBottom, y),
      kind: index === commandIndex ? "bags" : last ? "timber" : (cycle[turn] ?? "bags"),
      board: last || index === commandIndex - 2,
      jitter: Array.from({ length: 8 }, () => rand() * 2 - 1),
      breakAt: Array.from({ length: 4 }, () => 0.12 + rand() * 0.8),
    };
  });

  const moteRand = seededRandom(0x0a5be4);
  const moteCount = Math.round(clamp((w * h) / 21000, 14, 44));
  const motes: Mote[] = Array.from({ length: moteCount }, () => {
    const ember = moteRand() < 0.34;
    return {
      x: moteRand(),
      y: moteRand(),
      drift: (ember ? -0.004 : -0.012) - moteRand() * 0.012,
      rise: ember ? 0.018 + moteRand() * 0.03 : -0.006 - moteRand() * 0.012,
      phase: moteRand() * TAU,
      size: ember ? 0.9 + moteRand() * 1.1 : 0.7 + moteRand() * 0.9,
      ember,
    };
  });

  const wallLeft = wallRight - wallWidth;
  const campfire =
    wallLeft > unit * 3.4
      ? { x: wallLeft * 0.4, y: lerp(groundTop, groundBottom, 0.66) }
      : null;

  return {
    w,
    h,
    unit,
    groundTop,
    groundBottom,
    midY,
    shear,
    wallWidth,
    wallRight,
    courses,
    commandIndex,
    motes,
    campfire,
  };
}

export function arenaX(view: ArenaView, nx: number, ny: number): number {
  return nx * view.w + (view.midY - ny * view.h) * view.shear;
}

export function arenaPoint(
  view: ArenaView,
  px: number,
  py: number,
): { x: number; y: number } {
  return {
    x: (px - (view.midY - py) * view.shear) / view.w,
    y: py / view.h,
  };
}

/** Left edge of the wall band at a given depth. */
export function wallLeftAt(view: ArenaView, py: number): number {
  return view.wallRight - view.wallWidth + (view.midY - py) * view.shear;
}

// ---------------------------------------------------------------------------
// Static scenery
// ---------------------------------------------------------------------------

function ruinPath(
  ctx: Ctx,
  x: number,
  base: number,
  width: number,
  height: number,
  rand: () => number,
  ruin: number,
): void {
  const top = base - height;
  let level = top + rand() * height * 0.1;
  ctx.moveTo(x, base + 2);
  ctx.lineTo(x, level);
  const steps = 2 + Math.floor(rand() * 4);
  for (let i = 1; i <= steps; i++) {
    const sx = x + (width * i) / steps;
    const next =
      rand() < ruin ? top + rand() * height * 0.46 : top + rand() * height * 0.06;
    if (rand() < 0.62) ctx.lineTo(sx, level);
    ctx.lineTo(sx, next);
    level = next;
  }
  ctx.lineTo(x + width, base + 2);
  ctx.closePath();
}

function towerPath(
  ctx: Ctx,
  x: number,
  base: number,
  height: number,
  width: number,
): void {
  const segments = 6;
  for (let i = 0; i < segments; i++) {
    const y0 = base - (height * i) / segments;
    const y1 = base - (height * (i + 1)) / segments;
    const half0 = (width / 2) * (1 - (i / segments) * 0.84);
    const half1 = (width / 2) * (1 - ((i + 1) / segments) * 0.84);
    ctx.moveTo(x - half0, y0);
    ctx.lineTo(x - half1, y1);
    ctx.moveTo(x + half0, y0);
    ctx.lineTo(x + half1, y1);
    ctx.moveTo(x - half0, y0);
    ctx.lineTo(x + half1, y1);
    ctx.moveTo(x + half0, y0);
    ctx.lineTo(x - half1, y1);
    ctx.moveTo(x - half1, y1);
    ctx.lineTo(x + half1, y1);
  }
  const tipY = base - height;
  ctx.moveTo(x, tipY);
  ctx.lineTo(x + width * 0.55, tipY - height * 0.1);
  ctx.moveTo(x - width * 0.42, tipY + height * 0.2);
  ctx.lineTo(x + width * 0.42, tipY + height * 0.2);
  ctx.moveTo(x - width * 0.3, tipY + height * 0.1);
  ctx.lineTo(x + width * 0.3, tipY + height * 0.1);
}

function lampPath(
  ctx: Ctx,
  x: number,
  base: number,
  height: number,
  dir: number,
  snapped: boolean,
): void {
  ctx.moveTo(x, base);
  if (snapped) {
    ctx.lineTo(x + dir * height * 0.05, base - height * 0.56);
    ctx.lineTo(x + dir * height * 0.3, base - height * 0.4);
    return;
  }
  ctx.lineTo(x, base - height * 0.84);
  ctx.quadraticCurveTo(x, base - height, x + dir * height * 0.24, base - height);
  ctx.lineTo(x + dir * height * 0.36, base - height * 0.96);
}

function hulkPath(ctx: Ctx, x: number, base: number, length: number): void {
  const k = length / 1.9;
  ctx.moveTo(x, base);
  ctx.lineTo(x + k * 0.02, base - k * 0.2);
  ctx.lineTo(x + k * 0.3, base - k * 0.26);
  ctx.lineTo(x + k * 0.52, base - k * 0.5);
  ctx.lineTo(x + k * 1.14, base - k * 0.53);
  ctx.lineTo(x + k * 1.46, base - k * 0.3);
  ctx.lineTo(x + k * 1.86, base - k * 0.25);
  ctx.lineTo(x + k * 1.9, base);
  ctx.closePath();
}

function paintCamp(ctx: Ctx, view: ArenaView): void {
  const fire = view.campfire;
  if (!fire) return;
  const { unit, groundTop, groundBottom } = view;
  const span = groundBottom - groundTop;
  const room = view.wallRight - view.wallWidth;

  // Tarp shelter against the far kerb.
  const tentW = Math.min(room * 0.46, unit * 3.6);
  const tentX = room * 0.07;
  const tentBase = groundTop + span * 0.2;
  const tentH = unit * 1.25;
  ctx.fillStyle = "#11140f";
  ctx.beginPath();
  ctx.moveTo(tentX, tentBase);
  ctx.lineTo(tentX + tentW * 0.16, tentBase - tentH);
  ctx.lineTo(tentX + tentW * 0.72, tentBase - tentH * 1.06);
  ctx.lineTo(tentX + tentW, tentBase);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(128,94,42,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tentX + tentW * 0.16, tentBase - tentH);
  ctx.lineTo(tentX + tentW * 0.72, tentBase - tentH * 1.06);
  ctx.lineTo(tentX + tentW, tentBase);
  ctx.stroke();
  ctx.fillStyle = "#090b08";
  ctx.beginPath();
  ctx.moveTo(tentX + tentW * 0.5, tentBase);
  ctx.lineTo(tentX + tentW * 0.62, tentBase - tentH * 0.7);
  ctx.lineTo(tentX + tentW * 0.76, tentBase);
  ctx.closePath();
  ctx.fill();

  // Supply crates.
  const crateX = room * 0.58;
  const crateBase = groundTop + span * 0.34;
  const boxes: readonly (readonly [number, number, number, number])[] = [
    [0, 0, 0.62, 0.44],
    [0.5, 0, 0.5, 0.36],
    [0.16, -0.44, 0.5, 0.34],
  ];
  for (const [bx, by, bw, bh] of boxes) {
    const x = crateX + bx * unit;
    const y = crateBase + by * unit - bh * unit;
    ctx.fillStyle = "#1a1710";
    ctx.fillRect(x, y, bw * unit, bh * unit);
    ctx.strokeStyle = "#2f2819";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, bw * unit - 1, bh * unit - 1);
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 1);
    ctx.lineTo(x + bw * unit - 1, y + bh * unit - 1);
    ctx.stroke();
    ctx.fillStyle = "rgba(128,94,42,0.5)";
    ctx.fillRect(x, y, bw * unit, 1);
  }

  // Burn barrel; the flame itself is animated in the ambient pass.
  const bw = unit * 0.34;
  const bh = unit * 0.46;
  ctx.fillStyle = "rgba(5,6,4,0.5)";
  ctx.beginPath();
  ctx.ellipse(fire.x, fire.y, bw * 0.9, bw * 0.24, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#231d14";
  ctx.fillRect(fire.x - bw / 2, fire.y - bh, bw, bh);
  ctx.fillStyle = "#3a2c1a";
  ctx.fillRect(fire.x - bw / 2, fire.y - bh, Math.max(1, bw * 0.2), bh);
  ctx.fillStyle = "#14110c";
  ctx.fillRect(fire.x - bw / 2, fire.y - bh * 0.7, bw, Math.max(1, bh * 0.07));
  ctx.fillRect(fire.x - bw / 2, fire.y - bh * 0.32, bw, Math.max(1, bh * 0.07));
  ctx.fillStyle = "rgba(232,168,40,0.55)";
  ctx.fillRect(fire.x - bw / 2, fire.y - bh, bw, 1);
}

// Each stop supplies zenith, skyline haze and reflected mud light.
const skyStops = [
  [0, "#090d10", "#171f1b", "#202822"],
  [270, "#101820", "#2d3130", "#282b24"],
  [330, "#252025", "#5a2b17", "#443024"],
  [405, "#393438", "#c97828", "#574434"],
  [480, "#232a24", "#5c604e", "#424638"],
  [960, "#232a24", "#5c604e", "#424638"],
  [1100, "#3d1715", "#b86120", "#533225"],
  [1230, "#231c25", "#50362b", "#342d27"],
  [1440, "#090d10", "#171f1b", "#202822"],
] as const;

export function paintDaylight(ctx: Ctx, view: ArenaView, minute: number, summary: boolean) {
  const { w, h, groundTop } = view;
  const time = summary ? 405 : clamp(minute, 0, 1440);
  const end = skyStops.findIndex(stop => stop[0] >= time);
  const a = skyStops[Math.max(0, end - 1)];
  const b = skyStops[end];
  const t = (time - a[0]) / Math.max(1, b[0] - a[0]);
  const sky = ctx.createLinearGradient(0, 0, 0, groundTop);
  sky.addColorStop(0, mix(a[1], b[1], t));
  sky.addColorStop(1, mix(a[2], b[2], t));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundTop + 1);

  const sunPhase = (time - 320) / 864;
  const daylight = Math.sin(Math.PI * sunPhase);
  const night = clamp(-daylight * 3, 0, 1);
  const ground = ctx.createLinearGradient(0, groundTop, 0, h);
  ground.addColorStop(0, mix(a[3], b[3], t));
  ground.addColorStop(1, "#171c15");
  ctx.fillStyle = ground;
  ctx.fillRect(0, groundTop, w, h - groundTop);
  ctx.fillStyle = tint(INK.bone, 0.45 * night);
  for (let i = 0; i < 35; i++) {
    ctx.fillRect(w * trait(5, i), groundTop * trait(11, i) * 0.76, i % 4 === 0 ? 1.6 : 1, 1);
  }
  const lunar = daylight < 0;
  const arc = lunar ? ((time + 256) % 1440) / 576 : sunPhase;
  const x = w * (0.16 + 0.72 * clamp(arc, 0, 1));
  const y = groundTop * (1.06 - 0.88 * Math.sin(Math.PI * arc));
  const radius = view.unit * (lunar ? 0.17 : 0.29);
  const color = lunar ? "#c1c6ae" : "#f6c179";
  drawGlow(ctx, color, x, y, radius * 6, radius * 4, lunar ? 0.12 : 0.32);
  ctx.fillStyle = tint(color, lunar ? 0.62 : 0.73);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  return night;
}

export function paintBackdrop(ctx: Ctx, view: ArenaView): void {
  const { w, h, groundTop, groundBottom, unit } = view;
  const rand = seededRandom(0x1a57f1a5);
  const skyH = groundTop;
  ctx.save();
  // Smoke columns standing over the ruins.
  for (let i = 0; i < 3; i++) {
    const baseX = w * (0.16 + rand() * 0.74);
    const lean = (rand() - 0.7) * unit * 0.5;
    for (let k = 0; k < 9; k++) {
      const t = k / 8;
      drawGlow(ctx, "#151712", baseX + lean * k + Math.sin(k * 1.3 + i) * unit * 0.12,
        skyH - skyH * 0.1 * k, unit * (0.48 + t * 1.55), unit * (0.5 + t * 0.9),
        0.42 * (1 - t) + 0.06);

    }
  }
  ctx.restore();

  // Far skyline, hazed by the glow.
  const far: { x: number; width: number; top: number }[] = [];
  ctx.fillStyle = "rgba(19,24,20,.64)";
  ctx.beginPath();
  for (let x = -unit * rand(); x < w + unit; ) {
    const width = unit * (0.55 + rand() * 1.0);
    const height = skyH * (0.2 + Math.pow(rand(), 1.5) * 0.52);
    ruinPath(ctx, x, skyH, width, height, rand, 0.35);
    far.push({ x, width, top: skyH - height });
    x += width * (0.82 + rand() * 0.5);
  }
  ctx.fill();
  ctx.fillStyle = "rgba(128,90,36,0.5)";
  const pane = Math.max(1, unit * 0.03);
  for (const block of far) {
    if (rand() < 0.55) continue;
    const count = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i++) {
      const wx = block.x + block.width * (0.15 + rand() * 0.7);
      const wy = block.top + (skyH - block.top) * (0.3 + rand() * 0.5);
      ctx.fillRect(Math.round(wx), Math.round(wy), pane, pane * 1.6);
    }
  }

  // Empty rooms on exposed upper floors, with broken rows of windows.
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (const block of far) {
    const floor = block.top + (skyH - block.top) * 0.45;
    const step = Math.max(5, unit * 0.13);
    for (let row = 0; row < 4; row++) {
      for (let col = 1; col <= 4; col++) {
        if (rand() < 0.43) continue;
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(block.x + col * block.width / 6, floor + row * step, step * 0.53, step * 0.65);
      }
    }
  }
  ctx.restore();

  // Antenna towers.
  ctx.strokeStyle = INK.skyline;
  ctx.lineWidth = Math.max(1, unit * 0.022);
  ctx.lineCap = "round";
  ctx.beginPath();
  const towerCount = w > unit * 16 ? 3 : 2;
  for (let i = 0; i < towerCount; i++) {
    const tx = w * (0.26 + (i / towerCount) * 0.62 + rand() * 0.08);
    towerPath(ctx, tx, skyH, skyH * (0.66 + rand() * 0.2), unit * (0.42 + rand() * 0.2));
  }
  ctx.stroke();

  // Near skyline.
  ctx.fillStyle = INK.skyline;
  ctx.beginPath();
  for (let x = -unit * 1.2 * rand(); x < w + unit; ) {
    const width = unit * (0.8 + rand() * 1.5);
    const height = skyH * (0.1 + Math.pow(rand(), 1.3) * 0.36);
    ruinPath(ctx, x, skyH, width, height, rand, 0.62);
    x += width * (0.7 + rand() * 0.9);
  }
  ctx.fill();

  // Burnt streetlamps along the far kerb.
  ctx.strokeStyle = INK.skyline;
  ctx.lineWidth = Math.max(1.2, unit * 0.036);
  ctx.beginPath();
  for (let x = unit * (1.5 + rand()); x < w; x += unit * (3 + rand() * 2.4)) {
    lampPath(
      ctx,
      x,
      skyH + 1,
      unit * (0.86 + rand() * 0.3),
      rand() < 0.5 ? -1 : 1,
      rand() < 0.4,
    );
  }
  ctx.stroke();

  // Road surface.
  // Chain-link perimeter against the skyline.
  const fenceHeight = unit * 0.39;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, groundTop - fenceHeight, w, fenceHeight);
  ctx.clip();
  ctx.strokeStyle = "rgba(135,140,118,0.27)";
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let x = -fenceHeight; x < w + fenceHeight; x += 8) {
    ctx.moveTo(x, groundTop);
    ctx.lineTo(x + fenceHeight, groundTop - fenceHeight);
    ctx.moveTo(x, groundTop);
    ctx.lineTo(x - fenceHeight, groundTop - fenceHeight);
  }
  ctx.stroke();
  ctx.fillStyle = INK.silhouette;
  for (let x = 3; x < w; x += unit * 1.4) ctx.fillRect(x, groundTop - fenceHeight, 3, fenceHeight);
  ctx.restore();

  ctx.strokeStyle = "rgba(11,14,10,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = -3; i < 9; i++) {
    ctx.moveTo(w * (0.48 + i * 0.045), groundTop);
    ctx.lineTo(w * i * 0.24, h);
  }
  ctx.stroke();

  const roadSpan = h - groundTop;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, groundTop + 2, w, roadSpan);
  ctx.clip();
  ctx.translate(view.wallRight + unit * 2.2, lerp(groundTop, groundBottom, 0.5));
  ctx.scale(1, 0.34);
  const washR = Math.max(w * 0.46, unit * 6);
  const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, washR);
  wash.addColorStop(0, "rgba(176,146,88,0.17)");
  wash.addColorStop(1, "rgba(176,146,88,0)");
  ctx.fillStyle = wash;
  ctx.fillRect(-washR, -washR, washR * 2, washR * 2);
  ctx.restore();

  for (let k = 1; k <= 9; k++) {
    const y = Math.round(groundTop + roadSpan * Math.pow(k / 10, 1.7)) + 0.5;
    ctx.strokeStyle = "rgba(8,9,6,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(236,232,220,0.028)";
    ctx.beginPath();
    ctx.moveTo(0, y + 1);
    ctx.lineTo(w, y + 1);
    ctx.stroke();
  }

  // Mud furrows break up the receding road surface.
  for (let i = 0; i < 72; i++) {
    const depth = rand();
    const x = rand() * w;
    const y = groundTop + depth * roadSpan;
    const length = (0.3 + rand() * 1.9) * unit * (0.36 + depth);
    const skew = (rand() - 0.2) * length * 0.12;
    ctx.fillStyle = "rgba(12,15,10,0.24)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length * 0.18, y - depth * 2);
    ctx.lineTo(x + length * 0.66, y + skew * 0.35);
    ctx.lineTo(x + length, y + skew);
    ctx.lineTo(x + length * 0.42, y + skew * 0.3 + depth * 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(183,170,130,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + length * 0.18, y - depth * 2);
    ctx.lineTo(x + length * 0.58, y + skew * 0.32);
    ctx.stroke();
  }

  // Hazard hatching painted on the asphalt ahead of the wall.
  ctx.save();
  ctx.beginPath();
  const hatchNear = view.wallRight + unit * 0.12;
  const hatchFar = view.wallRight + unit * 0.9;
  const topShift = (view.midY - groundTop) * view.shear;
  const bottomShift = (view.midY - groundBottom) * view.shear;
  ctx.moveTo(hatchNear + topShift, groundTop + 2);
  ctx.lineTo(hatchFar + topShift, groundTop + 2);
  ctx.lineTo(hatchFar + bottomShift, groundBottom + unit * 0.2);
  ctx.lineTo(hatchNear + bottomShift, groundBottom + unit * 0.2);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = "rgba(232,168,40,0.075)";
  ctx.lineWidth = unit * 0.1;
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (let y = groundTop - unit; y < groundBottom + unit * 1.5; y += unit * 0.34) {
    ctx.moveTo(hatchNear - unit, y + unit * 0.5);
    ctx.lineTo(hatchFar + unit, y - unit * 0.5);
  }
  ctx.stroke();
  ctx.restore();

  // Cracks.
  const crackCount = Math.round(clamp(w / (unit * 1.9), 7, 22));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < crackCount; i++) {
    let cx = rand() * w;
    let cy = groundTop + roadSpan * (0.06 + rand() * 0.86);
    const points: number[] = [cx, cy];
    const segments = 4 + Math.floor(rand() * 5);
    for (let k = 0; k < segments; k++) {
      cx += unit * (0.2 + rand() * 0.5) * (rand() < 0.86 ? 1 : -1);
      cy += unit * (rand() - 0.5) * 0.28;
      points.push(cx, cy);
    }
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? "rgba(74,68,46,0.22)" : "rgba(7,8,6,0.62)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const lift = pass === 0 ? 1 : 0;
      ctx.moveTo(points[0] ?? 0, (points[1] ?? 0) + lift);
      for (let k = 2; k < points.length; k += 2) {
        ctx.lineTo(points[k] ?? 0, (points[k + 1] ?? 0) + lift);
      }
      ctx.stroke();
    }
    if (rand() < 0.45 && points.length >= 6) {
      const bx = points[4] ?? 0;
      const by = points[5] ?? 0;
      ctx.strokeStyle = "rgba(7,8,6,0.5)";
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + unit * 0.2, by + unit * 0.12);
      ctx.lineTo(bx + unit * 0.36, by + unit * 0.1);
      ctx.stroke();
    }
  }

  // Gravel speckle.
  const speckles = Math.round(clamp((w * roadSpan) / 260, 200, 1600));
  for (let i = 0; i < speckles; i++) {
    const light = rand() < 0.42;
    ctx.fillStyle = light
      ? `rgba(196,184,140,${0.03 + rand() * 0.07})`
      : `rgba(6,7,5,${0.12 + rand() * 0.2})`;
    ctx.fillRect(
      Math.floor(rand() * w),
      Math.floor(groundTop + 2 + rand() * (roadSpan - 2)),
      rand() < 0.2 ? 2 : 1,
      1,
    );
  }

  // Wrecks abandoned on the far kerb.
  const hulks = w > unit * 14 ? [0.44, 0.76] : [0.72];
  for (const at of hulks) {
    const hx = w * at + rand() * unit;
    const length = unit * (1.7 + rand() * 0.5);
    const base = groundTop + unit * 0.1;
    ctx.fillStyle = "rgba(5,6,4,0.45)";
    ctx.beginPath();
    ctx.ellipse(hx + length / 2, base, length * 0.56, unit * 0.07, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#0c0f0b";
    ctx.beginPath();
    hulkPath(ctx, hx, base, length);
    ctx.fill();
    const k = length / 1.9;
    ctx.fillStyle = "rgba(98,72,32,0.5)";
    ctx.beginPath();
    ctx.moveTo(hx + k * 0.42, base - k * 0.28);
    ctx.lineTo(hx + k * 0.58, base - k * 0.46);
    ctx.lineTo(hx + k * 0.8, base - k * 0.47);
    ctx.lineTo(hx + k * 0.8, base - k * 0.28);
    ctx.closePath();
    ctx.moveTo(hx + k * 0.88, base - k * 0.28);
    ctx.lineTo(hx + k * 0.88, base - k * 0.47);
    ctx.lineTo(hx + k * 1.1, base - k * 0.48);
    ctx.lineTo(hx + k * 1.32, base - k * 0.29);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(128,94,42,0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx + k * 0.3, base - k * 0.26);
    ctx.lineTo(hx + k * 0.52, base - k * 0.5);
    ctx.lineTo(hx + k * 1.14, base - k * 0.53);
    ctx.lineTo(hx + k * 1.46, base - k * 0.3);
    ctx.stroke();
    ctx.fillStyle = "#080a07";
    for (const wheel of [0.36, 1.5]) {
      ctx.beginPath();
      ctx.ellipse(hx + k * wheel, base - k * 0.04, k * 0.17, k * 0.15, 0, 0, TAU);
      ctx.fill();
    }
  }

  paintCamp(ctx, view);
}

/** Murk, vignette and foreground rubble drawn over the units. */
export function paintVeil(ctx: Ctx, view: ArenaView): void {
  const { w, h, groundBottom, unit } = view;
  const rand = seededRandom(0x7e11ed);

  const murk = ctx.createLinearGradient(w * 0.84, 0, w, 0);
  murk.addColorStop(0, "rgba(11,13,10,0)");
  murk.addColorStop(1, "rgba(11,13,10,0.84)");
  ctx.fillStyle = murk;
  ctx.fillRect(w * 0.84, 0, w * 0.16 + 1, h);

  const reach = Math.hypot(w, h) * 0.62;
  const vignette = ctx.createRadialGradient(
    w * 0.46,
    h * 0.55,
    Math.min(w, h) * 0.42,
    w * 0.46,
    h * 0.55,
    reach,
  );
  vignette.addColorStop(0, "rgba(8,9,7,0)");
  vignette.addColorStop(1, "rgba(8,9,7,0.6)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // Rubble berm along the near kerb.
  const berm = groundBottom + (h - groundBottom) * 0.42;
  ctx.fillStyle = "#080a07";
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, berm);
  for (let x = 0; x < w; ) {
    const step = unit * (0.18 + rand() * 0.5);
    x += step;
    ctx.lineTo(x, berm + (rand() - 0.6) * (h - groundBottom) * 0.42);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#080a07";
  ctx.lineWidth = Math.max(1.5, unit * 0.05);
  ctx.lineCap = "round";
  const posts: number[] = [];
  ctx.beginPath();
  for (let x = unit * (0.6 + rand()); x < w; x += unit * (2.2 + rand() * 2.6)) {
    const tilt = (rand() - 0.5) * unit * 0.24;
    const top = groundBottom + (h - groundBottom) * (0.02 + rand() * 0.2);
    ctx.moveTo(x, h);
    ctx.lineTo(x + tilt, top);
    posts.push(x + tilt, top);
  }
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(8,10,7,0.9)";
  ctx.beginPath();
  for (let i = 0; i + 3 < posts.length; i += 2) {
    const ax = posts[i] ?? 0;
    const ay = (posts[i + 1] ?? 0) + unit * 0.06;
    const bx = posts[i + 2] ?? 0;
    const by = (posts[i + 3] ?? 0) + unit * 0.06;
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + unit * 0.2, bx, by);
  }
  ctx.stroke();
}

/** Drifting ash, embers, low smoke and the camp fire. */
export function paintAmbient(
  ctx: Ctx,
  view: ArenaView,
  clock: number,
  warmth: number,
  still: boolean,
): void {
  const { w, h, unit, groundTop } = view;
  const t = still ? 0 : clock / 1000;

  for (let i = 0; i < 3; i++) {
    const span = w + unit * 12;
    const x = ((((i * 0.37 + 0.2) * span - t * (7 + i * 3)) % span) + span) % span;
    drawGlow(
      ctx,
      "#17160f",
      x - unit * 6,
      groundTop - unit * (0.3 + i * 0.42),
      unit * (5 + i * 1.4),
      unit * (0.8 + i * 0.22),
      0.5 - warmth * 0.2,
    );
  }

  const fire = view.campfire;
  if (fire) {
    const flicker = still
      ? 0.75
      : 0.72 + 0.16 * Math.sin(t * 9.1) + 0.12 * Math.sin(t * 15.7 + 1.3);
    const top = fire.y - unit * 0.46;
    drawGlow(ctx, "#e8a828", fire.x, fire.y - unit * 0.1, unit * 2.6, unit * 0.9, 0.16 * flicker);
    drawGlow(ctx, "#e8a828", fire.x, top, unit * 0.9, unit * 0.9, 0.42 * flicker);
    const sway = still ? 0 : Math.sin(t * 7.3) * unit * 0.04;
    ctx.fillStyle = "#e8a828";
    ctx.beginPath();
    ctx.moveTo(fire.x - unit * 0.13, top);
    ctx.quadraticCurveTo(
      fire.x - unit * 0.1 + sway,
      top - unit * 0.2 * flicker,
      fire.x + sway * 1.6,
      top - unit * 0.42 * flicker,
    );
    ctx.quadraticCurveTo(fire.x + unit * 0.11 + sway, top - unit * 0.16, fire.x + unit * 0.13, top);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fbe7b0";
    ctx.beginPath();
    ctx.moveTo(fire.x - unit * 0.06, top);
    ctx.quadraticCurveTo(fire.x + sway * 0.6, top - unit * 0.22 * flicker, fire.x + unit * 0.06, top);
    ctx.closePath();
    ctx.fill();
  }

  const fade = 1 - warmth * 0.45;
  for (const mote of view.motes) {
    const mx = (((mote.x + t * mote.drift) % 1) + 1) % 1;
    const my = (((mote.y - t * mote.rise) % 1) + 1) % 1;
    const sway = still ? 0 : Math.sin(t * 0.9 + mote.phase) * unit * 0.12;
    const x = mx * w + sway;
    const y = my * h * 0.94;
    const pulse = still ? 0.7 : 0.55 + 0.45 * Math.sin(t * 2.3 + mote.phase);
    if (mote.ember) {
      drawGlow(ctx, "#e8a828", x, y, mote.size * 4, mote.size * 4, 0.3 * pulse * fade);
      ctx.fillStyle = `rgba(246,196,94,${(0.5 + 0.4 * pulse) * fade})`;
      ctx.fillRect(x - mote.size / 2, y - mote.size / 2, mote.size, mote.size);
    } else {
      ctx.fillStyle = `rgba(167,177,158,${0.12 + 0.1 * pulse})`;
      ctx.fillRect(x, y, mote.size, mote.size);
    }
  }
}

// ---------------------------------------------------------------------------
// Barricade
// ---------------------------------------------------------------------------

interface WallTones {
  key: number;
  bag: string;
  bagLight: string;
  bagDark: string;
  timber: string;
  timberAlt: string;
  timberLight: string;
  timberDark: string;
  sheet: string;
  sheetLight: string;
  sheetDark: string;
  rust: string;
  wire: string;
  barb: string;
  tape: string;
}

let toneMemo: WallTones | null = null;

function wallTones(integrity: number): WallTones {
  const key = Math.round(clamp(integrity, 0, 1) * 40);
  if (toneMemo && toneMemo.key === key) return toneMemo;
  const char = (1 - key / 40) * 0.55;
  toneMemo = {
    key,
    bag: mix("#474230", "#15140e", char),
    bagLight: mix("#787051", "#23221a", char),
    bagDark: mix("#1d1c13", "#0a0a07", char),
    timber: mix("#4a3823", "#15100b", char),
    timberAlt: mix("#3b2c1b", "#120d09", char),
    timberLight: mix("#7c6040", "#261c12", char),
    timberDark: mix("#1e160e", "#090705", char),
    sheet: mix("#4c4136", "#16120e", char),
    sheetLight: mix("#84735f", "#2a231c", char),
    sheetDark: mix("#27211b", "#0b0907", char),
    rust: mix("#8c4a1e", "#2a1608", char),
    wire: mix("#77745d", "#34332a", char),
    barb: mix("#a29e80", "#454437", char),
    tape: mix("#d99e26", "#6d5519", char * 1.3),
  };
  return toneMemo;
}

function drawBag(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tones: WallTones,
  slumped: boolean,
): void {
  const y = slumped ? cy + ry * 0.4 : cy;
  const height = slumped ? ry * 0.72 : ry;
  ctx.fillStyle = tones.bag;
  ctx.beginPath();
  pillPath(ctx, cx, y, rx, height);
  ctx.fill();
  ctx.strokeStyle = tones.bagDark;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = tones.bagLight;
  ctx.lineWidth = Math.max(1, height * 0.24);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.62, y - height * 0.5);
  ctx.quadraticCurveTo(cx, y - height * 0.8, cx + rx * 0.62, y - height * 0.5);
  ctx.stroke();
  ctx.strokeStyle = tones.bagDark;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx + rx * 0.64, y - height * 0.5);
  ctx.lineTo(cx + rx * 0.68, y + height * 0.5);
  ctx.stroke();
  if (slumped) {
    ctx.fillStyle = tones.bagLight;
    ctx.beginPath();
    ctx.moveTo(cx + rx * 0.5, y + height);
    ctx.lineTo(cx + rx * 1.3, y + height * 1.5);
    ctx.lineTo(cx + rx * 0.2, y + height * 1.5);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPost(
  ctx: Ctx,
  x: number,
  base: number,
  width: number,
  height: number,
  tilt: number,
  tones: WallTones,
): void {
  ctx.save();
  ctx.translate(x, base);
  ctx.rotate(tilt);
  ctx.fillStyle = tones.timberAlt;
  ctx.fillRect(-width / 2, -height, width, height);
  ctx.fillStyle = tones.timberLight;
  ctx.fillRect(-width / 2, -height, Math.max(1, width * 0.26), height);
  ctx.fillRect(-width / 2, -height, width, 1);
  ctx.fillStyle = tones.timberDark;
  ctx.fillRect(width / 2 - 1, -height, 1, height);
  ctx.restore();
}

function drawBoard(
  ctx: Ctx,
  cx: number,
  cy: number,
  length: number,
  thick: number,
  tilt: number,
  tones: WallTones,
  broken: boolean,
  alt: boolean,
): void {
  const halves = broken
    ? [
        { from: -0.5, to: -0.08, turn: 0.16, drop: 0 },
        { from: 0.07, to: 0.5, turn: -0.42, drop: thick * 0.9 },
      ]
    : [{ from: -0.5, to: 0.5, turn: 0, drop: 0 }];
  for (const half of halves) {
    ctx.save();
    ctx.translate(cx, cy + half.drop);
    ctx.rotate(tilt + half.turn);
    const x0 = half.from * length;
    const x1 = half.to * length;
    ctx.fillStyle = broken ? tones.timberDark : alt ? tones.timberAlt : tones.timber;
    ctx.beginPath();
    if (broken) {
      const jag = thick * 0.5;
      const inner = half.from < 0 ? x1 : x0;
      const outer = half.from < 0 ? x0 : x1;
      const dir = half.from < 0 ? 1 : -1;
      ctx.moveTo(outer, -thick / 2);
      ctx.lineTo(inner, -thick / 2);
      ctx.lineTo(inner + dir * jag, -thick * 0.18);
      ctx.lineTo(inner - dir * jag * 0.4, thick * 0.08);
      ctx.lineTo(inner + dir * jag * 0.7, thick / 2);
      ctx.lineTo(outer, thick / 2);
      ctx.closePath();
    } else {
      ctx.rect(x0, -thick / 2, x1 - x0, thick);
    }
    ctx.fill();
    ctx.fillStyle = broken ? tones.timber : tones.timberLight;
    ctx.fillRect(x0, -thick / 2, x1 - x0, Math.max(1, thick * 0.16));
    ctx.fillStyle = tones.timberDark;
    ctx.fillRect(x0, thick / 2 - 1, x1 - x0, 1);
    ctx.fillRect(x0 + (x1 - x0) * 0.22, -thick * 0.06, (x1 - x0) * 0.5, 1);
    ctx.restore();
  }
}

function drawHazardBoard(
  ctx: Ctx,
  x: number,
  y: number,
  length: number,
  thick: number,
  tilt: number,
  tones: WallTones,
  broken: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt + (broken ? 0.24 : 0));
  const reach = broken ? length * 0.6 : length;
  ctx.beginPath();
  ctx.rect(0, -thick / 2, reach, thick);
  ctx.fillStyle = "#14130e";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = tones.tape;
  const step = thick * 1.7;
  for (let k = -thick; k < reach + thick; k += step) {
    ctx.beginPath();
    ctx.moveTo(k, thick / 2);
    ctx.lineTo(k + step * 0.5, thick / 2);
    ctx.lineTo(k + step * 0.5 + thick, -thick / 2);
    ctx.lineTo(k + thick, -thick / 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "#0a0a07";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, -thick / 2 + 0.5, reach - 1, thick - 1);
  ctx.fillStyle = "rgba(255,244,214,0.22)";
  ctx.fillRect(0, -thick / 2, reach, 1);
  ctx.restore();
}

const BAG_ROW = 0.19;
const BAG_PITCH = 0.93;
const STACK_ROWS = 4;

/** Nominal top of a course above its ground line, in course units. */
function crestOf(kind: WallCourse["kind"]): number {
  if (kind === "bags") return BAG_ROW * BAG_PITCH * STACK_ROWS;
  return kind === "timber" ? 0.9 : 0.82;
}

/** Feet height of the command rifleman above its course ground line. */
export const COMMAND_DECK = BAG_ROW * BAG_PITCH * STACK_ROWS + 0.06;

/** Height of the step defenders stand on, in figure heights. */
export const FIRING_STEP = 0.2;

export function drawFiringStep(
  ctx: Ctx,
  x: number,
  ground: number,
  size: number,
  integrity: number,
): void {
  const tones = wallTones(integrity);
  const width = size * 0.56;
  const height = size * FIRING_STEP;
  const left = Math.round(x - width * 0.46);
  const top = Math.round(ground - height);
  ctx.fillStyle = "rgba(4,5,3,0.4)";
  ctx.beginPath();
  ctx.ellipse(x, ground, width * 0.62, size * 0.05, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = tones.timberAlt;
  ctx.fillRect(left, top, width, height);
  ctx.fillStyle = tones.timberLight;
  ctx.fillRect(left, top, width, Math.max(1, size * 0.03));
  ctx.fillStyle = tones.timberDark;
  ctx.fillRect(left, top + height * 0.52, width, 1);
  ctx.fillRect(left + width * 0.3, top, 1, height);
  ctx.fillRect(left + width * 0.72, top, 1, height);
}

/** One depth slice of the barricade, drawn far to near by the caller. */
export function drawWallCourse(
  ctx: Ctx,
  view: ArenaView,
  index: number,
  integrity: number,
  alarm: number,
): void {
  const course = view.courses[index];
  if (!course) return;
  const tones = wallTones(integrity);
  const s = course.scale;
  const panel = view.wallWidth;
  const ox = course.left;
  const oy = course.y;
  const j = course.jitter;
  const fails = (slot: number) => (course.breakAt[slot] ?? 0) > integrity;
  const breached = integrity <= 0.001;
  const ruined = breached && fails(3) && index !== view.commandIndex;
  const bagH = s * BAG_ROW;
  const bagRx = panel * 0.27;
  const bagRy = bagH * 0.52;

  ctx.fillStyle = "rgba(4,5,3,0.45)";
  ctx.beginPath();
  ctx.ellipse(ox + panel * 0.72, oy + s * 0.02, panel * 0.74, s * 0.1, 0, 0, TAU);
  ctx.fill();

  drawBag(ctx, ox + panel * 0.25, oy - bagH * 0.5, bagRx, bagRy, tones, false);
  drawBag(ctx, ox + panel * 0.76, oy - bagH * 0.5, bagRx, bagRy, tones, false);

  let crest = bagH;
  if (course.kind === "bags") {
    const rows = ruined ? 2 : STACK_ROWS;
    for (let row = 1; row < rows; row++) {
      const y = oy - bagH * (row + 0.5) * BAG_PITCH;
      const nudge = (j[row] ?? 0) * 0.035;
      if (row % 2 === 1) {
        drawBag(ctx, ox + panel * 0.03, y, panel * 0.13, bagRy, tones, false);
        drawBag(ctx, ox + panel * 0.98, y, panel * 0.13, bagRy, tones, false);
        drawBag(ctx, ox + panel * (0.5 + nudge), y, bagRx * 1.06, bagRy, tones, false);
      } else {
        const lost =
          row === rows - 1 && index !== view.commandIndex && fails(0) && integrity < 0.6;
        drawBag(ctx, ox + panel * (0.25 + nudge), y, bagRx, bagRy, tones, false);
        if (lost) {
          drawBag(ctx, ox + panel * 1.24, oy - bagH * 0.45, bagRx * 0.94, bagRy, tones, true);
        } else {
          drawBag(
            ctx,
            ox + panel * (0.76 + nudge),
            y,
            bagRx,
            bagRy,
            tones,
            index !== view.commandIndex && fails(1) && integrity < 0.4,
          );
        }
      }
    }
    crest = bagH * BAG_PITCH * rows;
  } else if (course.kind === "timber") {
    const postW = Math.max(3, s * 0.1);
    const postH = s * (ruined ? 0.46 : 0.9);
    const lean = integrity < 0.3 && fails(2) ? 0.2 : 0;
    drawPost(ctx, ox + panel * 0.12, oy, postW, postH * 0.94, (j[5] ?? 0) * 0.05 - lean * 0.5, tones);
    drawPost(ctx, ox + panel * 0.9, oy, postW, postH, (j[6] ?? 0) * 0.05 + lean, tones);
    const thick = Math.max(3.5, s * 0.14);
    const heights = [0.2, 0.4, 0.6, 0.79];
    const bolt = Math.max(1.4, s * 0.03);
    heights.forEach((at, k) => {
      if (ruined && k > 1) return;
      const broken =
        breached ||
        (k === 2 && fails(0)) ||
        (k === 0 && fails(1)) ||
        (k === 3 && fails(2)) ||
        (k === 1 && fails(0) && fails(1));
      const by = oy - s * at;
      drawBoard(
        ctx,
        ox + panel * (0.5 + (j[k] ?? 0) * 0.03),
        by,
        panel * 1.1,
        thick,
        (j[k + 1] ?? 0) * 0.045,
        tones,
        broken,
        k % 2 === 1,
      );
      if (!broken) {
        ctx.fillStyle = tones.barb;
        ctx.fillRect(ox + panel * 0.12 - bolt / 2, by - bolt / 2, bolt, bolt);
        ctx.fillRect(ox + panel * 0.9 - bolt / 2, by - bolt / 2, bolt, bolt);
      }
    });
    crest = postH;
  } else {
    const postW = Math.max(3, s * 0.1);
    drawPost(ctx, ox + panel * 0.86, oy, postW, s * (ruined ? 0.4 : 0.88), (j[5] ?? 0) * 0.04, tones);
    const rise = s * (ruined ? 0.4 : 0.82);
    const top = oy - rise;
    const bottom = oy - s * 0.03;
    const x0 = ox + panel * 0.01;
    const x1 = ox + panel * 1.0;
    const leanTop = -panel * (0.07 + (fails(1) ? 0.09 : 0));
    const ridge = Math.max(3, s * 0.075);

    ctx.fillStyle = tones.sheet;
    ctx.beginPath();
    ctx.moveTo(x0, bottom);
    ctx.lineTo(x0 + leanTop, top);
    for (let x = x0; x < x1 - 0.5; x += ridge) {
      const next = Math.min(x1, x + ridge);
      ctx.quadraticCurveTo(
        (x + next) / 2 + leanTop,
        top - ridge * 0.42,
        next + leanTop,
        top,
      );
    }
    ctx.lineTo(x1, bottom);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.lineWidth = Math.max(1, ridge * 0.3);
    ctx.lineCap = "butt";
    for (let x = x0; x < x1 + ridge; x += ridge) {
      ctx.strokeStyle = tones.sheetLight;
      ctx.beginPath();
      ctx.moveTo(x + ridge * 0.28, bottom);
      ctx.lineTo(x + ridge * 0.28 + leanTop, top - ridge);
      ctx.stroke();
      ctx.strokeStyle = tones.sheetDark;
      ctx.beginPath();
      ctx.moveTo(x + ridge * 0.86, bottom);
      ctx.lineTo(x + ridge * 0.86 + leanTop, top - ridge);
      ctx.stroke();
    }
    ctx.fillStyle = tint("#8c4a1e", 0.42 * (0.4 + integrity * 0.6));
    ctx.fillRect(x0 + panel * (0.14 + (j[6] ?? 0) * 0.05), top - ridge, panel * 0.2, rise * 0.5);
    ctx.fillRect(x0 + panel * 0.52, top + rise * 0.3, panel * 0.14, rise * 0.7);
    ctx.fillRect(x0 - panel * 0.1, bottom - rise * 0.16, panel * 1.2, rise * 0.16);
    if (fails(0)) {
      ctx.fillStyle = "#070806";
      ctx.beginPath();
      ctx.moveTo(x0 + panel * 0.3, top + rise * 0.22);
      ctx.lineTo(x0 + panel * 0.5, top + rise * 0.4);
      ctx.lineTo(x0 + panel * 0.34, top + rise * 0.62);
      ctx.lineTo(x0 + panel * 0.2, top + rise * 0.42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = tones.barb;
    const rivet = Math.max(1.2, s * 0.026);
    ctx.fillRect(ox + panel * 0.86 - rivet / 2, top + rise * 0.2, rivet, rivet);
    ctx.fillRect(ox + panel * 0.86 - rivet / 2, top + rise * 0.62, rivet, rivet);
    crest = rise;
  }

  if (course.board) {
    drawHazardBoard(
      ctx,
      ox + panel * 0.04,
      oy - s * (course.kind === "timber" ? 0.5 : 0.36),
      panel * 1.0,
      Math.max(4, s * 0.15),
      (j[7] ?? 0) * 0.06 - 0.02,
      tones,
      fails(2) && integrity < 0.45,
    );
  }

  // Hazard tape strung from the previous course.
  const prev = view.courses[index - 1];
  if (prev && !ruined) {
    const ax = prev.left + panel * 1.02;
    const ay = prev.y - prev.scale * crestOf(prev.kind) * 0.8;
    const bx = ox + panel * 1.02;
    const by = oy - s * crestOf(course.kind) * 0.8;
    const width = Math.max(1.6, s * 0.04);
    const torn = fails(2);
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? "#14130d" : tones.tape;
      ctx.lineWidth = pass === 0 ? width + 1 : width;
      ctx.lineCap = "butt";
      ctx.setLineDash(pass === 0 ? [] : [width * 2, width * 1.5]);
      ctx.beginPath();
      if (torn) {
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + panel * 0.12, by + s * 0.14, bx + panel * 0.06, by + s * 0.36);
      } else {
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(
          (ax + bx) / 2 + panel * 0.14,
          (ay + by) / 2 + s * 0.1,
          bx,
          by,
        );
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Barbed wire coil along the crest.
  if (!ruined && index !== view.commandIndex) {
    const wireY = oy - crest - s * 0.03;
    const loopRx = panel * 0.12;
    const loopRy = s * 0.085;
    const turn = -0.36;
    const barbs: number[] = [];
    ctx.strokeStyle = tones.wire;
    ctx.lineWidth = Math.max(0.8, s * 0.016);
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      if (k % 2 === 1 && fails(k === 1 ? 1 : 2) && integrity < 0.7) continue;
      const lx = ox + panel * (0.1 + k * 0.2);
      const ly = wireY + Math.sin(k * 1.7 + index) * s * 0.02;
      ctx.moveTo(lx + Math.cos(turn) * loopRx, ly + Math.sin(turn) * loopRx);
      ctx.ellipse(lx, ly, loopRx, loopRy, turn, 0, TAU);
      if (k % 2 === 0) barbs.push(lx - loopRx * 0.4, ly - loopRy * 0.86);
      else barbs.push(lx + loopRx * 0.7, ly + loopRy * 0.5);
    }
    ctx.stroke();
    ctx.strokeStyle = tones.barb;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const barb = Math.max(1.3, s * 0.03);
    for (let i = 0; i + 1 < barbs.length; i += 2) {
      const bx = barbs[i] ?? 0;
      const by = barbs[i + 1] ?? 0;
      ctx.moveTo(bx - barb, by - barb);
      ctx.lineTo(bx + barb, by + barb);
      ctx.moveTo(bx - barb, by + barb);
      ctx.lineTo(bx + barb, by - barb);
    }
    ctx.stroke();
  }

  if (alarm > 0.01) {
    ctx.strokeStyle = tint(INK.rug, Math.min(0.85, alarm));
    ctx.lineWidth = 2;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(ox + panel * 1.06, oy - crest);
    ctx.lineTo(ox + panel * 1.06, oy);
    ctx.stroke();
  }
}

/** Pallet and parapet the command rifleman stands on. */
export function drawCommandPerch(ctx: Ctx, view: ArenaView, integrity: number): void {
  const course = view.courses[view.commandIndex];
  if (!course) return;
  const tones = wallTones(integrity);
  const s = course.scale;
  const panel = view.wallWidth;
  const deck = course.y - s * COMMAND_DECK;
  const x0 = course.left - panel * 0.04;
  const width = panel * 1.08;
  const thick = Math.max(2.5, s * 0.06);
  ctx.fillStyle = tones.timber;
  ctx.fillRect(x0, deck, width, thick);
  ctx.fillStyle = tones.timberLight;
  ctx.fillRect(x0, deck, width, 1);
  ctx.fillStyle = tones.timberDark;
  ctx.fillRect(x0, deck + thick - 1, width, 1);
  for (const at of [0.2, 0.5, 0.8]) {
    ctx.fillRect(x0 + width * at, deck, 1, thick);
  }
  drawBag(ctx, course.left + panel * 0.9, deck - s * 0.09, panel * 0.22, s * 0.085, tones, false);
}

export function drawBreachSparks(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  intensity: number,
  tick: number,
  still: boolean,
): void {
  if (still) {
    ctx.strokeStyle = tint(INK.dead, 0.85);
    ctx.lineWidth = 2;
    ctx.lineCap = "butt";
    ctx.beginPath();
    for (let k = -1; k <= 1; k++) {
      ctx.moveTo(x + size * 0.1, y + k * size * 0.14);
      ctx.lineTo(x + size * 0.34, y + k * size * 0.3);
    }
    ctx.stroke();
    return;
  }
  const rand = seededRandom((tick * 7919 + Math.round(y) * 31) | 0);
  drawGlow(ctx, "#d13b30", x, y, size * 0.55, size * 0.55, 0.45 * intensity);
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const angle = (rand() - 0.5) * 2.2 - 0.2;
    const inner = size * (0.05 + rand() * 0.08);
    const outer = inner + size * (0.12 + rand() * 0.3) * (1.15 - intensity * 0.4);
    ctx.strokeStyle = rand() < 0.4 ? "#ffb08f" : INK.dead;
    ctx.globalAlpha = Math.min(1, 0.3 + intensity);
    ctx.lineWidth = rand() < 0.3 ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------

export interface SpriteBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RiflemanPose {
  x: number;
  footY: number;
  height: number;
  /** Screen-space aim in radians; 0 points right, positive is down. */
  aim: number;
  rim: string;
  /** Muzzle flash strength 0..1; also drives recoil. */
  flash: number;
  seed: number;
  commander: boolean;
}

const rifle = { shX: 0, shY: 0, pivX: 0, pivY: 0, dx: 1, dy: 0, len: 0 };

function solveRifle(p: RiflemanPose): void {
  const s = p.height;
  const aim = clamp(p.aim, -1.1, 1.1);
  const kick = p.flash * s * 0.04;
  rifle.dx = Math.cos(aim);
  rifle.dy = Math.sin(aim);
  rifle.shX = p.x + s * 0.06 - p.flash * s * 0.012;
  rifle.shY = p.footY - s * 0.76;
  rifle.pivX = rifle.shX + s * 0.02 - rifle.dx * kick;
  rifle.pivY = rifle.shY + s * 0.015 - rifle.dy * kick;
  rifle.len = s * (p.commander ? 0.66 : 0.58);
}

export function riflemanShoulder(p: RiflemanPose): { x: number; y: number } {
  return { x: p.x + p.height * 0.08, y: p.footY - p.height * 0.745 };
}

export function riflemanMuzzle(p: RiflemanPose): { x: number; y: number } {
  solveRifle(p);
  return {
    x: rifle.pivX + rifle.dx * rifle.len,
    y: rifle.pivY + rifle.dy * rifle.len,
  };
}

export function riflemanBounds(p: RiflemanPose): SpriteBounds {
  const s = p.height;
  return { x: p.x - s * 0.24, y: p.footY - s * 1.0, w: s * 0.6, h: s * 1.0 };
}

export function drawRifleman(ctx: Ctx, p: RiflemanPose): void {
  solveRifle(p);
  const s = p.height;
  const { shX, shY, pivX, pivY, dx, dy, len } = rifle;
  const nx = -dy;
  const ny = dx;
  const gear = Math.floor(trait(p.seed, 0) * 3);
  const pack = p.commander || trait(p.seed, 1) > 0.45;
  const scoped = p.commander || trait(p.seed, 2) > 0.5;

  const footY = p.footY - s * 0.03;
  const hipX = p.x - s * 0.005;
  const hipY = p.footY - s * 0.47;
  const backFootX = p.x - s * 0.11;
  const frontFootX = p.x + s * 0.14;
  const headX = shX + s * 0.035 + dx * s * 0.025;
  const headY = shY - s * 0.12 + dy * s * 0.02;
  const gripX = pivX + dx * s * 0.13 + nx * s * 0.04;
  const gripY = pivY + dy * s * 0.13 + ny * s * 0.04;
  const foreX = pivX + dx * s * 0.37 + nx * s * 0.035;
  const foreY = pivY + dy * s * 0.37 + ny * s * 0.035;
  const headR = s * 0.07;

  const paint = () => {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.lineWidth = s * 0.1;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(p.x - s * 0.085, p.footY - s * 0.235);
    ctx.lineTo(backFootX, footY);
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(p.x + s * 0.115, p.footY - s * 0.25);
    ctx.lineTo(frontFootX, footY);
    ctx.stroke();

    ctx.lineWidth = s * 0.075;
    ctx.beginPath();
    ctx.moveTo(backFootX, footY);
    ctx.lineTo(backFootX + s * 0.07, footY);
    ctx.moveTo(frontFootX, footY);
    ctx.lineTo(frontFootX + s * 0.08, footY);
    ctx.stroke();

    ctx.lineWidth = s * 0.2;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY - s * 0.03);
    ctx.lineTo(shX - s * 0.02, shY + s * 0.07);
    ctx.stroke();

    // Wind-cut coat tails widen the lookout's outline above the parapet.
    ctx.beginPath();
    ctx.moveTo(shX - s * 0.06, shY + s * 0.04);
    ctx.lineTo(hipX + s * 0.1, hipY);
    ctx.lineTo(hipX + s * 0.09, hipY + s * 0.16);
    ctx.lineTo(hipX - s * 0.05, hipY + s * 0.1);
    ctx.lineTo(hipX - s * 0.19, hipY + s * 0.22);
    ctx.closePath();
    ctx.fill();

    if (pack) {
      ctx.lineWidth = s * 0.13;
      ctx.beginPath();
      ctx.moveTo(shX - s * 0.14, shY + s * 0.06);
      ctx.lineTo(shX - s * 0.13, shY + s * 0.2);
      ctx.stroke();
    }

    ctx.lineWidth = s * 0.072;
    ctx.beginPath();
    ctx.moveTo(shX - s * 0.01, shY + s * 0.02);
    ctx.lineTo(shX - s * 0.05, shY + s * 0.16);
    ctx.lineTo(gripX, gripY);
    ctx.moveTo(shX + s * 0.01, shY + s * 0.02);
    ctx.lineTo((shX + foreX) / 2, Math.max(shY, foreY) + s * 0.1);
    ctx.lineTo(foreX, foreY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, TAU);
    ctx.fill();
    if (gear === 0 || p.commander) {
      ctx.beginPath();
      ctx.arc(headX - s * 0.004, headY - s * 0.012, headR * 1.2, Math.PI * 0.94, Math.PI * 2.06);
      ctx.closePath();
      ctx.fill();
    } else if (gear === 1) {
      ctx.beginPath();
      ctx.arc(headX, headY - s * 0.014, headR * 1.08, Math.PI, TAU);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = s * 0.03;
      ctx.beginPath();
      ctx.moveTo(headX, headY - s * 0.02);
      ctx.lineTo(headX + s * 0.13, headY - s * 0.012);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(headX - s * 0.022, headY + s * 0.012, headR * 1.3, headR * 1.34, -0.3, 0, TAU);
      ctx.fill();
    }
    if (p.commander) {
      ctx.lineWidth = Math.max(1, s * 0.016);
      ctx.beginPath();
      ctx.moveTo(shX - s * 0.15, shY + s * 0.04);
      ctx.lineTo(shX - s * 0.2, shY - s * 0.3);
      ctx.stroke();
    }

    ctx.lineCap = "butt";
    ctx.lineWidth = s * 0.062;
    ctx.beginPath();
    ctx.moveTo(pivX - dx * s * 0.07 + nx * s * 0.012, pivY - dy * s * 0.07 + ny * s * 0.012);
    ctx.lineTo(pivX + dx * s * 0.03, pivY + dy * s * 0.03);
    ctx.stroke();
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.moveTo(pivX, pivY);
    ctx.lineTo(pivX + dx * s * 0.27, pivY + dy * s * 0.27);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.2, s * 0.024);
    ctx.beginPath();
    ctx.moveTo(pivX + dx * s * 0.25, pivY + dy * s * 0.25);
    ctx.lineTo(pivX + dx * len, pivY + dy * len);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.6, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(pivX + dx * (len - s * 0.1), pivY + dy * (len - s * 0.1));
    ctx.lineTo(pivX + dx * len, pivY + dy * len);
    ctx.moveTo(pivX + dx * s * 0.19, pivY + dy * s * 0.19);
    ctx.lineTo(
      pivX + dx * s * 0.21 + nx * s * 0.09,
      pivY + dy * s * 0.21 + ny * s * 0.09,
    );
    ctx.stroke();
    if (scoped) {
      ctx.lineWidth = Math.max(1.4, s * 0.032);
      ctx.beginPath();
      ctx.moveTo(pivX + dx * s * 0.07 - nx * s * 0.048, pivY + dy * s * 0.07 - ny * s * 0.048);
      ctx.lineTo(pivX + dx * s * 0.24 - nx * s * 0.048, pivY + dy * s * 0.24 - ny * s * 0.048);
      ctx.stroke();
    }
  };

  const edge = Math.max(1, s * 0.026);
  ctx.save();
  ctx.translate(-edge * 0.55, -edge);
  ctx.fillStyle = p.rim;
  ctx.strokeStyle = p.rim;
  paint();
  ctx.restore();

  if (p.flash > 0.02) {
    ctx.save();
    ctx.translate(edge, -edge * 0.2);
    ctx.globalAlpha *= Math.min(1, p.flash);
    ctx.fillStyle = "#ffe2a0";
    ctx.strokeStyle = "#ffe2a0";
    paint();
    ctx.restore();
  }

  ctx.fillStyle = INK.silhouette;
  ctx.strokeStyle = INK.silhouette;
  paint();
}

export interface HostilePose {
  x: number;
  footY: number;
  height: number;
  /** Walk cycle phase in radians. */
  stride: number;
  seed: number;
  /** Hit flash strength 0..1. */
  hit: number;
  /** Fall progress 0..1 once neutralized. */
  collapse: number;
  alpha: number;
  attacking: boolean;
  clock: number;
  still: boolean;
  rim: string;
}

export function walkerBounds(p: HostilePose): SpriteBounds {
  const s = p.height;
  return { x: p.x - s * 0.5, y: p.footY - s * 1.0, w: s * 0.72, h: s * 1.0 };
}

export function crawlerBounds(p: HostilePose): SpriteBounds {
  const s = p.height;
  return { x: p.x - s * 0.44, y: p.footY - s * 0.36, w: s * 1.06, h: s * 0.36 };
}

export function drawWalker(ctx: Ctx, p: HostilePose): void {
  const s = p.height;
  const r1 = trait(p.seed, 3);
  const r2 = trait(p.seed, 4);
  const r3 = trait(p.seed, 5);
  const r4 = trait(p.seed, 6);

  const phase = p.stride + r1 * TAU;
  const swing = Math.sin(phase);
  const lift = Math.cos(phase);
  const drag = 0.5 + r2 * 0.35;
  const lean = 0.32 + r3 * 0.18;
  const thigh = s * 0.25;
  const shin = s * 0.25;

  const legA = 0.46 * swing;
  const bendA = 0.16 + 0.5 * Math.max(0, lift);
  const legB = -0.46 * swing * drag;
  const bendB = 0.12 + 0.34 * Math.max(0, -lift) * drag;
  const dropA = Math.cos(legA) * thigh + Math.cos(legA - bendA) * shin;
  const dropB = Math.cos(legB) * thigh + Math.cos(legB - bendB) * shin;

  const hipX = s * 0.03;
  const hipY = -Math.max(dropA, dropB);
  const kneeAX = hipX - Math.sin(legA) * thigh;
  const kneeAY = hipY + Math.cos(legA) * thigh;
  const footAX = kneeAX - Math.sin(legA - bendA) * shin;
  const footAY = kneeAY + Math.cos(legA - bendA) * shin;
  const kneeBX = hipX - Math.sin(legB) * thigh;
  const kneeBY = hipY + Math.cos(legB) * thigh;
  const footBX = kneeBX - Math.sin(legB - bendB) * shin;
  const footBY = kneeBY + Math.cos(legB - bendB) * shin;

  const shX = hipX - Math.sin(lean) * s * 0.3;
  const shY = hipY - Math.cos(lean) * s * 0.3;
  const headX = shX - s * (0.07 + r4 * 0.025);
  const headY = shY - s * (0.125 - r2 * 0.02);
  const armX = shX - s * 0.02;
  const armY = shY + s * 0.045;

  let reachA: number;
  let reachB: number;
  if (p.attacking) {
    const t = p.still ? 0.6 : p.clock * 0.014 + r1 * TAU;
    reachA = -0.3 + 0.5 * Math.sin(t);
    reachB = 0.1 + 0.5 * Math.sin(t + 2.3);
  } else {
    reachA = -0.06 + r4 * 0.1 + 0.09 * Math.sin(phase + 0.9);
    reachB = (p.rim === INK.dead ? 1.18 : 0.3) + r2 * 0.12 + 0.11 * Math.sin(phase + 2.6);
  }
  const upper = s * 0.19;
  const fore = s * 0.2;
  const elbowAX = armX - Math.cos(reachA) * upper;
  const elbowAY = armY + Math.sin(reachA) * upper;
  const handAX = elbowAX - Math.cos(reachA + 0.16) * fore;
  const handAY = elbowAY + Math.sin(reachA + 0.16) * fore;
  const elbowBX = armX - Math.cos(reachB) * upper;
  const elbowBY = armY + Math.sin(reachB) * upper;
  const handBX = elbowBX - Math.cos(reachB - 0.22) * fore;
  const handBY = elbowBY + Math.sin(reachB - 0.22) * fore;
  const finger = s * 0.055;

  const paint = () => {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.lineWidth = s * 0.09;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeAX, kneeAY);
    ctx.lineTo(footAX, footAY);
    ctx.lineTo(footAX - s * 0.075, footAY);
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeBX, kneeBY);
    ctx.lineTo(footBX, footBY);
    ctx.lineTo(footBX - s * 0.06, footBY);
    ctx.stroke();

    ctx.lineWidth = s * 0.19;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY - s * 0.02);
    ctx.lineTo(shX, shY);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(shX + s * 0.02, shY + s * 0.01, s * 0.108, 0, TAU);
    ctx.fill();

    ctx.lineWidth = s * 0.062;
    ctx.beginPath();
    ctx.moveTo(armX, armY);
    ctx.lineTo(elbowAX, elbowAY);
    ctx.lineTo(handAX, handAY);
    ctx.moveTo(armX, armY + s * 0.03);
    ctx.lineTo(elbowBX, elbowBY);
    ctx.lineTo(handBX, handBY);
    ctx.stroke();
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(shX - s * 0.01, shY - s * 0.03);
    ctx.lineTo(headX, headY);
    ctx.stroke();

    ctx.lineWidth = Math.max(1, s * 0.024);
    ctx.beginPath();
    for (const spread of [-0.5, 0, 0.5]) {
      ctx.moveTo(handAX, handAY);
      ctx.lineTo(
        handAX - Math.cos(reachA + 0.16 + spread) * finger,
        handAY + Math.sin(reachA + 0.16 + spread) * finger,
      );
      ctx.moveTo(handBX, handBY);
      ctx.lineTo(
        handBX - Math.cos(reachB - 0.22 + spread) * finger,
        handBY + Math.sin(reachB - 0.22 + spread) * finger,
      );
    }
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(headX, headY, s * 0.08, s * 0.09, -lean * 0.6, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX - s * 0.02, headY + s * 0.04);
    ctx.lineTo(headX - s * 0.1, headY + s * 0.075);
    ctx.lineTo(headX - s * 0.03, headY + s * 0.115);
    ctx.lineTo(headX + s * 0.03, headY + s * 0.07);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(hipX + s * 0.08, hipY - s * 0.02);
    ctx.lineTo(hipX - s * 0.11, hipY + s * 0.01);
    ctx.lineTo(hipX - s * 0.06, hipY + s * 0.1);
    ctx.lineTo(hipX - s * 0.02, hipY + s * 0.04);
    ctx.lineTo(hipX + s * 0.03, hipY + s * 0.12);
    ctx.lineTo(hipX + s * 0.05, hipY + s * 0.03);
    ctx.closePath();
    ctx.fill();
  };

  const edge = Math.max(0.9, s * 0.024);
  ctx.save();
  ctx.translate(p.x, p.footY);
  if (p.collapse > 0) {
    const fall = easeOut(p.collapse);
    ctx.rotate(fall * 1.42);
    ctx.scale(1, 1 - 0.18 * fall);
  }
  ctx.globalAlpha = p.alpha * 0.7;
  ctx.save();
  ctx.translate(edge * 0.7, -edge);
  ctx.fillStyle = p.rim;
  ctx.strokeStyle = p.rim;
  paint();
  ctx.restore();

  ctx.globalAlpha = p.alpha;
  const body = p.hit > 0.02 ? mix(INK.silhouette, "#f0503f", p.hit * 0.85) : INK.silhouette;
  ctx.fillStyle = body;
  ctx.strokeStyle = body;
  paint();

  if (p.collapse < 0.5) {
    const eyeX = headX - s * 0.04;
    const eyeY = headY - s * 0.012;
    drawGlow(ctx, p.rim, eyeX, eyeY, s * 0.11, s * 0.11, 0.65);
    const eye = Math.max(1.2, s * 0.032);
    ctx.fillStyle = p.rim;
    ctx.fillRect(eyeX - eye / 2, eyeY - eye / 2, eye, eye);
  }
  ctx.restore();
}

export function drawCrawler(ctx: Ctx, p: HostilePose): void {
  const s = p.height;
  const r1 = trait(p.seed, 7);
  const r2 = trait(p.seed, 8);
  const r3 = trait(p.seed, 9);

  const phase = p.stride + r1 * TAU;
  const reach = Math.sin(phase);
  const twitch = p.still
    ? 0
    : 0.5 * Math.sin(phase * 3.1 + r2 * 9) + 0.5 * Math.sin(p.clock * 0.021 + r3 * 7);

  const pelvisX = s * 0.2;
  const pelvisY = -s * 0.09;
  const chestX = -s * 0.1;
  const chestY = -s * (0.18 + 0.035 * Math.max(0, reach)) + twitch * s * 0.014;
  const headX = chestX - s * 0.13;
  const headY = chestY - s * 0.04 + twitch * s * 0.022;

  const stretchA = 0.5 + 0.5 * reach;
  const stretchB = 0.5 - 0.5 * reach;
  const handAX = chestX - s * (0.14 + 0.17 * stretchA);
  const handAY = p.attacking ? -s * (0.12 + 0.1 * stretchA) : -s * 0.05 * Math.max(0, Math.cos(phase));
  const handBX = chestX - s * (0.12 + 0.15 * stretchB);
  const handBY = p.attacking ? -s * (0.1 + 0.1 * stretchB) : -s * 0.05 * Math.max(0, -Math.cos(phase));
  const elbowAX = (chestX + handAX) / 2 + s * 0.025;
  const elbowAY = chestY - s * 0.07;
  const elbowBX = (chestX + handBX) / 2 + s * 0.03;
  const elbowBY = chestY - s * 0.045;

  const kneeX = pelvisX + s * 0.2;
  const kneeY = -s * (0.035 + 0.03 * Math.max(0, -reach));
  const footX = pelvisX + s * 0.4;

  const paint = () => {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(pelvisX, pelvisY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, -s * 0.015);
    ctx.moveTo(pelvisX, pelvisY + s * 0.02);
    ctx.lineTo(pelvisX + s * 0.17, -s * 0.025);
    ctx.stroke();

    ctx.lineWidth = s * 0.145;
    ctx.beginPath();
    ctx.moveTo(pelvisX, pelvisY);
    ctx.quadraticCurveTo((pelvisX + chestX) / 2, chestY - s * 0.05, chestX, chestY);
    ctx.stroke();

    ctx.lineWidth = s * 0.055;
    ctx.beginPath();
    ctx.moveTo(chestX, chestY);
    ctx.lineTo(elbowAX, elbowAY);
    ctx.lineTo(handAX, handAY);
    ctx.moveTo(chestX, chestY);
    ctx.lineTo(elbowBX, elbowBY);
    ctx.lineTo(handBX, handBY);
    ctx.moveTo(chestX, chestY);
    ctx.lineTo(headX, headY);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(headX, headY, s * 0.07, s * 0.06, 0.25, 0, TAU);
    ctx.fill();
  };

  const edge = Math.max(1, s * 0.028);
  ctx.save();
  ctx.translate(p.x, p.footY);
  if (p.collapse > 0) ctx.scale(1, 1 - 0.55 * easeOut(p.collapse));
  drawGlow(ctx, INK.zombie, s * 0.04, -s * 0.06, s * 0.62, s * 0.26, 0.26 * p.alpha);

  ctx.globalAlpha = p.alpha;
  ctx.save();
  ctx.translate(edge * 0.4, -edge);
  ctx.fillStyle = INK.zombie;
  ctx.strokeStyle = INK.zombie;
  paint();
  ctx.restore();

  const body = p.hit > 0.02 ? mix(INK.silhouette, "#f0503f", p.hit * 0.85) : INK.silhouette;
  ctx.fillStyle = body;
  ctx.strokeStyle = body;
  paint();

  if (p.collapse < 0.5) {
    const eye = Math.max(1.2, s * 0.032);
    ctx.fillStyle = INK.zombie;
    ctx.fillRect(headX - s * 0.04 - eye / 2, headY - s * 0.005 - eye / 2, eye, eye);
  }
  ctx.restore();
}

export function drawContactShadow(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  alpha: number,
): void {
  ctx.fillStyle = `rgba(4,5,3,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, Math.max(1.5, rx * 0.26), 0, 0, TAU);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Combat effects
// ---------------------------------------------------------------------------

export function drawMuzzleFlash(
  ctx: Ctx,
  x: number,
  y: number,
  angle: number,
  size: number,
  intensity: number,
  still: boolean,
): void {
  if (intensity <= 0.02) return;
  if (still) {
    ctx.fillStyle = tint(INK.amber, 0.7);
    ctx.beginPath();
    ctx.moveTo(x - 2.5, y);
    ctx.lineTo(x, y - 2.5);
    ctx.lineTo(x + 2.5, y);
    ctx.lineTo(x, y + 2.5);
    ctx.closePath();
    ctx.fill();
    return;
  }
  const length = size * (0.34 + 0.4 * intensity);
  drawGlow(ctx, INK.amber, x, y, length * 1.5, length * 1.5, 0.6 * intensity);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= Math.min(1, 0.4 + intensity);
  ctx.fillStyle = INK.amber;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.3, -length * 0.3);
  ctx.lineTo(length * 0.42, -length * 0.1);
  ctx.lineTo(length, 0);
  ctx.lineTo(length * 0.42, length * 0.1);
  ctx.lineTo(length * 0.3, length * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff4d6";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.22, -length * 0.1);
  ctx.lineTo(length * 0.7, 0);
  ctx.lineTo(length * 0.22, length * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** `life` runs 1 → 0 across the tracer's lifetime. */
export function drawTracer(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  life: number,
  player: boolean,
  still: boolean,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const distance = Math.hypot(dx, dy);
  if (distance < 1 || life <= 0) return;
  const progress = 1 - clamp(life, 0, 1);

  ctx.strokeStyle = player ? tint(INK.amber, 0.16 * life) : tint(INK.bone, 0.1 * life);
  ctx.lineWidth = 1;
  ctx.lineCap = "butt";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  let head = 1;
  let tail = 0;
  if (!still) {
    head = Math.min(1, progress / 0.4);
    tail = head < 1 ? Math.max(0, head - 0.42) : 0.58 + 0.42 * ((progress - 0.4) / 0.6);
  }
  if (tail >= head) return;
  const hx = x0 + dx * head;
  const hy = y0 + dy * head;
  const tx = x0 + dx * tail;
  const ty = y0 + dy * tail;
  const px = -dy / distance;
  const py = dx / distance;
  const width = player ? 1.5 : 0.8;

  const taper = (half: number, color: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(hx + px * half, hy + py * half);
    ctx.lineTo(hx - px * half, hy - py * half);
    ctx.closePath();
    ctx.fill();
  };
  const strength = still ? life : 1;
  taper(width * 2, player ? INK.amber : INK.olive, (player ? 0.5 : 0.3) * strength);
  taper(width, player ? "#fff0c4" : INK.bone, (player ? 0.95 : 0.8) * strength);
  ctx.globalAlpha = 1;

  if (!still && head >= 1 && progress < 0.7) {
    drawGlow(ctx, player ? INK.amber : INK.bone, x1, y1, 7, 7, 0.7 * (0.7 - progress));
  }
}

export function drawParticle(
  ctx: Ctx,
  kind: "spark" | "blood" | "casing" | "dust",
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  seed: number,
  unit: number,
): void {
  const k = unit / 50;
  const fade = clamp(life, 0, 1);
  if (kind === "dust") {
    const radius = unit * (0.07 + 0.2 * (1 - fade));
    ctx.fillStyle = `rgba(126,114,84,${0.2 * fade})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
    return;
  }
  if (kind === "casing") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(trait(seed, 0) * TAU + (1 - fade) * 15);
    ctx.globalAlpha = Math.min(1, fade * 3);
    ctx.fillStyle = "#c79d45";
    ctx.fillRect(-2 * k, -0.9 * k, 4 * k, 1.8 * k);
    ctx.fillStyle = "#f3d58a";
    ctx.fillRect(-2 * k, -0.9 * k, 4 * k, 0.7 * k);
    ctx.restore();
    return;
  }
  const speed = Math.hypot(vx, vy);
  const angle = speed > 0 ? Math.atan2(vy, vx) : trait(seed, 1) * TAU;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  if (kind === "spark") {
    const length = (2 + 6 * fade) * k;
    ctx.strokeStyle = fade > 0.55 ? "#ffe9b4" : INK.amber;
    ctx.globalAlpha = Math.min(1, fade * 1.6);
    ctx.lineWidth = Math.max(1, 1.4 * k);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - ux * length, y - uy * length);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  const radius = (0.9 + 1.5 * fade) * k;
  ctx.globalAlpha = Math.min(1, fade * 1.8);
  ctx.strokeStyle = "#8f261f";
  ctx.lineWidth = Math.max(1, radius);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - ux * radius * 2.4, y - uy * radius * 2.4);
  ctx.stroke();
  ctx.fillStyle = INK.dead;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Overlay glyphs
// ---------------------------------------------------------------------------

export function drawTargetBracket(
  ctx: Ctx,
  bounds: SpriteBounds,
  color: string,
  weight: number,
  spread: number,
): void {
  const pad = 4 + spread;
  const x0 = Math.round(bounds.x - pad) + 0.5;
  const y0 = Math.round(bounds.y - pad) + 0.5;
  const x1 = Math.round(bounds.x + bounds.w + pad) - 0.5;
  const y1 = Math.round(bounds.y + bounds.h + pad) - 0.5;
  const arm = clamp(Math.min(x1 - x0, y1 - y0) * 0.26, 4, 11);
  const midY = Math.round((y0 + y1) / 2) + 0.5;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(x0 + arm, y0);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x0 + arm, y1);
    ctx.moveTo(x1 - arm, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 - arm, y1);
    ctx.moveTo(x0 - 4, midY);
    ctx.lineTo(x0, midY);
    ctx.moveTo(x1, midY);
    ctx.lineTo(x1 + 4, midY);
    ctx.stroke();
  };
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  ctx.strokeStyle = "rgba(9,11,8,0.82)";
  ctx.lineWidth = weight + 2;
  trace();
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  trace();
}

const textWidths = new Map<string, number>();

export function resetTextMetrics(): void {
  textWidths.clear();
}

function textWidth(ctx: Ctx, text: string, font: string): number {
  const key = `${font}|${text}`;
  let width = textWidths.get(key);
  if (width === undefined) {
    ctx.font = font;
    width = ctx.measureText(text).width;
    if (textWidths.size > 600) textWidths.clear();
    textWidths.set(key, width);
  }
  return width;
}

const bruteTorso = filledPolygon([
  -4,-78, 4,-86, 8,-80, 18,-83, 17,-75, 29,-71, 23,-68, 31,-61,
  22,-54, 16,-34, 1,-33, -9,-45, -18,-50, -22,-58, -32,-59,
  -35,-68, -30,-77, -18,-81, -11,-77,
]);

function filledPolygon(points: number[]) {
  return (ctx: Ctx) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
}

function limb(ctx: Ctx, width: number, ...points: number[]) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.stroke();
}

function drawRunnerOrBrute(ctx: Ctx, p: HostilePose, runner: boolean) {
  const cycle = Math.sin(p.stride);
  const sweep = cycle * (runner ? 23 : 16);
  ctx.save();
  ctx.globalAlpha = p.alpha;
  ctx.translate(p.x, p.footY);
  ctx.scale(p.height / 100, p.height / 100);
  const lift = Math.abs(cycle) * 3;
  ctx.translate(0, -lift);
  const flareX = -27;
  const flareY = -100;
  if (runner) {
    drawGlow(ctx, INK.survivor, flareX, flareY, 31, 38, 0.67);
    if (!p.still) {
      ctx.fillStyle = INK.survivor;
      for (let i = 0; i < 5; i++) {
        const rise = (p.clock / 700 + i / 5) % 1;
        ctx.globalAlpha = p.alpha * (1 - rise);
        ctx.fillRect(flareX + rise * 13 + 2 * Math.sin(rise * 7 + i), flareY - rise * 25, 2, 3);
      }
      ctx.globalAlpha = p.alpha;
    }
  } else {
    drawGlow(ctx, INK.rug, -9, -57, 56, 49, 0.28);
  }
  function silhouette() {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const thigh = runner ? 8 : 14;
    const hip = runner ? -45 : -36;
    limb(ctx, thigh, 3, hip, -8 - sweep * 0.55, -22, -sweep, -4 - Math.max(0, cycle) * 14);
    limb(ctx, thigh, 5, hip, -7 + sweep * 0.55, -19, sweep + 8, -3 - Math.max(0, -cycle) * 14);
    if (runner) {
      limb(ctx, 15, 3, -47, -6, -70);
      limb(ctx, 6, -7, -68, -20, -76, flareX, -91);
      limb(ctx, 6, -4, -68, 11 + cycle * 3, -57, 18 + cycle * 5, -65);
      limb(ctx, 4, flareX, -88, flareX, flareY);
      ctx.beginPath();
      ctx.ellipse(-10, -83, 7, 9, -0.23, 0, TAU);
      ctx.fill();
    } else {
      bruteTorso(ctx);
      limb(ctx, 13, -10, -66, -20 - cycle * 4, -47, -32 - cycle * 8, -38);
      limb(ctx, 12, 19, -63, 28 + cycle * 4, -44, 19 + cycle * 6, -33);
    }
  }
  ctx.save();
  ctx.translate(-2, -1.8);
  ctx.strokeStyle = ctx.fillStyle = p.rim;
  silhouette();
  ctx.restore();
  ctx.strokeStyle = ctx.fillStyle = mix(INK.silhouette, p.rim, p.hit * 0.5);
  silhouette();
  ctx.fillStyle = runner ? "#d3ffdc" : INK.rug;
  ctx.fillRect(runner ? flareX - 2 : -32, runner ? flareY - 4 : -71, runner ? 4 : 5, runner ? 7 : 2);
  ctx.restore();
}

export interface FieldSprite {
  unit: SimFieldToken;
  bounds: SpriteBounds;
  pose: HostilePose;
}

export function fieldSprites(view: ArenaView, state: SimReplayState, still: boolean): FieldSprite[] {
  const sprites: FieldSprite[] = [];
  for (const unit of state.units) {
    const fading = unit.state === "repelled" || unit.state === "extracted";
    if (!unit.spawned || (fading && unit.fadeMs <= 0)) continue;
    const footY = unit.y * view.h;
    const scale = view.unit * depthScale(view, footY) * unit.scale;
    const pose: HostilePose = {
      x: arenaX(view, unit.x, unit.y), footY, height: scale,
      stride: still ? 0.65 : unit.stridePhase,
      seed: hashSeed(unit.id), hit: still || state.phase === "summary" ? 0 : clamp(unit.hitFlashMs / 130, 0, 1),
      collapse: 0, alpha: fading ? clamp(unit.fadeMs / 320, 0, 1) : 1,
      attacking: unit.state === "at_barricade", clock: state.elapsedMs, still, rim: INK[unit.verdict],
    };
    let bounds = walkerBounds(pose);
    if (unit.verdict === "zombie") bounds = crawlerBounds(pose);
    if (unit.verdict === "rug" || unit.verdict === "survivor") {
      bounds = {x: pose.x - scale * 0.45, y: footY - scale * 1.06, w: scale * 0.84, h: scale * 1.06};
    }
    if (unit.verdict === "copycat") bounds.w += 12;
    if (bounds.x + bounds.w > 0 && bounds.x < view.w) sprites.push({ unit, bounds, pose });
  }
  return sprites.sort((a, b) => a.pose.footY - b.pose.footY);
}

export function drawFieldSprite(ctx: Ctx, {unit, pose}: FieldSprite) {
  drawContactShadow(ctx, pose.x, pose.footY, pose.height * 0.28, pose.alpha * 0.45);
  switch (unit.verdict) {
    case "rug":
    case "survivor":
      drawRunnerOrBrute(ctx, pose, unit.verdict === "survivor");
      break;
    case "zombie":
      drawCrawler(ctx, pose);
      break;
    case "copycat":
      drawWalker(ctx, { ...pose, x: pose.x + 9 + (pose.still ? 0 : 4 * Math.sin(pose.clock / 96 + pose.seed)), alpha: 0.35 * pose.alpha });
      drawWalker(ctx, pose);
      break;
    case "dead":
      drawWalker(ctx, pose);
  }
}

export function drawGate(ctx: Ctx, view: ArenaView, pulse: number) {
  const y = EXTRACTION_GATE_Y * view.h;
  const x = wallLeftAt(view, y) + view.wallWidth * 0.5;
  const width = Math.max(52, view.unit * 1.05);
  const top = y - view.unit * 1.12;
  const left = x - width / 2;
  drawGlow(ctx, INK.survivor, x, y, width * (0.9 + pulse), width * 0.18, 0.27 + pulse * 0.4);
  for (const post of [left, left + width - 5]) {
    ctx.fillStyle = "#171c15";
    ctx.fillRect(post, top, 6, y - top);
    ctx.fillStyle = "#67725c";
    ctx.fillRect(post, top, 1.5, y - top);
    ctx.fillStyle = INK.amber;
    ctx.fillRect(post + 1, y - 12, 4, 3);
  }
  ctx.fillStyle = "#171c15";
  ctx.fillRect(left - 2, top, width + 4, 16);
  ctx.strokeStyle = "#59694f";
  ctx.lineWidth = 1;
  ctx.strokeRect(left - 1.5, top + 0.5, width + 3, 15);
  ctx.font = SMALL_MONO;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = INK.bone;
  ctx.fillText("SAFE GATE", x, top + 8.5, width - 4);
  drawGlow(ctx, INK.survivor, x, top - 4, 18 + pulse * 22, 14 + pulse * 14, 0.6 + pulse * 0.4);
  ctx.fillStyle = INK.survivor;
  ctx.fillRect(x - 4, top - 7, 8, 6);
  ctx.fillStyle = "#c7f8ce";
  ctx.fillRect(x - 2, top - 6, 3, 3);
}

export function searchlight(ctx: Ctx, x: number, y: number, angle: number, length: number, night: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const beam = ctx.createLinearGradient(0, 0, length, 0);
  beam.addColorStop(0, tint("#ebd697", 0.09 + night * 0.12));
  beam.addColorStop(1, "rgba(235,214,151,0)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, -length * 0.09);
  ctx.lineTo(length, length * 0.09);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}


export function tokenTag(ctx: Ctx, unit: SimFieldToken) {
  const raw = unit.token.symbol.replace(/^\$+/, "");
  const ticker = "$" + (raw.length > 13 ? raw.slice(0, 12) + "…" : raw);
  const cluster = unit.token.copyCluster;
  const chip = unit.verdict === "copycat" ? (cluster ? "COPY ×" + cluster.clusterSize : "COPY") : unit.verdict.toUpperCase();
  const chipWidth = Math.ceil(textWidth(ctx, chip, SMALL_MONO)) + 8;
  return {ticker, chip, chipWidth, w: Math.ceil(textWidth(ctx, ticker, MONO)) + chipWidth + 12, h: 18};
}

export function drawTokenTag(ctx: Ctx, box: SpriteBounds, label: ReturnType<typeof tokenTag>, accent: string) {
  const { x, y, w, h } = box;
  ctx.fillStyle = "rgba(13,16,13,.94)";
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = accent;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const divider = x + w - label.chipWidth - 2;
  ctx.fillStyle = tint(accent, 0.17);
  ctx.fillRect(divider, y + 2, label.chipWidth, h - 4);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = MONO;
  ctx.fillStyle = INK.bone;
  ctx.fillText(label.ticker, x + 5, y + h / 2 + 1);
  ctx.font = SMALL_MONO;
  ctx.fillStyle = accent === INK.dead ? "#dc8f86" : accent;
  ctx.fillText(label.chip, divider + 4, y + h / 2 + 1);
}
