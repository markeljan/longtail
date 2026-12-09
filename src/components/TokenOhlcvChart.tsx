"use client";

import { Activity, ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";
import type { OhlcvCandle, TradeChartMarker } from "@/lib/contracts";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";
import {
  drawdownBadgeClass,
  formatDateUtc,
  formatPct,
  formatPriceUsd,
  formatUsd,
  shortAddress,
} from "./Formatters";

/** Below this many candles the chart says there is too little history to read. */
const MIN_CANDLES_FOR_TREND = 3;

interface TokenOhlcvChartProps {
  dailyOhlcv: OhlcvCandle[];
  hourlyOhlcv: OhlcvCandle[];
  launchPriceUsd: number | null;
  peakPriceUsd: number | null;
  athDrawdownPct: number | null;
  markers?: TradeChartMarker[];
  avgBuyPriceUsd?: number | null;
  avgSellPriceUsd?: number | null;
  title?: string;
  subtitle?: string;
  defaultTimeframe?: "day" | "hour";
  compact?: boolean;
}

export function TokenOhlcvChart({
  dailyOhlcv,
  hourlyOhlcv,
  launchPriceUsd,
  peakPriceUsd,
  athDrawdownPct,
  markers = [],
  avgBuyPriceUsd = null,
  avgSellPriceUsd = null,
  title = "Price & Volume",
  subtitle,
  defaultTimeframe,
  compact = false,
}: TokenOhlcvChartProps) {
  const hasDaily = dailyOhlcv.length > 0;
  const hasHourly = hourlyOhlcv.length > 0;
  const initialTf: "day" | "hour" =
    defaultTimeframe === "hour" && hasHourly
      ? "hour"
      : defaultTimeframe === "day" && hasDaily
        ? "day"
        : hasHourly && !hasDaily
          ? "hour"
          : hasDaily
            ? "day"
            : "hour";

  const [timeframe, setTimeframe] = useState<"day" | "hour">(initialTf);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [hoveredMarkerTx, setHoveredMarkerTx] = useState<string | null>(null);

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
    resolvedIdx !== null ? (candles[resolvedIdx] ?? null) : null;

  const sortedMarkers = useMemo(() => {
    return [...markers].sort((a, b) => a.timestampSec - b.timestampSec);
  }, [markers]);

  const activeMarker = useMemo(() => {
    if (sortedMarkers.length === 0) return null;
    if (hoveredMarkerTx) {
      const found = sortedMarkers.find((m) => m.txHash === hoveredMarkerTx);
      if (found) return found;
    }
    if (activeCandle && candles.length > 0) {
      const idx = resolvedIdx ?? 0;
      const prevTs = idx > 0 ? candles[idx - 1].timestampSec : activeCandle.timestampSec;
      const nextTs =
        idx < candles.length - 1
          ? candles[idx + 1].timestampSec
          : activeCandle.timestampSec + (timeframe === "hour" ? 3600 : 86400);
      const lo = Math.min(prevTs, activeCandle.timestampSec);
      const hi = Math.max(nextTs, activeCandle.timestampSec);
      return (
        sortedMarkers.find(
          (m) => m.timestampSec >= lo && m.timestampSec <= hi,
        ) ?? null
      );
    }
    return null;
  }, [sortedMarkers, hoveredMarkerTx, activeCandle, candles, resolvedIdx, timeframe]);

  if (!hasDaily && !hasHourly) {
    return (
      <section className="border border-border-strong bg-bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Activity
              className="h-4 w-4 text-accent-amber"
              aria-hidden="true"
            />
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              {title}
            </h2>
          </div>
          <span className="border border-border-strong bg-bg-recessed px-2.5 py-0.5 font-numeric text-[11px] uppercase text-text-muted">
            0 Candles Synced
          </span>
        </div>
        <div className="bg-bg-recessed px-5 py-8 text-center">
          <p className="text-sm font-semibold text-text-primary">
            OHLCV candles have not been synced for this pool yet
          </p>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-text-secondary">
            Historical pool OHLCV is fetched directly from CoinGecko &amp;
            GeckoTerminal. No synthetic price curve is rendered.
          </p>
        </div>
        <div className="border-t border-border-hairline bg-bg-recessed px-4 py-2">
          <CoinGeckoAttribution variant="compact" />
        </div>
      </section>
    );
  }

  const width = 760;
  const height = compact ? 256 : 316;
  const padLeft = 74;
  const padRight = 18;
  const padTop = 22;
  const priceH = compact ? 132 : 178;
  const volTop = padTop + priceH + 18;
  const volH = compact ? 42 : 56;
  const plotW = width - padLeft - padRight;

  const candidatePrices: number[] = [];
  for (const c of candles) {
    if (Number.isFinite(c.low) && c.low > 0) candidatePrices.push(c.low);
    if (Number.isFinite(c.high) && c.high > 0) candidatePrices.push(c.high);
  }
  if (launchPriceUsd !== null && launchPriceUsd > 0) {
    candidatePrices.push(launchPriceUsd);
  }
  if (peakPriceUsd !== null && peakPriceUsd > 0) {
    candidatePrices.push(peakPriceUsd);
  }
  if (avgBuyPriceUsd !== null && avgBuyPriceUsd > 0) {
    candidatePrices.push(avgBuyPriceUsd);
  }
  if (avgSellPriceUsd !== null && avgSellPriceUsd > 0) {
    candidatePrices.push(avgSellPriceUsd);
  }
  for (const m of sortedMarkers) {
    if (Number.isFinite(m.priceUsd) && m.priceUsd > 0) {
      candidatePrices.push(m.priceUsd);
    }
  }

  const rawMin = candidatePrices.length ? Math.min(...candidatePrices) : 0;
  const rawMax = candidatePrices.length ? Math.max(...candidatePrices) : 1;
  const rawSpan = rawMax - rawMin || rawMax * 0.1 || 1;
  const minPrice = Math.max(0, rawMin - rawSpan * 0.05);
  const maxPrice = rawMax + rawSpan * 0.05;
  const priceSpan = maxPrice - minPrice || 1;
  const maxVol = Math.max(...candles.map((c) => c.volumeUsd), 1);

  const priceToY = (p: number) =>
    padTop + priceH - ((p - minPrice) / priceSpan) * priceH;

  const slotW = candles.length > 0 ? plotW / candles.length : plotW;
  const indexToCenterX = (idx: number) => padLeft + idx * slotW + slotW / 2;
  const candleBodyW = Math.max(2.5, Math.min(14, slotW * 0.64));
  const volBarW = Math.max(2, Math.min(16, slotW * 0.72));

  // Find candle index closest to ATH peak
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

  function findMarkerPosition(marker: TradeChartMarker): {
    x: number;
    y: number;
    candleIdx: number;
  } {
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < candles.length; i++) {
      const diff = Math.abs(candles[i].timestampSec - marker.timestampSec);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    const clampedPrice = Math.min(
      maxPrice,
      Math.max(minPrice, marker.priceUsd > 0 ? marker.priceUsd : candles[bestIdx].close),
    );
    return {
      x: indexToCenterX(bestIdx),
      y: priceToY(clampedPrice),
      candleIdx: bestIdx,
    };
  }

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
      <div className="flex flex-col gap-3 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity
              className="h-4 w-4 shrink-0 text-accent-amber"
              aria-hidden="true"
            />
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              {title}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            {subtitle ??
              `Real CoinGecko / GeckoTerminal OHLCV candlesticks (${candles.length} ${timeframe === "day" ? "daily" : "hourly"} ${candles.length === 1 ? "candle" : "candles"}). Hover or use arrow keys to inspect.`}
          </p>
          {candles.length < MIN_CANDLES_FOR_TREND && (
            <p className="mt-1 text-xs text-accent-amber">
              Only {candles.length}{" "}
              {timeframe === "day" ? "daily" : "hourly"}{" "}
              {candles.length === 1 ? "candle" : "candles"} so far: limited
              history for trend or drawdown inspection.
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
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 border-b border-border-hairline bg-bg-recessed px-4 py-2 text-xs sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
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
              <strong
                className={
                  activeCandle.close >= activeCandle.open
                    ? "text-status-thriving"
                    : "text-status-dead"
                }
              >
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

          {activeMarker ? (
            <div className="flex flex-wrap items-center gap-2 font-numeric text-[11px]">
              <span
                className={
                  activeMarker.kind === "buy"
                    ? "font-semibold text-status-thriving"
                    : "font-semibold text-status-dead"
                }
              >
                {activeMarker.kind === "buy" ? "BUY ▲" : "SELL ▼"}{" "}
                {formatUsd(activeMarker.volumeUsd)} @{" "}
                {formatPriceUsd(activeMarker.priceUsd)}
              </span>
              <a
                href={`https://solscan.io/tx/${activeMarker.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent-amber hover:underline"
              >
                <span>{shortAddress(activeMarker.txHash, 4, 4)}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className={compact ? "p-3 sm:p-4" : "p-4 sm:p-5"}>
        <div className="w-full overflow-x-auto bg-bg-recessed border border-border-hairline p-2">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-[480px] select-none focus:outline-none"
            role="img"
            tabIndex={0}
            aria-label="Interactive Solana pool OHLCV candlestick and volume chart"
            onKeyDown={handleKeyDown}
            onMouseLeave={() => {
              setActiveIdx(null);
              setHoveredMarkerTx(null);
            }}
          >
            {/* Horizontal gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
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
                  {i === 0 || i === 2 || i === 4 ? (
                    <text
                      x={padLeft - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-[#828d79] font-mono text-[9px]"
                    >
                      {formatPriceUsd(p)}
                    </text>
                  ) : null}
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
                  strokeWidth="1.1"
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

            {/* ATH Peak dashed line (#4aba6a) */}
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
                  cx={indexToCenterX(athIdx)}
                  cy={priceToY(
                    Math.min(maxPrice, Math.max(minPrice, athMarkerPrice)),
                  )}
                  r="3.5"
                  fill="#4aba6a"
                  stroke="#111410"
                  strokeWidth="1.5"
                />
                <text
                  x={padLeft + 4}
                  y={Math.max(padTop + 10, priceToY(peakPriceUsd) + 10)}
                  textAnchor="start"
                  className="fill-[#4aba6a] font-mono text-[9px]"
                >
                  ATH {formatPriceUsd(peakPriceUsd)}
                </text>
              </g>
            ) : null}

            {/* Wallet Avg Buy dashed reference line */}
            {avgBuyPriceUsd !== null &&
            avgBuyPriceUsd > 0 &&
            avgBuyPriceUsd >= minPrice &&
            avgBuyPriceUsd <= maxPrice ? (
              <g>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={priceToY(avgBuyPriceUsd)}
                  y2={priceToY(avgBuyPriceUsd)}
                  stroke="#4aba6a"
                  strokeWidth="1.2"
                  strokeDasharray="6 3"
                />
                <text
                  x={padLeft + 4}
                  y={Math.max(padTop + 10, priceToY(avgBuyPriceUsd) - 4)}
                  textAnchor="start"
                  className="fill-[#4aba6a] font-mono text-[9px]"
                >
                  AVG BUY {formatPriceUsd(avgBuyPriceUsd)}
                </text>
              </g>
            ) : null}

            {/* Wallet Avg Sell dashed reference line */}
            {avgSellPriceUsd !== null &&
            avgSellPriceUsd > 0 &&
            avgSellPriceUsd >= minPrice &&
            avgSellPriceUsd <= maxPrice ? (
              <g>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={priceToY(avgSellPriceUsd)}
                  y2={priceToY(avgSellPriceUsd)}
                  stroke="#e0483e"
                  strokeWidth="1.2"
                  strokeDasharray="6 3"
                />
                <text
                  x={width - padRight - 4}
                  y={Math.min(padTop + priceH - 4, priceToY(avgSellPriceUsd) + 11)}
                  textAnchor="end"
                  className="fill-[#e0483e] font-mono text-[9px]"
                >
                  AVG SELL {formatPriceUsd(avgSellPriceUsd)}
                </text>
              </g>
            ) : null}

            {/* OHLCV Candlesticks + Volume Histogram */}
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={volTop + volH}
              y2={volTop + volH}
              stroke="#2a3326"
            />

            {candles.map((c, idx) => {
              const cx = indexToCenterX(idx);
              const isUp = c.close >= c.open;
              const candleColor = isUp ? "#4aba6a" : "#e0483e";
              const isActive = idx === resolvedIdx;

              const yHigh = priceToY(c.high);
              const yLow = priceToY(c.low);
              const yOpen = priceToY(c.open);
              const yClose = priceToY(c.close);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
              const bodyX = cx - candleBodyW / 2;

              const barX = Math.max(
                padLeft,
                Math.min(width - padRight - volBarW, cx - volBarW / 2),
              );
              const barH = Math.max(1.5, (c.volumeUsd / maxVol) * volH);

              return (
                <g key={c.timestampSec}>
                  {/* Active candle column tint */}
                  {isActive ? (
                    <rect
                      x={padLeft + idx * slotW}
                      y={padTop}
                      width={slotW}
                      height={priceH + 18 + volH}
                      fill="#1f261c"
                      opacity="0.55"
                    />
                  ) : null}

                  {/* Candle Wick */}
                  <line
                    x1={cx}
                    x2={cx}
                    y1={yHigh}
                    y2={yLow}
                    stroke={isActive ? "#ece8dc" : candleColor}
                    strokeWidth={isActive ? "1.6" : "1.2"}
                  />

                  {/* Candle Body */}
                  <rect
                    x={bodyX}
                    y={bodyTop}
                    width={candleBodyW}
                    height={bodyH}
                    fill={isUp ? "#0d100c" : candleColor}
                    stroke={isActive ? "#e8a828" : candleColor}
                    strokeWidth={isActive ? "1.6" : "1.25"}
                  />

                  {/* Volume Histogram Bar */}
                  <rect
                    x={barX}
                    y={volTop + volH - barH}
                    width={volBarW}
                    height={barH}
                    fill={candleColor}
                    opacity={isActive ? 0.95 : 0.48}
                  />

                  {/* Interactive Hover Hit Target */}
                  <rect
                    x={padLeft + idx * slotW}
                    y={padTop}
                    width={slotW}
                    height={priceH + 18 + volH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => {
                      setActiveIdx(idx);
                      setHoveredMarkerTx(null);
                    }}
                    onClick={() => setActiveIdx(idx)}
                  />
                </g>
              );
            })}

            {/* Trade Execution Markers (BUY ▲ / SELL ▼) */}
            {sortedMarkers.map((marker) => {
              const pos = findMarkerPosition(marker);
              const isBuy = marker.kind === "buy";
              const isSelected = hoveredMarkerTx === marker.txHash;
              const fill = marker.isRival
                ? "#e8a828"
                : isBuy
                  ? "#4aba6a"
                  : "#e0483e";
              const points = isBuy
                ? `${pos.x},${pos.y - 7} ${pos.x - 5.5},${pos.y + 4} ${pos.x + 5.5},${pos.y + 4}`
                : `${pos.x},${pos.y + 7} ${pos.x - 5.5},${pos.y - 4} ${pos.x + 5.5},${pos.y - 4}`;

              return (
                <g
                  key={`${marker.txHash}-${marker.timestampSec}-${marker.kind}`}
                  className="cursor-pointer"
                  onMouseEnter={() => {
                    setActiveIdx(pos.candleIdx);
                    setHoveredMarkerTx(marker.txHash);
                  }}
                  onClick={() => {
                    setActiveIdx(pos.candleIdx);
                    setHoveredMarkerTx(marker.txHash);
                  }}
                >
                  <polygon
                    points={points}
                    fill={fill}
                    stroke={isSelected ? "#ece8dc" : "#0d100c"}
                    strokeWidth={isSelected ? "1.8" : "1.2"}
                  />
                </g>
              );
            })}

            {/* Active candle crosshair */}
            {resolvedIdx !== null && candles[resolvedIdx] ? (
              <g pointerEvents="none">
                <line
                  x1={indexToCenterX(resolvedIdx)}
                  x2={indexToCenterX(resolvedIdx)}
                  y1={padTop}
                  y2={volTop + volH}
                  stroke="#a7b19e"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={priceToY(candles[resolvedIdx].close)}
                  y2={priceToY(candles[resolvedIdx].close)}
                  stroke="#a7b19e"
                  strokeWidth="0.75"
                  strokeDasharray="2 4"
                  opacity="0.65"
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
                { includeTime: timeframe === "hour" },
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
                { includeTime: timeframe === "hour" },
              )}
            </text>
          </svg>
        </div>

        {/* Execution markers strip with clickable Solscan tx links */}
        {sortedMarkers.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border border-border-hairline bg-bg-recessed px-3 py-2">
            <span className="mr-1 font-numeric text-[10px] uppercase tracking-wider text-text-muted">
              Executions ({sortedMarkers.length}):
            </span>
            {sortedMarkers.slice(0, 8).map((m) => (
              <a
                key={`${m.txHash}-${m.kind}`}
                href={`https://solscan.io/tx/${m.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => setHoveredMarkerTx(m.txHash)}
                className={`inline-flex items-center gap-1 border px-2 py-0.5 font-numeric text-[11px] transition-colors ${
                  m.kind === "buy"
                    ? "border-status-thriving/50 bg-bg-surface text-status-thriving hover:border-status-thriving"
                    : "border-status-dead/50 bg-bg-surface text-status-dead hover:border-status-dead"
                }`}
              >
                <span>{m.kind === "buy" ? "BUY ▲" : "SELL ▼"}</span>
                <span>{formatUsd(m.volumeUsd)}</span>
                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
              </a>
            ))}
          </div>
        ) : null}

        {/* Legend + CoinGecko Attribution */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2.5 font-numeric text-[11px] text-text-muted">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-status-thriving">
              <span className="inline-block h-2.5 w-2 border border-status-thriving bg-bg-recessed" />
              <span>Up Candle</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-status-dead">
              <span className="inline-block h-2.5 w-2 bg-status-dead" />
              <span>Down Candle</span>
            </span>
            {launchPriceUsd !== null ? (
              <span className="inline-flex items-center gap-1.5 text-accent-amber">
                <span className="inline-block h-0.5 w-3 border-t border-dashed border-accent-amber" />
                <span>Launch</span>
              </span>
            ) : null}
            {avgBuyPriceUsd !== null && avgBuyPriceUsd > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-status-thriving">
                <span className="inline-block h-0.5 w-3 border-t border-dashed border-status-thriving" />
                <span>Avg Buy</span>
              </span>
            ) : null}
            {avgSellPriceUsd !== null && avgSellPriceUsd > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-status-dead">
                <span className="inline-block h-0.5 w-3 border-t border-dashed border-status-dead" />
                <span>Avg Sell</span>
              </span>
            ) : null}
          </div>
          <CoinGeckoAttribution variant="compact" />
        </div>
      </div>
    </section>
  );
}
