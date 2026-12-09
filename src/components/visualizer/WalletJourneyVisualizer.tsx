"use client";

import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MatchedTokenTradeSummary } from "@/lib/contracts";
import { formatDateUtc, formatSignedUsd, formatSymbol } from "../Formatters";
import { FieldAvatar } from "./TokenTradersArena";

const STEP_MS = 2300;
const MIN_X = 6;
const MAX_X = 94;
const panelButton =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-[#0b111b] px-3 text-xs font-semibold text-white hover:border-emerald-400 disabled:opacity-40";

export function battleStatus(summary: MatchedTokenTradeSummary) {
  if (summary.verdict === "rug") return "Rug";
  if (summary.verdict === "dead" || summary.aliveNow === false) return "Dead";
  if (summary.verdict === "zombie") return "Thin";
  if (summary.aliveNow === true) return "Alive";
  return "Unknown";
}

function elevation(total: number, scale: number) {
  return 51 - (total / scale) * 30;
}

function paintBeacon(canvas: HTMLCanvasElement | null) {
  const context = canvas?.getContext("2d");
  if (!canvas || !context) return;
  const center = canvas.width / 2;
  const glow = context.createRadialGradient(
    center,
    center,
    center * 0.36,
    center,
    center,
    center,
  );
  glow.addColorStop(0, "transparent");
  glow.addColorStop(0.53, "#6ee7b799");
  glow.addColorStop(0.72, "#34d39955");
  glow.addColorStop(1, "transparent");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = glow;
  context.fillRect(0, 0, canvas.width, canvas.height);
}

export function WalletJourneyVisualizer({
  summaries,
}: {
  summaries: MatchedTokenTradeSummary[];
}) {
  const battles = useMemo(() => {
    const ordered = [...summaries].sort(
      (a, b) => Date.parse(a.lastTradeAt) - Date.parse(b.lastTradeAt),
    );
    let running = 0;
    const trail = [];
    for (const summary of ordered) {
      running += summary.matchedPnlUsd;
      trail.push({ summary, running });
    }
    const scale =
      trail.reduce((max, point) => Math.max(max, Math.abs(point.running)), 0) ||
      1;
    return trail.map((point, idx) => ({
      ...point,
      x:
        trail.length === 1
          ? 50
          : MIN_X + (idx / (trail.length - 1)) * (MAX_X - MIN_X),
      y: elevation(point.running, scale),
    }));
  }, [summaries]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const progress = useRef(0);
  const interacted = useRef(false);
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const beacon = useRef<HTMLSpanElement>(null);
  const last = battles.length - 1;

  function placeBeacon(x: number, y: number) {
    if (!beacon.current || !stage.current || !viewport.current) return;
    beacon.current.style.left = `${x}%`;
    beacon.current.style.top = `${y}%`;
    const pixel = (x / 100) * stage.current.clientWidth;
    const view = viewport.current;
    if (
      pixel < view.scrollLeft + 30 ||
      pixel > view.scrollLeft + view.clientWidth - 30
    ) {
      view.scrollLeft = pixel - view.clientWidth / 2;
    }
  }

  useEffect(() => {
    if (last < 1) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = window.setTimeout(() => {
      if (!preference.matches && !interacted.current) setPlaying(true);
    }, 600);
    return () => window.clearTimeout(start);
  }, [last]);

  useEffect(() => {
    if (!playing || last < 1) return;
    let frame: number;
    let previous: number | undefined;
    let activeStep = Math.round(progress.current);
    function tick(now: number) {
      if (previous !== undefined) {
        progress.current = Math.min(
          last,
          progress.current + (now - previous) / STEP_MS,
        );
      }
      previous = now;
      const lower = Math.floor(progress.current);
      const upper = Math.min(last, lower + 1);
      const from = battles[lower];
      const to = battles[upper];
      const fraction = progress.current - lower;
      // Cubic smoothstep matches the horizontal-tangent Bézier elevation trail.
      const eased = fraction * fraction * (3 - 2 * fraction);
      placeBeacon(
        from.x + (to.x - from.x) * fraction,
        from.y + (to.y - from.y) * eased,
      );
      const nextStep = Math.round(progress.current);
      if (activeStep !== nextStep) {
        activeStep = nextStep;
        setActiveIdx(nextStep);
      }
      if (progress.current >= last) {
        setPlaying(false);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    }
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [battles, last, playing]);

  function focus(idx: number) {
    const point = battles[idx];
    if (!point) return;
    interacted.current = true;
    setPlaying(false);
    setActiveIdx(idx);
    progress.current = idx;
    placeBeacon(point.x, point.y);
  }

  const trail = battles
    .map((point, idx) => {
      if (idx === 0) return `M ${point.x} ${point.y}`;
      const previous = battles[idx - 1];
      const step = (point.x - previous.x) / 3;
      return `C ${previous.x + step} ${previous.y}, ${point.x - step} ${point.y}, ${point.x} ${point.y}`;
    })
    .join(" ");
  const current = battles[activeIdx] ?? battles[0];
  const status = current ? battleStatus(current.summary) : null;

  return (
    <section
      className="min-w-0 overflow-hidden rounded-3xl border border-slate-700/80 bg-[#070a10]"
      aria-label="Walk Through the Trenches"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-white sm:text-4xl">
            Walk Through the Trenches
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Cumulative matched PnL · Token battles ordered by last trade
          </p>
        </div>
        {battles.length > 0 && (
          <button
            type="button"
            className={panelButton}
            disabled={last < 1}
            onClick={() => {
              interacted.current = true;
              if (!playing && progress.current >= last) focus(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}{" "}
            {playing ? "Pause patrol" : "Play patrol"}
          </button>
        )}
      </header>

      {current ? (
        <>
          <div className="relative isolate border-y border-slate-700/70 bg-[#0b1418] bg-[linear-gradient(90deg,#080d15d9,#0c1418a8),url('/art/trench-command-bunker.webp')] bg-cover bg-center">
            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,#14532d44_0%,transparent_49%,#78350f66_100%)]" />
            {[
              [
                "High Ground",
                "top-[8%] border-emerald-200/20 text-emerald-200",
              ],
              ["Trench Line", "top-[51%] border-amber-200/30 text-amber-200"],
              ["The Mud Pit", "top-[89%] border-rose-200/20 text-rose-200"],
            ].map(([label, style]) => (
              <div
                key={label}
                className={`pointer-events-none absolute inset-x-0 border-t border-dashed pl-3 pt-1 font-numeric text-[9px] font-bold uppercase tracking-wide sm:pl-5 ${style}`}
              >
                {label}
              </div>
            ))}
            <div
              ref={viewport}
              className="relative overflow-x-auto overflow-y-hidden"
              tabIndex={0}
              role="region"
              aria-label="Scrollable chronological battle trail"
            >
              <div
                ref={stage}
                className="relative h-64 sm:h-72"
                style={{ minWidth: Math.max(0, (battles.length - 1) * 47) }}
              >
                <svg
                  className="pointer-events-none absolute inset-0 size-full"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d={trail}
                    fill="none"
                    stroke="#34d399"
                    strokeOpacity=".26"
                    strokeWidth="9"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d={trail}
                    fill="none"
                    stroke="#a7f3d0"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                {battles.map(({ summary, x, y }, idx) => {
                  const outcome =
                    summary.matchedPnlUsd > 0
                      ? "ring-emerald-300/80 shadow-[0_0_20px_#34d39966]"
                      : summary.matchedPnlUsd < 0
                        ? "ring-rose-300/80 shadow-[0_0_22px_#fb718577]"
                        : "ring-slate-400/80";
                  return (
                    <button
                      type="button"
                      key={summary.tokenAddress}
                      onClick={() => focus(idx)}
                      onFocus={(event) => {
                        if (event.currentTarget.matches(":focus-visible"))
                          focus(idx);
                      }}
                      className="group absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                      style={{ left: `${x}%`, top: `${y}%` }}
                      aria-pressed={
                        current.summary.tokenAddress === summary.tokenAddress
                      }
                      aria-label={`Inspect ${formatSymbol(summary.symbol)}, ${formatSignedUsd(summary.matchedPnlUsd)} matched PnL`}
                    >
                      <FieldAvatar
                        url={summary.imageUrl}
                        name={summary.symbol}
                        className={`size-8 text-[10px] ring-2 sm:size-9 ${outcome}`}
                      />
                      <span className="pointer-events-none absolute top-full left-1/2 mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-[#070a10]/95 px-1.5 py-0.5 font-numeric text-[10px] text-white group-hover:block group-aria-pressed:block">
                        {formatSymbol(summary.symbol)} ·{" "}
                        {formatSignedUsd(summary.matchedPnlUsd)}
                      </span>
                    </button>
                  );
                })}
                <span
                  ref={beacon}
                  aria-hidden="true"
                  className="pointer-events-none absolute z-20 size-[2.85rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-emerald-100 shadow-[0_0_18px_#6ee7b7aa,inset_0_0_12px_#6ee7b744]"
                  style={{ left: `${battles[0].x}%`, top: `${battles[0].y}%` }}
                >
                  <canvas
                    ref={paintBeacon}
                    width={144}
                    height={144}
                    className="absolute top-1/2 left-1/2 size-[4.5rem] -translate-x-1/2 -translate-y-1/2"
                  />
                </span>
              </div>
            </div>
          </div>
          <div className="grid min-w-0 gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
            <div className="min-w-0">
              <label
                htmlFor="battle-scrubber"
                className="text-xs font-semibold text-slate-200"
              >
                Patrol timeline
              </label>
              <input
                id="battle-scrubber"
                className="mt-2 w-full cursor-pointer accent-emerald-400"
                type="range"
                min={0}
                max={last}
                step={1}
                value={Math.min(activeIdx, last)}
                disabled={last < 1}
                aria-valuetext={`${formatSymbol(current.summary.symbol)}, ${formatDateUtc(current.summary.lastTradeAt)}`}
                onChange={(event) => focus(Number(event.target.value))}
              />
              <div className="flex flex-wrap justify-between gap-2 font-numeric text-[11px] text-slate-400">
                <span>{formatDateUtc(battles[0].summary.lastTradeAt)}</span>
                <span>{formatDateUtc(battles[last].summary.lastTradeAt)}</span>
              </div>
            </div>
            <div className="min-w-0 rounded-xl border border-emerald-400/25 bg-[#0b171c] p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="break-all text-sm font-bold text-emerald-100">
                  Battle Log · {formatSymbol(current.summary.symbol)}
                </h3>
                <Link
                  href={`/token/${current.summary.tokenAddress}`}
                  prefetch={false}
                  className="inline-flex items-center gap-1 break-all text-xs text-emerald-300 hover:underline"
                >
                  Enter {formatSymbol(current.summary.symbol)} Live Traders{" "}
                  <ArrowRight className="shrink-0" size={14} />
                </Link>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                {[
                  [
                    "Buys / Sells",
                    `${current.summary.buyCount} / ${current.summary.sellCount}`,
                  ],
                  [
                    "Matched PnL",
                    formatSignedUsd(current.summary.matchedPnlUsd),
                  ],
                  ["Cumulative", formatSignedUsd(current.running)],
                  ["Survival", status ?? "Unknown"],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-slate-400">{label}</dt>
                    <dd className="mt-1 break-words font-numeric font-bold text-white">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </>
      ) : (
        <p className="bg-[#0b111b] p-5 text-sm text-slate-400">
          No token trades were reported for this wallet in the selected period.
        </p>
      )}
    </section>
  );
}
