"use client";

import { Users } from "lucide-react";
import { useMemo, useState } from "react";
import type { HolderChartPoint } from "@/lib/contracts";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import {
  formatCount,
  formatDateUtc,
  formatPct,
  formatSymbol,
} from "../Formatters";

interface HoldersChartProps {
  points: HolderChartPoint[];
  title?: string;
  symbol?: string;
  compact?: boolean;
}

export function HoldersChart({
  points,
  title = "Holder Attrition & Growth Curve",
  symbol,
  compact = false,
}: HoldersChartProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const sorted = useMemo(() => {
    return [...points].sort((a, b) => a.timestampSec - b.timestampSec);
  }, [points]);

  const resolvedIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < sorted.length
      ? activeIdx
      : sorted.length > 0
        ? sorted.length - 1
        : null;

  const activePoint =
    resolvedIdx !== null ? (sorted[resolvedIdx] ?? null) : null;

  const stats = useMemo(() => {
    if (sorted.length === 0) return null;
    let peak = sorted[0];
    let min = sorted[0];
    for (const p of sorted) {
      if (p.holdersCount > peak.holdersCount) peak = p;
      if (p.holdersCount < min.holdersCount) min = p;
    }
    const latest = sorted[sorted.length - 1];
    const first = sorted[0];
    const peakToNowPct =
      peak.holdersCount > 0
        ? ((latest.holdersCount - peak.holdersCount) / peak.holdersCount) * 100
        : null;
    const startToNowPct =
      first.holdersCount > 0
        ? ((latest.holdersCount - first.holdersCount) / first.holdersCount) * 100
        : null;
    return {
      first,
      peak,
      min,
      latest,
      peakToNowPct,
      startToNowPct,
    };
  }, [sorted]);

  if (sorted.length === 0 || !stats) {
    return (
      <section className="border border-border-strong bg-bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-accent-amber" aria-hidden="true" />
            <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              {title}
            </h3>
          </div>
          <span className="border border-border-strong bg-bg-recessed px-2 py-0.5 font-numeric text-[11px] uppercase text-text-muted">
            0 Points Synced
          </span>
        </div>
        <div className="bg-bg-recessed px-5 py-7 text-center">
          <p className="text-sm font-semibold text-text-primary">
            Historical holder series unavailable for{" "}
            {symbol ? formatSymbol(symbol) : "this token"}
          </p>
          <p className="mx-auto mt-1 max-w-lg text-xs text-text-secondary">
            Requires CoinGecko Analyst{" "}
            <code className="font-numeric text-accent-amber">
              /holders_chart
            </code>{" "}
            telemetry. No synthetic holder counts are generated.
          </p>
        </div>
        <div className="border-t border-border-hairline bg-bg-recessed px-4 py-2">
          <CoinGeckoAttribution variant="compact" />
        </div>
      </section>
    );
  }

  const width = 760;
  const height = compact ? 186 : 226;
  const padLeft = 58;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const minCount = 0;
  const maxCount = Math.max(stats.peak.holdersCount, 1);
  const countSpan = maxCount - minCount || 1;

  const countToY = (c: number) =>
    padTop + plotH - ((c - minCount) / countSpan) * plotH;
  const idxToX = (idx: number) =>
    sorted.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (sorted.length - 1)) * plotW;

  // Step-line coordinates so holder counts read accurately between discrete timestamps
  const stepPoints: string[] = [];
  sorted.forEach((pt, idx) => {
    const x = idxToX(idx);
    const y = countToY(pt.holdersCount);
    if (idx > 0) {
      const prevY = countToY(sorted[idx - 1].holdersCount);
      stepPoints.push(`${x.toFixed(1)},${prevY.toFixed(1)}`);
    }
    stepPoints.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });

  const linePolyline = stepPoints.join(" ");
  const areaPolygon =
    sorted.length > 1
      ? `${padLeft},${padTop + plotH} ${linePolyline} ${padLeft + plotW},${padTop + plotH}`
      : "";

  const isAttrition = (stats.peakToNowPct ?? 0) < -10;
  const strokeHex = isAttrition ? "#e0483e" : "#4aba6a";
  const slotW = sorted.length > 0 ? plotW / sorted.length : plotW;

  function handleKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (sorted.length === 0) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIdx((prev) => Math.max(0, (prev ?? sorted.length - 1) - 1));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIdx((prev) =>
        Math.min(sorted.length - 1, (prev ?? sorted.length - 1) + 1),
      );
    }
  }

  return (
    <section className="border border-border-strong bg-bg-surface">
      <div className="flex flex-col gap-2.5 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Users className="h-4 w-4 text-accent-amber" aria-hidden="true" />
            <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              {title}
            </h3>
            {symbol ? (
              <span className="border border-border-strong bg-bg-recessed px-2 py-0.5 font-numeric text-[11px] text-accent-amber">
                {formatSymbol(symbol)}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            Historical unique holders ({sorted.length} checkpoints).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`border px-2.5 py-1 font-numeric text-xs font-semibold ${
              isAttrition
                ? "border-status-dead/70 bg-status-dead/12 text-status-dead"
                : "border-status-thriving/70 bg-status-thriving/12 text-status-thriving"
            }`}
          >
            Peak {formatCount(stats.peak.holdersCount)} →{" "}
            {formatCount(stats.latest.holdersCount)} (
            {formatPct(stats.peakToNowPct, { signed: true })})
          </span>
        </div>
      </div>

      {activePoint ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border-hairline bg-bg-recessed px-4 py-2 text-xs sm:px-5">
          <span className="font-numeric font-semibold text-accent-amber">
            {formatDateUtc(activePoint.timestampIso, { includeTime: true })}
          </span>
          <span className="font-numeric text-text-muted">
            Holders{" "}
            <strong className="text-text-primary">
              {formatCount(activePoint.holdersCount)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            Peak{" "}
            <strong className="text-text-secondary">
              {formatCount(stats.peak.holdersCount)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            Peak → Latest{" "}
            <strong
              className={
                (stats.peakToNowPct ?? 0) >= 0
                  ? "text-status-thriving"
                  : "text-status-dead"
              }
            >
              {formatPct(stats.peakToNowPct, { signed: true })}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            First{" "}
            <strong className="text-text-secondary">
              {formatCount(stats.first.holdersCount)}
            </strong>
          </span>
        </div>
      ) : null}

      <div className={compact ? "p-3 sm:p-4" : "p-4 sm:p-5"}>
        <div className="w-full overflow-x-auto border border-border-hairline bg-bg-recessed p-2">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-[440px] select-none focus:outline-none"
            role="img"
            tabIndex={0}
            aria-label="Solana token historical holder count chart"
            onKeyDown={handleKeyDown}
            onMouseLeave={() => setActiveIdx(null)}
          >
            {[0, 0.5, 1].map((t, idx) => {
              const val = Math.round(minCount + t * countSpan);
              const y = padTop + plotH - t * plotH;
              return (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={y}
                    y2={y}
                    stroke="#2a3326"
                    strokeDasharray={idx === 0 ? undefined : "3 3"}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[#828d79] font-mono text-[9px]"
                  >
                    {formatCount(val)}
                  </text>
                </g>
              );
            })}

            {areaPolygon ? (
              <polygon points={areaPolygon} fill={strokeHex} fillOpacity="0.14" />
            ) : null}
            {linePolyline ? (
              <polyline
                fill="none"
                stroke={strokeHex}
                strokeWidth="2.1"
                strokeLinejoin="miter"
                points={linePolyline}
              />
            ) : null}

            {sorted.map((pt, idx) => (
              <rect
                key={`${pt.timestampSec}-${idx}`}
                x={padLeft + idx * slotW}
                y={padTop}
                width={Math.max(slotW, 4)}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              />
            ))}

            {resolvedIdx !== null && sorted[resolvedIdx] ? (
              <g pointerEvents="none">
                <line
                  x1={idxToX(resolvedIdx)}
                  x2={idxToX(resolvedIdx)}
                  y1={padTop}
                  y2={padTop + plotH}
                  stroke="#a7b19e"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={idxToX(resolvedIdx)}
                  cy={countToY(sorted[resolvedIdx].holdersCount)}
                  r="4"
                  fill="#e8a828"
                  stroke="#111410"
                  strokeWidth="1.5"
                />
              </g>
            ) : null}

            <text
              x={padLeft}
              y={height - 6}
              textAnchor="start"
              className="fill-[#828d79] font-mono text-[9px]"
            >
              {formatDateUtc(sorted[0].timestampIso)}
            </text>
            <text
              x={width - padRight}
              y={height - 6}
              textAnchor="end"
              className="fill-[#828d79] font-mono text-[9px]"
            >
              {formatDateUtc(sorted[sorted.length - 1].timestampIso)}
            </text>
          </svg>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-numeric text-[11px] text-text-muted">
          <CoinGeckoAttribution variant="compact" />
          <span>CoinGecko /holders_chart</span>
        </div>
      </div>
    </section>
  );
}
