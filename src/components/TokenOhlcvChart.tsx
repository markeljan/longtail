"use client";

import { useMemo, useState } from "react";
import type { OhlcvCandle } from "@/lib/contracts";
import {
  formatDateUtc,
  formatPct,
  formatPriceUsd,
  formatUsd,
} from "./Formatters";

interface TokenOhlcvChartProps {
  dailyOhlcv: OhlcvCandle[];
  hourlyOhlcv: OhlcvCandle[];
  launchPriceUsd: number | null;
  peakPriceUsd: number | null;
  athDrawdownPct: number | null;
}

export function TokenOhlcvChart({
  dailyOhlcv,
  hourlyOhlcv,
  launchPriceUsd,
  peakPriceUsd,
  athDrawdownPct,
}: TokenOhlcvChartProps) {
  const hasDaily = dailyOhlcv.length > 0;
  const hasHourly = hourlyOhlcv.length > 0;
  const [timeframe, setTimeframe] = useState<"day" | "hour">(
    hasDaily ? "day" : "hour",
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const candles = useMemo(() => {
    const raw = timeframe === "day" ? dailyOhlcv : hourlyOhlcv;
    return [...raw].sort((a, b) => a.timestampSec - b.timestampSec);
  }, [timeframe, dailyOhlcv, hourlyOhlcv]);

  const activeCandle =
    hoverIdx !== null && hoverIdx < candles.length
      ? candles[hoverIdx]
      : candles[candles.length - 1] ?? null;

  if (!hasDaily && !hasHourly) {
    return (
      <div className="rounded-xl border border-border-hairline bg-bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline pb-3">
          <h2 className="font-display text-base font-semibold text-text-primary">
            Price &amp; Volume History (OHLCV)
          </h2>
          <span className="font-mono text-[11px] text-text-muted">
            No candles stored
          </span>
        </div>
        <div className="mt-4 rounded-lg border border-dashed border-border-strong bg-bg-elevated/30 px-4 py-10 text-center">
          <p className="text-sm font-medium text-text-primary">
            OHLCV candles not yet synced for this pool
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            To avoid exceeding public rate limits, OHLCV history is synced for
            priority pools or unlocked across deeper history with a CoinGecko
            Analyst key.
          </p>
        </div>
      </div>
    );
  }

  const width = 760;
  const height = 290;
  const padLeft = 64;
  const padRight = 18;
  const padTop = 20;
  const priceH = 165;
  const volTop = padTop + priceH + 18;
  const volH = 54;
  const plotW = width - padLeft - padRight;

  const minPrice = Math.min(...candles.map((c) => c.low));
  const maxPrice = Math.max(
    ...candles.map((c) => c.high),
    peakPriceUsd ?? 0,
    launchPriceUsd ?? 0,
  );
  const priceSpan = maxPrice - minPrice || maxPrice * 0.1 || 1;
  const maxVol = Math.max(...candles.map((c) => c.volumeUsd), 1);

  const priceToY = (p: number) =>
    padTop + priceH - ((p - minPrice) / priceSpan) * priceH;

  const linePoints = candles
    .map((c, idx) => {
      const x =
        candles.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (candles.length - 1)) * plotW;
      const y = priceToY(c.close);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const areaPoints =
    candles.length > 1
      ? `${padLeft},${padTop + priceH} ${linePoints} ${padLeft + plotW},${padTop + priceH}`
      : "";

  const slotW = candles.length > 0 ? plotW / candles.length : plotW;
  const volBarW = Math.max(2, Math.min(18, slotW * 0.7));

  return (
    <div className="rounded-xl border border-border-hairline bg-bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-3 border-b border-border-hairline pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-text-primary">
            Price &amp; Volume History (OHLCV)
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Real CoinGecko / GeckoTerminal pool candles ({candles.length}{" "}
            {timeframe === "day" ? "daily" : "hourly"} bars).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {athDrawdownPct !== null ? (
            <span className="font-numeric rounded border border-status-dead/30 bg-status-dead/10 px-2 py-0.5 text-xs font-medium text-status-dead">
              ATH Drawdown: {formatPct(athDrawdownPct)}
            </span>
          ) : null}

          {hasDaily && hasHourly ? (
            <div className="inline-flex rounded-md border border-border-hairline bg-bg-elevated/60 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setTimeframe("day");
                  setHoverIdx(null);
                }}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  timeframe === "day"
                    ? "bg-bg-surface text-text-primary"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                1D
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimeframe("hour");
                  setHoverIdx(null);
                }}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  timeframe === "hour"
                    ? "bg-bg-surface text-text-primary"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                1H
              </button>
            </div>
          ) : (
            <span className="rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 font-mono text-[10px] uppercase text-text-muted">
              {timeframe === "day" ? "1D Candles" : "1H Candles"}
            </span>
          )}
        </div>
      </div>

      {/* Inspected candle readout */}
      {activeCandle ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-md border border-border-hairline bg-bg-elevated/50 px-3 py-2 text-xs">
          <span className="font-mono text-text-secondary">
            {formatDateUtc(
              new Date(activeCandle.timestampSec * 1000).toISOString(),
              { includeTime: timeframe === "hour" },
            )}
          </span>
          <span className="font-numeric text-text-muted">
            O{" "}
            <strong className="text-text-primary">
              {formatPriceUsd(activeCandle.open)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            H{" "}
            <strong className="text-text-primary">
              {formatPriceUsd(activeCandle.high)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            L{" "}
            <strong className="text-text-primary">
              {formatPriceUsd(activeCandle.low)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            C{" "}
            <strong className="text-status-surviving">
              {formatPriceUsd(activeCandle.close)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            Vol{" "}
            <strong className="text-text-primary">
              {formatUsd(activeCandle.volumeUsd)}
            </strong>
          </span>
        </div>
      ) : null}

      <div className="mt-3 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[540px] select-none"
          role="img"
          aria-label="Token OHLCV price and volume chart"
        >
          <defs>
            <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Price gridlines */}
          {[0, 0.5, 1].map((t, i) => {
            const p = minPrice + t * priceSpan;
            const y = padTop + priceH - t * priceH;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="#1e2633"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-[#64748b] font-mono text-[9px]"
                >
                  {formatPriceUsd(p)}
                </text>
              </g>
            );
          })}

          {/* Launch price reference line */}
          {launchPriceUsd !== null &&
          launchPriceUsd >= minPrice &&
          launchPriceUsd <= maxPrice ? (
            <g>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={priceToY(launchPriceUsd)}
                y2={priceToY(launchPriceUsd)}
                stroke="#f59e0b"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <text
                x={width - padRight - 4}
                y={priceToY(launchPriceUsd) - 4}
                textAnchor="end"
                className="fill-[#f59e0b] font-mono text-[9px]"
              >
                Launch {formatPriceUsd(launchPriceUsd)}
              </text>
            </g>
          ) : null}

          {/* Peak price reference line */}
          {peakPriceUsd !== null &&
          peakPriceUsd >= minPrice &&
          peakPriceUsd <= maxPrice ? (
            <g>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={priceToY(peakPriceUsd)}
                y2={priceToY(peakPriceUsd)}
                stroke="#10b981"
                strokeWidth="1"
                strokeDasharray="2 4"
              />
              <text
                x={padLeft + 4}
                y={priceToY(peakPriceUsd) + 11}
                textAnchor="start"
                className="fill-[#10b981] font-mono text-[9px]"
              >
                Peak {formatPriceUsd(peakPriceUsd)}
              </text>
            </g>
          ) : null}

          {areaPoints ? (
            <polygon points={areaPoints} fill="url(#priceAreaGrad)" />
          ) : null}
          {linePoints ? (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={linePoints}
            />
          ) : null}

          {/* Volume bars */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={volTop + volH}
            y2={volTop + volH}
            stroke="#1e2633"
          />
          {candles.map((c, idx) => {
            const x =
              candles.length === 1
                ? padLeft + plotW / 2 - volBarW / 2
                : padLeft + (idx / (candles.length - 1)) * plotW - volBarW / 2;
            const barH = Math.max(1.5, (c.volumeUsd / maxVol) * volH);
            const isUp = c.close >= c.open;
            const isHovered = idx === hoverIdx;
            return (
              <g key={c.timestampSec}>
                <rect
                  x={Math.max(padLeft, Math.min(width - padRight - volBarW, x))}
                  y={volTop + volH - barH}
                  width={volBarW}
                  height={barH}
                  fill={isUp ? "#10b981" : "#f43f5e"}
                  opacity={isHovered ? 0.95 : 0.45}
                />
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={priceH + 18 + volH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            );
          })}

          {/* Hover vertical crosshair */}
          {hoverIdx !== null && candles[hoverIdx] ? (
            <line
              x1={
                candles.length === 1
                  ? padLeft + plotW / 2
                  : padLeft + (hoverIdx / (candles.length - 1)) * plotW
              }
              x2={
                candles.length === 1
                  ? padLeft + plotW / 2
                  : padLeft + (hoverIdx / (candles.length - 1)) * plotW
              }
              y1={padTop}
              y2={volTop + volH}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 3"
              pointerEvents="none"
            />
          ) : null}

          {/* X-axis start/end dates */}
          <text
            x={padLeft}
            y={height - 6}
            textAnchor="start"
            className="fill-[#64748b] font-mono text-[9px]"
          >
            {formatDateUtc(
              new Date(candles[0].timestampSec * 1000).toISOString(),
            )}
          </text>
          <text
            x={width - padRight}
            y={height - 6}
            textAnchor="end"
            className="fill-[#64748b] font-mono text-[9px]"
          >
            {formatDateUtc(
              new Date(
                candles[candles.length - 1].timestampSec * 1000,
              ).toISOString(),
            )}
          </text>
        </svg>
      </div>
    </div>
  );
}
