"use client";

import { Activity } from "lucide-react";
import { useMemo, useState } from "react";
import type { OhlcvCandle } from "@/lib/contracts";
import {
  drawdownBadgeClass,
  formatDateUtc,
  formatPct,
  formatPriceUsd,
  formatUsd,
} from "./Formatters";

/** Below this many candles the chart says there is too little history to read. */
const MIN_CANDLES_FOR_TREND = 3;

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
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const candles = useMemo(() => {
    const raw = timeframe === "day" ? dailyOhlcv : hourlyOhlcv;
    return [...raw].sort((a, b) => a.timestampSec - b.timestampSec);
  }, [timeframe, dailyOhlcv, hourlyOhlcv]);

  const resolvedIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < candles.length
      ? activeIdx
      : candles.length > 0
        ? candles.length - 1
        : null;

  const activeCandle =
    resolvedIdx !== null ? candles[resolvedIdx] ?? null : null;

  if (!hasDaily && !hasHourly) {
    return (
      <section className="border border-border-strong bg-bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Activity
              className="h-4 w-4 text-accent-amber"
              aria-hidden="true"
            />
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              Price &amp; Volume
            </h2>
          </div>
          <span className="border border-border-strong bg-bg-recessed px-2.5 py-0.5 font-numeric text-[11px] uppercase text-text-muted">
            0 Candles Synced
          </span>
        </div>
        <div className="bg-bg-recessed px-5 py-10 text-center">
          <p className="text-sm font-semibold text-text-primary">
            OHLCV candles have not been synced for this pool yet
          </p>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-text-secondary">
            To respect public rate limits, OHLCV history is prioritized for top
            and featured pools or extended via a CoinGecko Analyst key. No
            synthetic price curve is rendered.
          </p>
        </div>
      </section>
    );
  }

  const width = 760;
  const height = 296;
  const padLeft = 72;
  const padRight = 18;
  const padTop = 22;
  const priceH = 166;
  const volTop = padTop + priceH + 20;
  const volH = 54;
  const plotW = width - padLeft - padRight;

  const minCandleLow = Math.min(...candles.map((c) => c.low));
  const maxCandleHigh = Math.max(...candles.map((c) => c.high));

  const minPrice =
    launchPriceUsd !== null && launchPriceUsd > 0
      ? Math.min(minCandleLow, launchPriceUsd)
      : minCandleLow;
  const maxPrice = Math.max(
    maxCandleHigh,
    peakPriceUsd ?? 0,
    launchPriceUsd ?? 0,
  );
  const priceSpan = maxPrice - minPrice || maxPrice * 0.1 || 1;
  const maxVol = Math.max(...candles.map((c) => c.volumeUsd), 1);

  const priceToY = (p: number) =>
    padTop + priceH - ((p - minPrice) / priceSpan) * priceH;

  const indexToX = (idx: number) =>
    candles.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (candles.length - 1)) * plotW;

  const linePoints = candles
    .map((c, idx) => `${indexToX(idx).toFixed(1)},${priceToY(c.close).toFixed(1)}`)
    .join(" ");

  const areaPoints =
    candles.length > 1
      ? `${padLeft},${padTop + priceH} ${linePoints} ${padLeft + plotW},${padTop + priceH}`
      : "";

  // Find candle index closest to ATH peak for the peak marker dot
  let athIdx = 0;
  let athHigh = -Infinity;
  candles.forEach((c, idx) => {
    if (c.high > athHigh) {
      athHigh = c.high;
      athIdx = idx;
    }
  });
  const athMarkerPrice =
    peakPriceUsd !== null && peakPriceUsd >= athHigh ? peakPriceUsd : athHigh;

  const slotW = candles.length > 0 ? plotW / candles.length : plotW;
  const volBarW = Math.max(2, Math.min(18, slotW * 0.72));

  function handleKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (candles.length === 0) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIdx((prev) => {
        const cur = prev ?? candles.length - 1;
        return Math.max(0, cur - 1);
      });
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIdx((prev) => {
        const cur = prev ?? candles.length - 1;
        return Math.min(candles.length - 1, cur + 1);
      });
    }
  }

  return (
    <section className="border border-border-strong bg-bg-surface">
      <div className="flex flex-col gap-3 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <Activity
              className="h-4 w-4 text-accent-amber"
              aria-hidden="true"
            />
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              Price &amp; Volume
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            Real CoinGecko / GeckoTerminal pool OHLCV ({candles.length}{" "}
            {timeframe === "day" ? "daily" : "hourly"}{" "}
            {candles.length === 1 ? "candle" : "candles"}). Hover or use arrow
            keys to inspect bars.
          </p>
          {candles.length < MIN_CANDLES_FOR_TREND && (
            <p className="mt-1 text-xs text-accent-amber">
              Only {candles.length}{" "}
              {timeframe === "day" ? "daily" : "hourly"}{" "}
              {candles.length === 1 ? "candle" : "candles"} so far: too little
              history to read a trend or a drawdown.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {athDrawdownPct !== null ? (
            <span
              className={`border px-2.5 py-1 font-numeric text-xs font-semibold ${drawdownBadgeClass(athDrawdownPct)}`}
            >
              ATH Drawdown {formatPct(athDrawdownPct)}
            </span>
          ) : null}

          {hasDaily && hasHourly ? (
            <div
              className="inline-flex border border-border-strong bg-bg-recessed p-0.5"
              role="group"
              aria-label="OHLCV timeframe toggle"
            >
              <button
                type="button"
                onClick={() => {
                  setTimeframe("day");
                  setActiveIdx(null);
                }}
                aria-pressed={timeframe === "day"}
                className={`px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                  timeframe === "day"
                    ? "bg-accent-amber text-bg-canvas"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                1D
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimeframe("hour");
                  setActiveIdx(null);
                }}
                aria-pressed={timeframe === "hour"}
                className={`px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                  timeframe === "hour"
                    ? "bg-accent-amber text-bg-canvas"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                1H
              </button>
            </div>
          ) : (
            <span className="border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px] uppercase text-text-secondary">
              {timeframe === "day" ? "1D Candles" : "1H Candles"}
            </span>
          )}
        </div>
      </div>

      {/* Candle Readout Strip */}
      {activeCandle ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-border-hairline bg-bg-recessed px-4 py-2 text-xs sm:px-6">
          <span className="font-numeric font-semibold text-accent-amber">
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
            <strong className="text-status-thriving">
              {formatPriceUsd(activeCandle.high)}
            </strong>
          </span>
          <span className="font-numeric text-text-muted">
            L{" "}
            <strong className="text-status-dead">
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

      <div className="p-4 sm:p-5">
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-[480px] select-none focus:outline-none"
            role="img"
            tabIndex={0}
            aria-label="Token OHLCV price and volume decay chart"
            onKeyDown={handleKeyDown}
            onMouseLeave={() => setActiveIdx(null)}
          >
            {/* Olive-iron horizontal gridlines */}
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
                    stroke="#2a3326"
                    strokeDasharray={i === 0 ? undefined : "3 3"}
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

            {/* Launch price dashed reference line (#e8a828) */}
            {launchPriceUsd !== null &&
            launchPriceUsd >= minPrice &&
            launchPriceUsd <= maxPrice ? (
              <g>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={priceToY(launchPriceUsd)}
                  y2={priceToY(launchPriceUsd)}
                  stroke="#e8a828"
                  strokeWidth="1.2"
                  strokeDasharray="5 4"
                />
                <text
                  x={width - padRight - 4}
                  y={Math.max(padTop + 10, priceToY(launchPriceUsd) - 4)}
                  textAnchor="end"
                  className="fill-[#e8a828] font-mono text-[9px]"
                >
                  LAUNCH {formatPriceUsd(launchPriceUsd)}
                </text>
              </g>
            ) : null}

            {/* ATH Peak reference line & marker (#4aba6a) */}
            {peakPriceUsd !== null &&
            peakPriceUsd >= minPrice &&
            peakPriceUsd <= maxPrice ? (
              <g>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={priceToY(peakPriceUsd)}
                  y2={priceToY(peakPriceUsd)}
                  stroke="#4aba6a"
                  strokeWidth="1"
                  strokeDasharray="2 4"
                />
                <circle
                  cx={indexToX(athIdx)}
                  cy={priceToY(
                    Math.min(maxPrice, Math.max(minPrice, athMarkerPrice)),
                  )}
                  r="4"
                  fill="#4aba6a"
                  stroke="#111410"
                  strokeWidth="1.5"
                />
                <text
                  x={padLeft + 4}
                  y={priceToY(peakPriceUsd) + 11}
                  textAnchor="start"
                  className="fill-[#4aba6a] font-mono text-[9px]"
                >
                  ATH PEAK {formatPriceUsd(peakPriceUsd)}
                </text>
              </g>
            ) : null}

            {/* Subtle flat area fill + close price curve */}
            {areaPoints ? (
              <polygon points={areaPoints} fill="#4a90b8" fillOpacity="0.11" />
            ) : null}
            {linePoints ? (
              <polyline
                fill="none"
                stroke="#4a90b8"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={linePoints}
              />
            ) : null}

            {/* Volume axis baseline & bars */}
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={volTop + volH}
              y2={volTop + volH}
              stroke="#2a3326"
            />
            {candles.map((c, idx) => {
              const cx = indexToX(idx);
              const barX = Math.max(
                padLeft,
                Math.min(width - padRight - volBarW, cx - volBarW / 2),
              );
              const barH = Math.max(1.5, (c.volumeUsd / maxVol) * volH);
              const isUp = c.close >= c.open;
              const isActive = idx === resolvedIdx;
              return (
                <g key={c.timestampSec}>
                  <rect
                    x={barX}
                    y={volTop + volH - barH}
                    width={volBarW}
                    height={barH}
                    fill={isUp ? "#4aba6a" : "#d13b30"}
                    opacity={isActive ? 0.95 : 0.5}
                  />
                  <rect
                    x={padLeft + idx * slotW}
                    y={padTop}
                    width={slotW}
                    height={priceH + 20 + volH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                  />
                </g>
              );
            })}

            {/* Active candle crosshair + close dot */}
            {resolvedIdx !== null && candles[resolvedIdx] ? (
              <g pointerEvents="none">
                <line
                  x1={indexToX(resolvedIdx)}
                  x2={indexToX(resolvedIdx)}
                  y1={padTop}
                  y2={volTop + volH}
                  stroke="#a7b19e"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={indexToX(resolvedIdx)}
                  cy={priceToY(candles[resolvedIdx].close)}
                  r="4"
                  fill="#e8a828"
                  stroke="#111410"
                  strokeWidth="1.5"
                />
              </g>
            ) : null}

            {/* X-axis start/end UTC timestamps */}
            <text
              x={padLeft}
              y={height - 6}
              textAnchor="start"
              className="fill-[#828d79] font-mono text-[9px]"
            >
              {formatDateUtc(
                new Date(candles[0].timestampSec * 1000).toISOString(),
              )}
            </text>
            <text
              x={width - padRight}
              y={height - 6}
              textAnchor="end"
              className="fill-[#828d79] font-mono text-[9px]"
            >
              {formatDateUtc(
                new Date(
                  candles[candles.length - 1].timestampSec * 1000,
                ).toISOString(),
              )}
            </text>
          </svg>
        </div>

        {/* Legend */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2.5 font-numeric text-[11px] text-text-muted">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-text-secondary">
              <span className="inline-block h-0.5 w-3 bg-status-surviving" />
              <span>Close Price</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-accent-amber">
              <span className="inline-block h-0.5 w-3 border-t border-dashed border-accent-amber" />
              <span>Launch Ref</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-status-thriving">
              <span className="inline-block h-2 w-2 bg-status-thriving" />
              <span>ATH Peak / Up Vol</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-status-dead">
              <span className="inline-block h-2 w-2 bg-status-dead" />
              <span>Down Vol</span>
            </span>
          </div>
          <span>UTC pool candle timestamps</span>
        </div>
      </div>
    </section>
  );
}
