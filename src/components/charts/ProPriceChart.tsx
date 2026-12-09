"use client";

import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineStyle,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import type { OhlcvCandle, TradeChartMarker } from "@/lib/contracts";
import { formatUsd } from "../Formatters";

const GREEN = "#22c55e";
const RED = "#ef4444";
const EMPTY: TradeChartMarker[] = [];
const control =
  "rounded-md border px-2.5 py-1 font-numeric text-xs aria-pressed:border-emerald-500/60 aria-pressed:bg-emerald-950 aria-pressed:text-emerald-300";

export function preciseUsd(price: number | null | undefined) {
  if (price == null || !Number.isFinite(price)) return "—";
  if (price === 0) return "$0";
  const magnitude = Math.abs(price);
  const prefix = price < 0 ? "−$" : "$";
  if (magnitude < 1e-12) return prefix + magnitude.toExponential(3);
  if (magnitude < 0.01) {
    const decimals = Math.min(15, 3 - Math.floor(Math.log10(magnitude)));
    return prefix + magnitude.toFixed(decimals).replace(/0+$/, "");
  }
  return (
    prefix + magnitude.toLocaleString("en-US", { maximumFractionDigits: 4 })
  );
}

function mountTelemetryChart(
  host: HTMLDivElement,
  height: number,
  intraday: boolean,
) {
  const chart = createChart(host, {
    width: Math.max(1, host.clientWidth),
    height,
    layout: {
      background: { type: ColorType.Solid, color: "#070a10" },
      textColor: "#a7b4c9",
      fontFamily: "ui-monospace, monospace",
      fontSize: 11,
    },
    grid: { vertLines: { color: "#1a2232" }, horzLines: { color: "#1a2232" } },
    rightPriceScale: {
      borderColor: "#263349",
      scaleMargins: { top: 0.16, bottom: 0.24 },
    },
    timeScale: {
      borderColor: "#263349",
      timeVisible: intraday,
      secondsVisible: false,
    },
    handleScroll: { vertTouchDrag: false, mouseWheel: false },
    handleScale: { mouseWheel: false },
  });
  const observer = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width > 0)
      chart.resize(Math.floor(entry.contentRect.width), height);
  });
  observer.observe(host);
  return {
    chart,
    dispose() {
      observer.disconnect();
      chart.remove();
    },
  };
}

function chartData<T>(points: T[], timestamp: (point: T) => number) {
  const byTime = new Map<number, T>();
  for (const point of points) {
    const time = timestamp(point);
    if (Number.isFinite(time)) byTime.set(time, point);
  }
  return [...byTime.entries()].sort(([a], [b]) => a - b);
}

function snapMarkers(
  candles: OhlcvCandle[],
  markers: TradeChartMarker[],
  interval: number,
) {
  if (!candles.length) return [];
  const first = candles[0].timestampSec;
  const last = candles[candles.length - 1].timestampSec;
  const result: SeriesMarker<Time>[] = [];
  for (const marker of markers) {
    if (
      !Number.isFinite(marker.timestampSec) ||
      marker.timestampSec < first - interval / 2 ||
      marker.timestampSec >= last + interval
    )
      continue;
    const closest = candles.reduce((best, candle) =>
      Math.abs(candle.timestampSec - marker.timestampSec) <
      Math.abs(best.timestampSec - marker.timestampSec)
        ? candle
        : best,
    );
    const buy = marker.kind === "buy";
    result.push({
      time: closest.timestampSec as UTCTimestamp,
      position: buy ? "belowBar" : "aboveBar",
      shape: buy ? "arrowUp" : "arrowDown",
      color: marker.isRival ? "#fbbf24" : buy ? GREEN : RED,
      text: `${marker.isRival ? "RIVAL " : ""}${buy ? "BUY ▲" : "SELL ▼"}`,
      id: marker.txHash,
    });
  }
  return result.sort((a, b) => Number(a.time) - Number(b.time));
}

export function ProPriceChart({
  dailyOhlcv,
  hourlyOhlcv,
  markers = EMPTY,
  avgBuyPriceUsd,
  avgSellPriceUsd,
  title = "Price action",
  height = 330,
}: {
  dailyOhlcv: OhlcvCandle[];
  hourlyOhlcv: OhlcvCandle[];
  markers?: TradeChartMarker[];
  avgBuyPriceUsd?: number | null;
  avgSellPriceUsd?: number | null;
  title?: string;
  height?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const overlays = useRef<{
    series: ISeriesApi<"Candlestick"> | ISeriesApi<"Area">;
    plugin: ISeriesMarkersPluginApi<Time>;
  } | null>(null);
  const [mode, setMode] = useState<"candles" | "area">("candles");
  const [preferred, setPreferred] = useState<"hour" | "day">("hour");
  const hasBoth = hourlyOhlcv.length > 0 && dailyOhlcv.length > 0;
  const timeframe = hasBoth
    ? preferred
    : hourlyOhlcv.length > 0
      ? "hour"
      : "day";
  const source = timeframe === "hour" ? hourlyOhlcv : dailyOhlcv;
  const candles = useMemo(
    () =>
      chartData(
        source.filter(({ open, high, low, close }) =>
          [open, high, low, close].every(Number.isFinite),
        ),
        (candle) => candle.timestampSec,
      ).map(([, candle]) => candle),
    [source],
  );
  const snapped = useMemo(
    () => snapMarkers(candles, markers, timeframe === "hour" ? 3600 : 86400),
    [candles, markers, timeframe],
  );

  useEffect(() => {
    if (!host.current || candles.length === 0) return;
    const { chart, dispose } = mountTelemetryChart(
      host.current,
      height,
      timeframe === "hour",
    );
    const smallest = candles.reduce(
      (min, candle) => (candle.low > 0 ? Math.min(min, candle.low) : min),
      Infinity,
    );
    const priceFormat = {
      type: "custom" as const,
      formatter: preciseUsd,
      minMove: Math.min(
        0.0001,
        Number.isFinite(smallest)
          ? 10 ** (Math.floor(Math.log10(smallest)) - 3)
          : 0.0001,
      ),
    };
    let series: ISeriesApi<"Candlestick"> | ISeriesApi<"Area">;
    if (mode === "candles") {
      series = chart.addSeries(CandlestickSeries, {
        upColor: GREEN,
        downColor: RED,
        wickUpColor: GREEN,
        wickDownColor: RED,
        borderVisible: false,
        priceFormat,
      });
      series.setData(
        candles.map(({ timestampSec, open, high, low, close }) => ({
          time: timestampSec as UTCTimestamp,
          open,
          high,
          low,
          close,
        })),
      );
    } else {
      series = chart.addSeries(AreaSeries, {
        lineColor: "#34d399",
        topColor: "#10b98155",
        bottomColor: "#10b98102",
        priceFormat,
      });
      series.setData(
        candles.map(({ timestampSec, close }) => ({
          time: timestampSec as UTCTimestamp,
          value: close,
        })),
      );
    }
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      priceLineVisible: false,
      lastValueVisible: false,
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    volume.setData(
      candles
        .filter((candle) => Number.isFinite(candle.volumeUsd))
        .map((candle) => ({
          time: candle.timestampSec as UTCTimestamp,
          value: candle.volumeUsd,
          color: candle.close >= candle.open ? "#22c55e55" : "#ef444455",
        })),
    );
    overlays.current = { series, plugin: createSeriesMarkers(series) };
    chart.timeScale().fitContent();
    return () => {
      overlays.current = null;
      dispose();
    };
  }, [candles, height, mode, timeframe]);

  useEffect(() => {
    const active = overlays.current;
    if (!active) return;
    active.plugin.setMarkers(snapped);
    const lines = [
      { price: avgBuyPriceUsd, title: "Avg Entry", color: GREEN },
      { price: avgSellPriceUsd, title: "Avg Exit", color: RED },
    ].flatMap(({ price, title, color }) =>
      price != null && Number.isFinite(price) && price > 0
        ? [
            active.series.createPriceLine({
              price,
              title,
              color,
              lineStyle: LineStyle.Dashed,
              lineWidth: 1,
              axisLabelVisible: true,
            }),
          ]
        : [],
    );
    return () => {
      if (overlays.current === active)
        lines.forEach((line) => active.series.removePriceLine(line));
    };
  }, [snapped, avgBuyPriceUsd, avgSellPriceUsd, mode, height]);

  const latest = candles.at(-1);
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-700/70 bg-[#070a10]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-3 sm:px-4">
        <div className="min-w-0">
          <h3 className="break-words text-sm font-semibold text-slate-100">
            {title}
          </h3>
          {latest && (
            <p className="mt-1 font-numeric text-[11px] text-slate-400">
              {preciseUsd(latest.close)} close · {formatUsd(latest.volumeUsd)}{" "}
              candle volume
            </p>
          )}
        </div>
        {latest && (
          <div className="flex flex-wrap items-center gap-2 text-slate-400">
            <div className="flex gap-1" role="group" aria-label="Chart style">
              <button
                type="button"
                className={control}
                aria-pressed={mode === "candles"}
                onClick={() => setMode("candles")}
              >
                Candles
              </button>
              <button
                type="button"
                className={control}
                aria-pressed={mode === "area"}
                onClick={() => setMode("area")}
              >
                Area
              </button>
            </div>
            <div
              className="flex gap-1"
              role="group"
              aria-label="Candle interval"
            >
              {(["hour", "day"] as const)
                .filter((value) => hasBoth || value === timeframe)
                .map((value) => (
                  <button
                    type="button"
                    key={value}
                    className={control}
                    aria-pressed={timeframe === value}
                    onClick={() => setPreferred(value)}
                  >
                    {value === "hour" ? "1H" : "1D"}
                  </button>
                ))}
            </div>
          </div>
        )}
      </header>
      {latest ? (
        <div
          ref={host}
          className="w-full min-w-0"
          style={{ height }}
          role="img"
          aria-label={`${title}, ${timeframe === "hour" ? "hourly" : "daily"} price and USD volume with ${snapped.length} executions in chart range`}
        />
      ) : (
        <p className="p-8 text-center text-sm text-slate-400">
          No CoinGecko pool candles are available.
        </p>
      )}
      {latest && markers.length > 0 && (
        <p className="border-t border-slate-800 px-4 py-2 text-xs text-slate-400">
          {snapped.length === 0
            ? "No reported fills fall within this candle window."
            : "Reported fills are placed on the nearest candle in range."}
        </p>
      )}
    </section>
  );
}

export function TelemetryArea({
  points,
  label,
  color,
  format,
  height = 190,
}: {
  points: { time: number; value: number }[];
  label: string;
  color: string;
  format: (value: number) => string;
  height?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const data = useMemo(
    () =>
      chartData(
        points.filter(({ value }) => Number.isFinite(value)),
        ({ time }) => time,
      ).map(([time, { value }]) => ({ time: time as UTCTimestamp, value })),
    [points],
  );
  useEffect(() => {
    if (!host.current || data.length === 0) return;
    const { chart, dispose } = mountTelemetryChart(host.current, height, false);
    chart
      .priceScale("right")
      .applyOptions({ scaleMargins: { top: 0.15, bottom: 0.13 } });
    const series = chart.addSeries(AreaSeries, {
      lineWidth: 2,
      lineColor: color,
      topColor: `${color}55`,
      bottomColor: `${color}05`,
      priceFormat: { type: "custom", formatter: format },
    });
    series.setData(data);
    chart.timeScale().fitContent();
    return dispose;
  }, [color, data, format, height]);
  return (
    <div
      ref={host}
      className="w-full min-w-0"
      style={{ height }}
      role="img"
      aria-label={label}
    />
  );
}
