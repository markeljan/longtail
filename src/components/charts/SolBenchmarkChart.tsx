"use client";

import { TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import type { SolMarketChart } from "@/lib/contracts";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import { formatDateUtc, formatPct, formatPriceUsd } from "../Formatters";

interface SolBenchmarkChartProps {
  solChart: SolMarketChart | null;
  solPriceUsd?: number | null;
  walletReturnPct?: number | null;
  periodLabel?: string;
}

export function SolBenchmarkChart({
  solChart,
  solPriceUsd,
  walletReturnPct = null,
  periodLabel = "Period",
}: SolBenchmarkChartProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const points = useMemo(() => {
    if (!solChart?.points?.length) return [];
    return [...solChart.points].sort((a, b) => a.timestampMs - b.timestampMs);
  }, [solChart]);

  const resolvedIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < points.length
      ? activeIdx
      : points.length > 0
        ? points.length - 1
        : null;

  const activePoint =
    resolvedIdx !== null ? (points[resolvedIdx] ?? null) : null;

  const returnPills = [
    { label: "24h SOL", value: solChart?.returnPct24h ?? null },
    { label: "7d SOL", value: solChart?.returnPct7d ?? null },
    { label: "30d SOL", value: solChart?.returnPct30d ?? null },
  ];

  if (!solChart || points.length === 0) {
    return (
      <section className="border border-border-strong bg-bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <TrendingUp
              className="h-4 w-4 text-accent-amber"
              aria-hidden="true"
            />
            <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              SOL Macro Benchmark
            </h3>
          </div>
          {solPriceUsd !== null && solPriceUsd !== undefined ? (
            <span className="border border-border-strong bg-bg-recessed px-2.5 py-0.5 font-numeric text-xs text-accent-amber">
              SOL {formatPriceUsd(solPriceUsd)}
            </span>
          ) : null}
        </div>
        <div className="bg-bg-recessed px-5 py-7 text-center text-xs text-text-secondary">
          30-day SOL market chart is awaiting the next CoinGecko benchmark sync.
        </div>
        <div className="border-t border-border-hairline bg-bg-recessed px-4 py-2">
          <CoinGeckoAttribution variant="compact" />
        </div>
      </section>
    );
  }

  const width = 760;
  const height = 200;
  const padLeft = 62;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const minPrice = Math.min(...points.map((p) => p.priceUsd));
  const maxPrice = Math.max(...points.map((p) => p.priceUsd));
  const priceSpan = maxPrice - minPrice || maxPrice * 0.05 || 1;

  const priceToY = (p: number) =>
    padTop + plotH - ((p - minPrice) / priceSpan) * plotH;
  const idxToX = (idx: number) =>
    points.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;

  const polyline = points
    .map((p, idx) => `${idxToX(idx).toFixed(1)},${priceToY(p.priceUsd).toFixed(1)}`)
    .join(" ");
  const area =
    points.length > 1
      ? `${padLeft},${padTop + plotH} ${polyline} ${padLeft + plotW},${padTop + plotH}`
      : "";

  const startPrice = points[0].priceUsd;
  const latestPrice = points[points.length - 1].priceUsd;
  const isPositive = latestPrice >= startPrice;
  const strokeHex = isPositive ? "#4aba6a" : "#e0483e";
  const slotW = points.length > 0 ? plotW / points.length : plotW;

  function handleKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (points.length === 0) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIdx((prev) => Math.max(0, (prev ?? points.length - 1) - 1));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIdx((prev) =>
        Math.min(points.length - 1, (prev ?? points.length - 1) + 1),
      );
    }
  }

  return (
    <section className="border border-border-strong bg-bg-surface">
      <div className="flex flex-col gap-3 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <TrendingUp
              className="h-4 w-4 text-accent-amber"
              aria-hidden="true"
            />
            <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              SOL {solChart.days}D Macro Benchmark
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            Spot SOL price action against which trench returns are measured.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {returnPills.map((pill) => {
            const pos = (pill.value ?? 0) >= 0;
            return (
              <span
                key={pill.label}
                className="border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px]"
              >
                <span className="text-text-muted">{pill.label} </span>
                <strong
                  className={
                    pill.value === null
                      ? "text-text-secondary"
                      : pos
                        ? "text-status-thriving"
                        : "text-status-dead"
                  }
                >
                  {formatPct(pill.value, { signed: true })}
                </strong>
              </span>
            );
          })}
          {walletReturnPct !== null ? (
            <span className="border border-accent-amber/70 bg-accent-amber-soft px-2.5 py-1 font-numeric text-[11px] text-accent-amber">
              {periodLabel} Wallet{" "}
              <strong>{formatPct(walletReturnPct, { signed: true })}</strong>
            </span>
          ) : null}
        </div>
      </div>

      {activePoint ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border-hairline bg-bg-recessed px-4 py-2 text-xs sm:px-5">
          <span className="font-numeric font-semibold text-accent-amber">
            {formatDateUtc(new Date(activePoint.timestampMs).toISOString(), {
              includeTime: true,
            })}
          </span>
          <span className="font-numeric text-text-muted">
            SOL Spot{" "}
            <strong className="text-text-primary">
              {formatPriceUsd(activePoint.priceUsd)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            {solChart.days}d Range{" "}
            <strong className="text-text-secondary">
              {formatPriceUsd(minPrice)} – {formatPriceUsd(maxPrice)}
            </strong>
          </span>
        </div>
      ) : null}

      <div className="p-4 sm:p-5">
        <div className="w-full overflow-x-auto border border-border-hairline bg-bg-recessed p-2">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-[440px] select-none focus:outline-none"
            role="img"
            tabIndex={0}
            aria-label="Solana SOL 30-day market benchmark chart"
            onKeyDown={handleKeyDown}
            onMouseLeave={() => setActiveIdx(null)}
          >
            {[0, 0.5, 1].map((t, idx) => {
              const p = minPrice + t * priceSpan;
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
                    {formatPriceUsd(p)}
                  </text>
                </g>
              );
            })}

            <line
              x1={padLeft}
              x2={width - padRight}
              y1={priceToY(startPrice)}
              y2={priceToY(startPrice)}
              stroke="#e8a828"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.7"
            />

            {area ? <polygon points={area} fill={strokeHex} fillOpacity="0.12" /> : null}
            {polyline ? (
              <polyline
                fill="none"
                stroke={strokeHex}
                strokeWidth="2.1"
                strokeLinejoin="round"
                points={polyline}
              />
            ) : null}

            {points.map((pt, idx) => (
              <rect
                key={`${pt.timestampMs}-${idx}`}
                x={padLeft + idx * slotW}
                y={padTop}
                width={Math.max(slotW, 3)}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              />
            ))}

            {resolvedIdx !== null && points[resolvedIdx] ? (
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
                  cy={priceToY(points[resolvedIdx].priceUsd)}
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
              {formatDateUtc(new Date(points[0].timestampMs).toISOString())}
            </text>
            <text
              x={width - padRight}
              y={height - 6}
              textAnchor="end"
              className="fill-[#828d79] font-mono text-[9px]"
            >
              {formatDateUtc(
                new Date(points[points.length - 1].timestampMs).toISOString(),
              )}
            </text>
          </svg>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-numeric text-[11px] text-text-muted">
          <CoinGeckoAttribution variant="compact" />
          <span>CoinGecko /coins/solana/market_chart</span>
        </div>
      </div>
    </section>
  );
}
