"use client";

import Link from "next/link";
import { ArrowRight, Crosshair, Radio, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  LaunchpadSlug,
  MarketWrappedData,
  TraderBoardRow,
  WrappedPeriod,
} from "@/lib/contracts";
import type { TrenchToken, TrenchVerdict } from "@/lib/scoring/trench";
import {
  formatCount,
  formatPct,
  formatSignedUsd,
  formatSymbol,
  formatUsd,
  sanitizeDisplayText,
  shortAddress,
} from "../Formatters";
import { GlobalTokenSearch } from "../GlobalTokenSearch";
import { TrenchAvatar, WalletConnectButton } from "../SiteHeader";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";

/* ── Map model ─────────────────────────────────────────────────────── */

interface MapNode {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  launchpadSlug: string;
  launchpadName: string;
  verdict: TrenchVerdict;
  verdictLabel: string;
  verdictReason: string;
  mcapUsd: number | null;
  volume24hUsd: number;
  reserveUsd: number | null;
  priceChange24hPct: number | null;
  bondingPct: number | null;
  cloneKey: string | null;
  cloneLabel: string | null;
  cloneCount: number;
  launchMs: number | null;
}

interface PlacedNode extends MapNode {
  x: number; // % of field width
  y: number; // % of field height
  size: number; // px diameter at desktop scale
  zone: ZoneId;
}

type ZoneId = "high" | "nml" | "trench" | "mud";

const ZONES: ReadonlyArray<{
  id: ZoneId;
  label: string;
  range: string;
  top: number;
  bottom: number;
  minLog: number;
  maxLog: number;
  tone: string;
}> = [
  { id: "high", label: "HIGH GROUND", range: "$1M+", top: 6, bottom: 31, minLog: 6, maxLog: 8.5, tone: "text-accent-emerald" },
  { id: "nml", label: "NO MAN'S LAND", range: "$100K–$1M", top: 38, bottom: 57, minLog: 5, maxLog: 6, tone: "text-status-surviving" },
  { id: "trench", label: "BONDING TRENCH", range: "$10K–$100K", top: 63, bottom: 73, minLog: 4, maxLog: 5, tone: "text-accent-amber" },
  { id: "mud", label: "THE MUD PIT", range: "<$10K · RUGS", top: 79, bottom: 93, minLog: 2, maxLog: 4, tone: "text-accent-crimson" },
];

/** Dashed elevation lines between zones (% from top). */
const CONTOUR_LINES = [35, 60, 76];

const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z])) as Record<
  ZoneId,
  (typeof ZONES)[number]
>;

const SECTORS: ReadonlyArray<{ id: "all" | LaunchpadSlug; label: string }> = [
  { id: "all", label: "All Sectors" },
  { id: "pump-fun", label: "Pump.fun" },
  { id: "pumpswap", label: "PumpSwap" },
  { id: "meteora-dbc", label: "Meteora" },
  { id: "letsbonk-fun", label: "LetsBonk" },
  { id: "bags-fm", label: "Bags.fm" },
  { id: "raydium-launchlab", label: "Raydium" },
];

const SECTOR_ORDER: string[] = [
  "pump-fun",
  "pumpswap",
  "letsbonk-fun",
  "meteora-dbc",
  "bags-fm",
  "raydium-launchlab",
];

type VerdictFilter = "all" | "survivor" | "rug" | "copycat";

const VERDICT_FILTERS: ReadonlyArray<{ id: VerdictFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "survivor", label: "Survivors" },
  { id: "rug", label: "Rugs" },
  { id: "copycat", label: "Copycats" },
];

const PERIOD_TABS: ReadonlyArray<{ id: WrappedPeriod; label: string; href: string }> = [
  { id: "daily", label: "1D", href: "/wrapped/daily" },
  { id: "weekly", label: "1W", href: "/wrapped/weekly" },
  { id: "monthly", label: "1M", href: "/wrapped/monthly" },
];

const VERDICT_STYLE: Record<
  TrenchVerdict,
  { aura: string; text: string; chip: string; label: string }
> = {
  survivor: {
    aura: "aura-survivor",
    text: "text-accent-emerald",
    chip: "border-accent-emerald/50 bg-accent-emerald/10 text-accent-emerald",
    label: "SURVIVOR",
  },
  rug: {
    aura: "aura-rug",
    text: "text-accent-crimson",
    chip: "border-accent-crimson/50 bg-accent-crimson/10 text-accent-crimson",
    label: "RUG",
  },
  copycat: {
    aura: "aura-copycat",
    text: "text-accent-amber",
    chip: "border-accent-amber/50 bg-accent-amber/10 text-accent-amber",
    label: "COPYCAT",
  },
  zombie: {
    aura: "aura-dead",
    text: "text-accent-slate",
    chip: "border-accent-slate/40 bg-accent-slate/10 text-accent-slate",
    label: "ZOMBIE",
  },
  dead: {
    aura: "aura-dead",
    text: "text-accent-slate",
    chip: "border-accent-slate/40 bg-accent-slate/10 text-accent-slate",
    label: "DEAD",
  },
};

const MAX_NODES = 48;

/* ── Pure helpers (deterministic → SSR-safe) ────────────────────────── */

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isVerdict(value: unknown): value is TrenchVerdict {
  return (
    value === "survivor" ||
    value === "rug" ||
    value === "copycat" ||
    value === "dead" ||
    value === "zombie"
  );
}

function hash01(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}

function fromTrenchToken(t: TrenchToken): MapNode {
  const cluster = t.copyCluster;
  return {
    address: t.tokenAddress,
    symbol: sanitizeDisplayText(t.symbol),
    name: sanitizeDisplayText(t.name),
    imageUrl: t.imageUrl ?? null,
    launchpadSlug: t.launchpadSlug,
    launchpadName: sanitizeDisplayText(t.launchpadName),
    verdict: t.verdict,
    verdictLabel: t.verdictLabel,
    verdictReason: sanitizeDisplayText(t.verdictReason),
    mcapUsd: num(t.effectiveValuationUsd),
    volume24hUsd: num(t.volume24hUsd) ?? 0,
    reserveUsd: num(t.reserveUsd),
    priceChange24hPct: num(t.priceChange24hPct),
    bondingPct: null,
    cloneKey:
      cluster && cluster.clusterSize > 1 ? cluster.normalizedSymbol.toLowerCase() : null,
    cloneLabel:
      cluster && cluster.clusterSize > 1 ? sanitizeDisplayText(cluster.displaySymbol) : null,
    cloneCount: cluster?.clusterSize ?? 0,
    launchMs: t.poolCreatedAt ? Date.parse(t.poolCreatedAt) || null : null,
  };
}

/**
 * Optional richer map feed (`trenchMapTokens`) produced upstream. Read
 * defensively so the map works whether or not that field is present.
 */
function fromMapRecord(raw: unknown): MapNode | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const address = str(r.tokenAddress) ?? str(r.address);
  const symbol = str(r.symbol);
  if (!address || !symbol) return null;
  const verdict = isVerdict(r.verdict) ? r.verdict : "zombie";
  const cloneSymbol = str(r.copyClusterSymbol);
  const cloneCount = num(r.copyClusterSize) ?? num(r.cloneCount) ?? 0;
  const launchIso = str(r.poolCreatedAt) ?? str(r.launchedAt);
  return {
    address,
    symbol: sanitizeDisplayText(symbol),
    name: sanitizeDisplayText(str(r.name) ?? symbol),
    imageUrl: str(r.imageUrl),
    launchpadSlug: str(r.launchpadSlug) ?? "other",
    launchpadName: sanitizeDisplayText(str(r.launchpadName) ?? "Solana"),
    verdict,
    verdictLabel: str(r.verdictLabel) ?? VERDICT_STYLE[verdict].label,
    verdictReason: sanitizeDisplayText(str(r.verdictReason) ?? ""),
    mcapUsd:
      num(r.effectiveMcapUsd) ??
      num(r.effectiveValuationUsd) ??
      num(r.marketCapUsd) ??
      num(r.fdvUsd),
    volume24hUsd: num(r.volume24hUsd) ?? 0,
    reserveUsd: num(r.reserveUsd) ?? num(r.liquidityUsd),
    priceChange24hPct: num(r.priceChange24hPct),
    bondingPct: num(r.bondingPct) ?? num(r.bondingCurvePct) ?? num(r.bondingProgressPct),
    cloneKey: cloneSymbol ? cloneSymbol.toLowerCase() : null,
    cloneLabel: cloneSymbol ? sanitizeDisplayText(cloneSymbol) : null,
    cloneCount,
    launchMs: launchIso ? Date.parse(launchIso) || null : num(r.launchMs),
  };
}

function collectNodes(data: MarketWrappedData): MapNode[] {
  const byAddress = new Map<string, MapNode>();
  const mapFeed = (data as MarketWrappedData & { trenchMapTokens?: unknown })
    .trenchMapTokens;
  if (Array.isArray(mapFeed) && mapFeed.length > 0) {
    for (const raw of mapFeed) {
      const node = fromMapRecord(raw);
      if (node && !byAddress.has(node.address)) byAddress.set(node.address, node);
    }
  } else {
    for (const token of data.topTokensPreview) {
      if (!byAddress.has(token.tokenAddress)) {
        byAddress.set(token.tokenAddress, fromTrenchToken(token));
      }
    }
    for (const swarm of data.copycatSwarms) {
      for (const token of swarm.tokens ?? []) {
        if (token?.tokenAddress && !byAddress.has(token.tokenAddress)) {
          byAddress.set(token.tokenAddress, fromTrenchToken(token));
        }
      }
    }
  }

  // Clone swarm sizes from the visible set when upstream did not provide them.
  const cloneTally = new Map<string, number>();
  for (const node of byAddress.values()) {
    if (node.cloneKey) cloneTally.set(node.cloneKey, (cloneTally.get(node.cloneKey) ?? 0) + 1);
  }
  const nodes = [...byAddress.values()].map((node) =>
    node.cloneKey && node.cloneCount < 2
      ? { ...node, cloneCount: cloneTally.get(node.cloneKey) ?? 0 }
      : node,
  );

  return nodes
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd || a.address.localeCompare(b.address))
    .slice(0, MAX_NODES);
}

function zoneFor(node: MapNode): ZoneId {
  // Drained or severely rugged pools belong in the Mud Pit regardless of stale FDV.
  if (node.verdict === "rug" || (node.reserveUsd !== null && node.reserveUsd < 500)) {
    return "mud";
  }
  const mcap = node.mcapUsd;
  if (mcap === null || mcap < 10_000) return "mud";
  if (mcap < 100_000) return "trench";
  if (mcap < 1_000_000) return "nml";
  return "high";
}

function layoutNodes(nodes: MapNode[]): PlacedNode[] {
  if (nodes.length === 0) return [];
  const maxVol = Math.max(1, ...nodes.map((n) => n.volume24hUsd));
  const maxLogVol = Math.log10(maxVol + 1);

  // X axis: within each elevation zone, order by launchpad sector then launch
  // time, and spread evenly across the full width so nodes never pile up.
  const sectorRank = (slug: string) => {
    const idx = SECTOR_ORDER.indexOf(slug);
    return idx === -1 ? 99 : idx;
  };
  const left = 5;
  const right = 84;

  const placed: PlacedNode[] = [];
  for (const z of ZONES) {
    const members = nodes
      .filter((n) => zoneFor(n) === z.id)
      .sort(
        (a, b) =>
          sectorRank(a.launchpadSlug) - sectorRank(b.launchpadSlug) ||
          a.launchpadSlug.localeCompare(b.launchpadSlug) ||
          (a.launchMs ?? Number.MAX_SAFE_INTEGER) - (b.launchMs ?? Number.MAX_SAFE_INTEGER) ||
          a.address.localeCompare(b.address),
      );
    const step = (right - left) / Math.max(1, members.length);
    members.forEach((node, i) => {
      const log = node.mcapUsd && node.mcapUsd > 0 ? Math.log10(node.mcapUsd) : z.minLog;
      const t = Math.min(1, Math.max(0, (log - z.minLog) / (z.maxLog - z.minLog)));
      // Stagger alternate nodes vertically inside the zone band for breathing room.
      const stagger = members.length > 6 ? (i % 2 === 0 ? -0.18 : 0.18) * (z.bottom - z.top) : 0;
      const y = z.bottom - t * (z.bottom - z.top) + stagger;
      const jitter = (hash01(node.address) - 0.5) * step * 0.3;
      const x = left + (i + 0.5) * step + jitter;
      const size = 22 + (Math.log10(node.volume24hUsd + 1) / maxLogVol) * 26;
      placed.push({ ...node, x, y, size, zone: z.id });
    });
  }

  // Collision relaxation in a ~1000×600 virtual field (px-like units).
  const SX = 10;
  const SY = 6;
  for (let iter = 0; iter < 80; iter++) {
    let moved = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const dx = (b.x - a.x) * SX;
        const dy = (b.y - a.y) * SY;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minDist = (a.size + b.size) / 2 + 6;
        if (dist < minDist) {
          const push = (minDist - dist) / 2;
          const ux = dx / dist || (hash01(a.address + b.address) - 0.5);
          const uy = dy / dist;
          a.x -= (ux * push) / SX;
          b.x += (ux * push) / SX;
          a.y -= (uy * push * 0.5) / SY;
          b.y += (uy * push * 0.5) / SY;
          moved = true;
        }
      }
    }
    for (const n of placed) {
      const z = ZONE_BY_ID[n.zone];
      n.x = Math.min(right, Math.max(left - 1, n.x));
      n.y = Math.min(z.bottom, Math.max(z.top, n.y));
    }
    if (!moved) break;
  }

  return placed.map((n) => ({
    ...n,
    x: Math.round(n.x * 100) / 100,
    y: Math.round(n.y * 100) / 100,
    size: Math.round(n.size),
  }));
}

function matchesVerdict(node: MapNode, filter: VerdictFilter): boolean {
  if (filter === "all") return true;
  if (filter === "copycat") return node.verdict === "copycat" || node.cloneCount > 1;
  return node.verdict === filter;
}

/* ── Ambient FX canvas ──────────────────────────────────────────────── */

interface FxState {
  sonar: Array<{ x: number; y: number; size: number; tone: string }>;
  wires: Array<Array<{ x: number; y: number }>>;
}

function AmbientFxCanvas({ fx }: { fx: FxState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<FxState>(fx);

  useEffect(() => {
    fxRef.current = fx;
  }, [fx]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let raf = 0;
    let visible = true;

    const embers = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: 0.75 + Math.random() * 0.3,
      vy: 0.00035 + Math.random() * 0.0009,
      drift: (Math.random() - 0.5) * 0.0004,
      r: 0.6 + Math.random() * 1.6,
      hue: Math.random() < 0.7 ? "255,120,60" : "245,165,36",
    }));

    function resize() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(time: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      const state = fxRef.current;

      // Radar sweep from the bottom-centre command post.
      const cx = width * 0.5;
      const cy = height * 1.02;
      const radius = Math.hypot(width, height);
      const angle = Math.PI + ((time / 9000) % 1) * Math.PI;
      for (let k = 0; k < 14; k++) {
        const a = angle - k * 0.012;
        ctx.strokeStyle = `rgba(47,227,154,${0.11 * (1 - k / 14)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
        ctx.stroke();
      }

      // Clone swarm tripwires.
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.lineDashOffset = reduceMotion ? 0 : -time / 70;
      ctx.strokeStyle = "rgba(245,165,36,0.55)";
      ctx.lineWidth = 1.2;
      for (const wire of state.wires) {
        ctx.beginPath();
        wire.forEach((p, i) => {
          const px = (p.x / 100) * width;
          const py = (p.y / 100) * height;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
      ctx.restore();

      // Sonar ripples around the highest-volume positions.
      state.sonar.forEach((s, idx) => {
        const px = (s.x / 100) * width;
        const py = (s.y / 100) * height;
        for (let ring = 0; ring < 2; ring++) {
          const phase = reduceMotion ? 0.35 + ring * 0.3 : ((time / 2600 + idx * 0.21 + ring * 0.5) % 1);
          const r = s.size * 0.5 + phase * 34;
          ctx.strokeStyle = `rgba(${s.tone},${0.45 * (1 - phase)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      // Rising ash & embers from the Mud Pit.
      for (const e of embers) {
        if (!reduceMotion) {
          e.y -= e.vy;
          e.x += e.drift + Math.sin(time / 1800 + e.r * 10) * 0.0002;
          if (e.y < 0.45 || e.x < 0 || e.x > 1) {
            e.y = 0.98 + Math.random() * 0.06;
            e.x = Math.random();
          }
        }
        const fade = Math.min(1, (e.y - 0.45) / 0.3);
        ctx.fillStyle = `rgba(${e.hue},${0.55 * fade})`;
        ctx.beginPath();
        ctx.arc(e.x * width, e.y * height, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function loop(time: number) {
      if (visible && !document.hidden) draw(time);
      raf = window.requestAnimationFrame(loop);
    }

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reduceMotion) draw(0);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
    });
    io.observe(canvas);

    if (reduceMotion) {
      draw(0);
    } else {
      raf = window.requestAnimationFrame(loop);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full"
    />
  );
}

/* ── Main component ─────────────────────────────────────────────────── */

export function TrenchMapVisualizer({ data }: { data: MarketWrappedData }) {
  const placed = useMemo(() => layoutNodes(collectNodes(data)), [data]);
  const [sector, setSector] = useState<"all" | LaunchpadSlug>("all");
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");

  const defaultFocus = useMemo(() => {
    const survivor = data.featuredSurvivor?.tokenAddress;
    if (survivor && placed.some((n) => n.address === survivor)) return survivor;
    const validIcon = (n: PlacedNode) =>
      Boolean(n.imageUrl && /^https?:\/\//i.test(n.imageUrl) && !n.imageUrl.endsWith("missing.png"));
    const bestSurvivorWithIcon = placed
      .filter((n) => n.verdict === "survivor" && (n.reserveUsd ?? 0) >= 1_000 && validIcon(n))
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)[0];
    if (bestSurvivorWithIcon) return bestSurvivorWithIcon.address;
    const bestSurvivor = placed
      .filter((n) => n.verdict === "survivor" && (n.reserveUsd ?? 0) >= 1_000)
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)[0];
    if (bestSurvivor) return bestSurvivor.address;
    const best = [...placed].sort((a, b) => b.volume24hUsd - a.volume24hUsd)[0];
    return best?.address ?? null;
  }, [data.featuredSurvivor, placed]);
  const [focusedAddress, setFocusedAddress] = useState<string | null>(null);
  const focusAddress = focusedAddress ?? defaultFocus;
  const focused = placed.find((n) => n.address === focusAddress) ?? null;

  const isVisible = (n: MapNode) =>
    (sector === "all" || n.launchpadSlug === sector) && matchesVerdict(n, verdictFilter);
  const visibleNodes = placed.filter(isVisible);

  const fx = useMemo<FxState>(() => {
    const vis = placed.filter(
      (n) =>
        (sector === "all" || n.launchpadSlug === sector) && matchesVerdict(n, verdictFilter),
    );
    const sonar = [...vis]
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .slice(0, 5)
      .map((n) => ({
        x: n.x,
        y: n.y,
        size: n.size,
        tone:
          n.verdict === "rug"
            ? "255,77,94"
            : n.verdict === "copycat"
              ? "245,165,36"
              : "47,227,154",
      }));
    const groups = new Map<string, PlacedNode[]>();
    for (const n of vis) {
      if (!n.cloneKey) continue;
      const list = groups.get(n.cloneKey) ?? [];
      list.push(n);
      groups.set(n.cloneKey, list);
    }
    const wires = [...groups.values()]
      .filter((g) => g.length > 1)
      .map((g) => [...g].sort((a, b) => a.x - b.x).map((n) => ({ x: n.x, y: n.y })));
    return { sonar, wires };
  }, [placed, sector, verdictFilter]);

  const summary = data.periodTokenCount > 0 ? data.periodSummary : data.allTimeSummary;
  const labelSet = new Set(
    [...placed].sort((a, b) => b.volume24hUsd - a.volume24hUsd).slice(0, 10).map((n) => n.address),
  );
  const sectorList = [...visibleNodes]
    .sort((a, b) => (b.mcapUsd ?? 0) - (a.mcapUsd ?? 0))
    .slice(0, 14);

  return (
    <div className="space-y-3">
      <section
        aria-label="Solana trench battlefield map"
        className="relative isolate rounded-2xl border border-white/[0.08] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]"
      >
        {/* Art + vignette layers (clipped separately so search dropdowns can escape). */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden rounded-2xl">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url(/art/trench-battlefield.webp)" }}
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(6,8,13,0.05)_0%,rgba(6,8,13,0.45)_62%,rgba(6,8,13,0.92)_100%)]" />
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-bg-canvas/80 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-bg-canvas/90 to-transparent" />
        </div>

        <div className="relative flex min-h-[560px] flex-col lg:min-h-[640px] lg:pr-[356px]">
          {/* Top HUD row */}
          <div className="relative z-30 flex flex-wrap items-start gap-2 p-3 sm:p-4">
            <div className="glass-hud flex min-w-0 flex-wrap items-center gap-2 rounded-xl p-1.5 pr-3">
              <nav aria-label="Wrapped timeframe" className="flex rounded-lg bg-black/30 p-0.5">
                {PERIOD_TABS.map((tab) => {
                  const active = data.period === tab.id;
                  return (
                    <Link
                      key={tab.id}
                      href={tab.href}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-md px-2.5 py-1 font-numeric text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-accent-emerald text-bg-canvas"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {tab.label}
                    </Link>
                  );
                })}
              </nav>
              <p className="font-numeric text-[11px] text-text-secondary">
                <span className="text-accent-emerald">{formatCount(summary.counts.survivor)} Survivors</span>
                <span className="text-text-muted"> · </span>
                <span className="text-accent-crimson">{formatCount(summary.counts.rug)} Rugs</span>
                <span className="text-text-muted"> · </span>
                <span className="text-accent-amber">{formatCount(summary.counts.copycat)} Copycats</span>
              </p>
            </div>

            <div className="flex w-full min-w-0 items-center gap-2 xl:ml-auto xl:w-auto xl:flex-1 xl:justify-end">
              <GlobalTokenSearch className="min-w-0 flex-1 xl:max-w-sm" />
              <WalletConnectButton period={data.period} />
            </div>
          </div>

          {/* Battlefield field */}
          <div className="relative mx-2 min-h-[380px] flex-1 [--node-scale:0.7] sm:mx-3 sm:[--node-scale:0.9] lg:[--node-scale:1]">
            <AmbientFxCanvas fx={fx} />

            {CONTOUR_LINES.map((top) => (
              <div
                key={top}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/[0.1]"
                style={{ top: `${top}%` }}
              />
            ))}
            {ZONES.map((zone) => (
              <div
                key={zone.id}
                aria-hidden="true"
                className="pointer-events-none absolute right-0 text-right"
                style={{ top: `${zone.top - 4}%` }}
              >
                <div className={`font-display text-[10px] font-bold tracking-[0.14em] sm:text-xs ${zone.tone}`}>
                  {zone.label}
                </div>
                <div className="font-numeric text-[9px] text-text-muted sm:text-[10px]">
                  {zone.range}
                </div>
              </div>
            ))}

            {placed.length === 0 ? (
              <div className="absolute inset-0 flex items-center justify-center p-6">
                <p className="glass-hud max-w-sm rounded-xl p-4 text-center text-sm text-text-secondary">
                  No synced tokens on the battlefield yet for this window. Run a CoinGecko sync to deploy the map.
                </p>
              </div>
            ) : null}

            {placed.map((node) => {
              const shown = isVisible(node);
              const isFocused = node.address === focusAddress;
              const style = VERDICT_STYLE[node.verdict];
              const showLabel = isFocused || labelSet.has(node.address);
              return (
                <button
                  key={node.address}
                  type="button"
                  onClick={() => setFocusedAddress(node.address)}
                  aria-pressed={isFocused}
                  aria-label={`${formatSymbol(node.symbol)} · ${style.label} · market cap ${formatUsd(node.mcapUsd)}`}
                  tabIndex={shown ? 0 : -1}
                  className={`group absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-[opacity,transform] duration-300 focus-visible:outline-offset-4 ${
                    shown ? "opacity-100" : "pointer-events-none opacity-[0.12]"
                  } ${isFocused ? "z-20 scale-110" : "z-10 hover:z-20 hover:scale-110"}`}
                  style={{
                    left: `${node.x}%`,
                    top: `${node.y}%`,
                    width: `calc(${node.size}px * var(--node-scale))`,
                    height: `calc(${node.size}px * var(--node-scale))`,
                  }}
                >
                  <span className={`aura ${style.aura}`} />
                  {isFocused ? (
                    <span className="aura glow-breath" style={{ inset: "-9px", boxShadow: "0 0 0 1px rgba(255,255,255,0.55)" }} />
                  ) : null}
                  <TrenchAvatar
                    src={node.imageUrl}
                    label={node.symbol}
                    className="size-full border border-black/60"
                    textClassName="text-[9px] sm:text-[10px]"
                  />
                  {node.cloneCount > 1 ? (
                    <span className="absolute -right-2 -top-2 rounded-full border border-accent-amber/60 bg-bg-canvas px-1 font-numeric text-[8px] font-bold leading-[14px] text-accent-amber">
                      ×{node.cloneCount}
                    </span>
                  ) : null}
                  {showLabel ? (
                    <span className="pointer-events-none absolute left-1/2 top-full mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-black/70 px-1 font-numeric text-[9px] text-text-primary sm:block">
                      {formatSymbol(node.symbol)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Bottom filter bar */}
          <div className="relative z-20 p-3 sm:p-4">
            <div className="glass-hud flex min-w-0 flex-col gap-2 rounded-xl p-2 sm:flex-row sm:items-center">
              <div
                role="group"
                aria-label="Launchpad sector"
                className="scroll-slim flex min-w-0 gap-1 overflow-x-auto"
              >
                {SECTORS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={sector === s.id}
                    onClick={() => setSector(s.id)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      sector === s.id
                        ? "bg-white/[0.12] text-text-primary"
                        : "text-text-secondary hover:bg-white/[0.05] hover:text-text-primary"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="hidden h-5 w-px bg-white/10 sm:block" aria-hidden="true" />
              <div role="group" aria-label="Verdict filter" className="scroll-slim flex min-w-0 gap-1 overflow-x-auto">
                {VERDICT_FILTERS.map((v) => {
                  const active = verdictFilter === v.id;
                  const tone =
                    v.id === "survivor"
                      ? "border-accent-emerald/60 text-accent-emerald"
                      : v.id === "rug"
                        ? "border-accent-crimson/60 text-accent-crimson"
                        : v.id === "copycat"
                          ? "border-accent-amber/60 text-accent-amber"
                          : "border-white/30 text-text-primary";
                  return (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setVerdictFilter(v.id)}
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        active ? `${tone} bg-white/[0.06]` : "border-transparent text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
              <span className="whitespace-nowrap font-numeric text-[10px] text-text-muted sm:ml-auto">
                {visibleNodes.length}/{placed.length} on map
              </span>
            </div>
          </div>
        </div>

        {/* Recon HUD: floating right on desktop, docked drawer below the field on mobile */}
        <aside
          aria-label="Recon HUD"
          className="glass-hud relative z-20 m-3 mt-0 flex flex-col rounded-xl p-3.5 sm:m-4 sm:mt-0 lg:absolute lg:inset-y-4 lg:right-4 lg:m-0 lg:w-[332px]"
        >
          <div className="mb-2 flex items-center gap-1.5 font-numeric text-[10px] uppercase tracking-[0.16em] text-text-muted">
            <Crosshair className="size-3 text-accent-emerald" aria-hidden="true" />
            Recon · Target Locked
          </div>
          {focused ? <ReconCard key={focused.address} node={focused} /> : (
            <p className="text-xs text-text-secondary">Select a token on the battlefield.</p>
          )}

          <div className="mt-3 flex min-h-0 flex-1 flex-col border-t border-white/[0.07] pt-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 font-numeric text-[10px] uppercase tracking-[0.16em] text-text-muted">
              <Radio className="size-3 text-accent-amber" aria-hidden="true" />
              Active Sectors
            </div>
            <ul className="scroll-slim max-h-48 min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1 lg:max-h-none">
              {sectorList.map((n) => {
                const active = n.address === focusAddress;
                return (
                  <li key={n.address}>
                    <button
                      type="button"
                      onClick={() => setFocusedAddress(n.address)}
                      aria-pressed={active}
                      className={`flex w-full min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors ${
                        active ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"
                      }`}
                    >
                      <TrenchAvatar src={n.imageUrl} label={n.symbol} className="size-5" textClassName="text-[8px]" />
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-text-primary">
                        {formatSymbol(n.symbol)}
                      </span>
                      <span className={`font-numeric text-[9px] ${VERDICT_STYLE[n.verdict].text}`}>
                        {VERDICT_STYLE[n.verdict].label}
                      </span>
                      <span className="w-14 text-right font-numeric text-[11px] text-text-secondary">
                        {formatUsd(n.mcapUsd)}
                      </span>
                    </button>
                  </li>
                );
              })}
              {sectorList.length === 0 ? (
                <li className="px-1.5 py-1 text-xs text-text-muted">No tokens match these filters.</li>
              ) : null}
            </ul>
          </div>
          <CoinGeckoAttribution variant="compact" className="mt-2.5 border-t border-white/[0.07] pt-2" />
        </aside>
      </section>

      <TraderDogTagStrip data={data} />
    </div>
  );
}

function ReconCard({ node }: { node: PlacedNode }) {
  const style = VERDICT_STYLE[node.verdict];
  const zone = ZONE_BY_ID[node.zone];
  const change = node.priceChange24hPct;
  const metrics: Array<{ label: string; value: string; tone?: string }> = [
    { label: "Market Cap", value: formatUsd(node.mcapUsd) },
    { label: "24h Vol", value: formatUsd(node.volume24hUsd) },
    { label: "Liquidity", value: formatUsd(node.reserveUsd) },
    node.bondingPct !== null
      ? { label: "Bonding", value: formatPct(node.bondingPct), tone: "text-accent-amber" }
      : {
          label: "24h Change",
          value: formatPct(change, { signed: true }),
          tone:
            change === null
              ? undefined
              : change >= 0
                ? "text-accent-emerald"
                : "text-accent-crimson",
        },
  ];

  return (
    <div className="card-reveal">
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative shrink-0">
          <span className={`aura ${style.aura}`} />
          <TrenchAvatar src={node.imageUrl} label={node.symbol} className="size-11" textClassName="text-sm" />
        </span>
        <div className="min-w-0">
          <div className="truncate font-display text-xl font-bold leading-tight text-text-primary">
            {formatSymbol(node.symbol)}
          </div>
          <div className="truncate text-[11px] text-text-muted">{node.name}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <span className="rounded border border-white/15 bg-white/[0.04] px-1.5 py-0.5 font-numeric text-[9px] uppercase tracking-wider text-text-secondary">
          {node.launchpadName}
        </span>
        <span className={`rounded border border-white/10 bg-black/30 px-1.5 py-0.5 font-numeric text-[9px] uppercase tracking-wider ${zone.tone}`}>
          {zone.label}
        </span>
        <span className={`rounded border px-1.5 py-0.5 font-numeric text-[9px] uppercase tracking-wider ${style.chip}`}>
          {node.verdictLabel || style.label}
        </span>
        {node.cloneCount > 1 && node.cloneLabel ? (
          <span className="rounded border border-accent-amber/50 bg-accent-amber/10 px-1.5 py-0.5 font-numeric text-[9px] text-accent-amber">
            {formatSymbol(node.cloneLabel)} ×{node.cloneCount}
          </span>
        ) : null}
      </div>
      {node.verdictReason ? (
        <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-text-secondary">{node.verdictReason}</p>
      ) : null}
      <dl className="mt-2.5 grid grid-cols-2 gap-1.5">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-lg border border-white/[0.06] bg-black/30 px-2 py-1.5">
            <dt className="font-numeric text-[9px] uppercase tracking-wider text-text-muted">{m.label}</dt>
            <dd className={`font-numeric text-sm font-semibold tabular-nums ${m.tone ?? "text-text-primary"}`}>
              {m.value}
            </dd>
          </div>
        ))}
      </dl>
      <Link
        href={`/token/${node.address}`}
        prefetch={false}
        className="btn-cta mt-3 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-[13px] font-bold"
      >
        Enter Live Traders Battlefield
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

/* ── Live top traders dog-tag strip ─────────────────────────────────── */

interface DogTag {
  address: string;
  handle: string;
  avatarUrl: string | null;
  source: "pump" | "fomo" | null;
  pnlUsd: number | null;
  sublabel: string;
}

function buildDogTags(data: MarketWrappedData): DogTag[] {
  const rows: TraderBoardRow[] = [
    ...(data.traderBoard?.winners ?? []),
    ...(data.traderBoard?.losers ?? []),
  ];
  const identityByAddress = new Map(
    rows.filter((r) => r.x4o2Identity).map((r) => [r.walletAddress, r.x4o2Identity!]),
  );
  const tags: DogTag[] = [];
  const seen = new Set<string>();

  for (const w of data.sampleWallets) {
    if (seen.has(w.address)) continue;
    seen.add(w.address);
    const id = identityByAddress.get(w.address);
    tags.push({
      address: w.address,
      handle: id ? `@${sanitizeDisplayText(id.handle)}` : sanitizeDisplayText(w.label) || shortAddress(w.address),
      avatarUrl: w.avatarUrl ?? id?.avatarUrl ?? null,
      source: w.source ?? id?.source ?? null,
      pnlUsd: w.pnlUsd,
      sublabel: sanitizeDisplayText(w.sublabel),
    });
  }
  for (const r of (data.traderBoard?.winners ?? []).filter((r) => !r.isSuspectedBot).slice(0, 4)) {
    if (seen.has(r.walletAddress)) continue;
    seen.add(r.walletAddress);
    const id = r.x4o2Identity;
    tags.push({
      address: r.walletAddress,
      handle: id ? `@${sanitizeDisplayText(id.handle)}` : shortAddress(r.walletAddress, 4, 4),
      avatarUrl: id?.avatarUrl ?? null,
      source: id?.source ?? null,
      pnlUsd: r.realizedPnlUsd,
      sublabel: `Best ${formatSymbol(r.bestTokenSymbol)}`,
    });
  }
  return tags;
}

function TraderDogTagStrip({ data }: { data: MarketWrappedData }) {
  const tags = buildDogTags(data);
  if (tags.length === 0) return null;
  return (
    <section aria-label="Live top traders" className="glass-panel rounded-2xl p-2.5 sm:p-3">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <h2 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-[0.16em] text-text-secondary">
          <Users className="size-3.5 text-accent-emerald" aria-hidden="true" />
          Live Top Traders
        </h2>
        <Link
          href="/traders"
          className="font-numeric text-[10px] uppercase tracking-wider text-text-muted hover:text-accent-amber"
        >
          Command Board →
        </Link>
      </div>
      <ul className="scroll-slim flex gap-2 overflow-x-auto pb-1">
        {tags.map((tag) => {
          const positive = (tag.pnlUsd ?? 0) >= 0;
          return (
            <li key={tag.address} className="shrink-0">
              <Link
                href={`/wallet/${tag.address}`}
                prefetch={false}
                className="group flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] py-1 pl-1 pr-3 transition-colors hover:border-accent-emerald/40 hover:bg-white/[0.06]"
              >
                <TrenchAvatar
                  src={tag.avatarUrl}
                  label={tag.handle}
                  className={`size-8 ring-2 ${positive ? "ring-accent-emerald/50" : "ring-accent-crimson/50"}`}
                  textClassName="text-[10px]"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-1">
                    <span className="max-w-[9.5rem] truncate text-xs font-semibold text-text-primary">
                      {tag.handle}
                    </span>
                    {tag.source ? (
                      <span
                        className={`rounded px-1 font-numeric text-[8px] font-bold uppercase ${
                          tag.source === "pump"
                            ? "bg-accent-emerald/15 text-accent-emerald"
                            : "bg-status-surviving/15 text-status-surviving"
                        }`}
                      >
                        {tag.source === "pump" ? "pump.fun" : "fomo"}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-1.5 font-numeric text-[10px]">
                    <span className={positive ? "text-accent-emerald" : "text-accent-crimson"}>
                      {formatSignedUsd(tag.pnlUsd)}
                    </span>
                    <span className="max-w-[7rem] truncate text-text-muted">{tag.sublabel}</span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
