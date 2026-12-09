"use client";

import { Users } from "lucide-react";
import { useMemo } from "react";
import type { HolderChartPoint } from "@/lib/contracts";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import { formatCount, formatPct, formatSymbol } from "../Formatters";
import { TelemetryArea } from "./ProPriceChart";

export function HoldersChart({
  points,
  title = "Holder Attrition & Growth Curve",
  symbol,
  compact = false,
}: {
  points: HolderChartPoint[];
  title?: string;
  symbol?: string;
  compact?: boolean;
}) {
  const series = useMemo(
    () =>
      [...points]
        .sort((a, b) => a.timestampSec - b.timestampSec)
        .map((point) => ({
          time: point.timestampSec,
          value: point.holdersCount,
        })),
    [points],
  );
  const first = series[0]?.value;
  const latest = series.at(-1)?.value;
  const peak =
    series.length > 0
      ? series.reduce((max, point) => Math.max(max, point.value), 0)
      : null;
  const change =
    latest != null && first > 0 ? (latest / first - 1) * 100 : null;

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0b111b]">
      <header className="flex flex-wrap items-center justify-between gap-2 p-4">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <Users className="shrink-0 text-emerald-300" size={17} />
          {title}
        </h3>
        {symbol && (
          <span className="break-all font-numeric text-xs text-slate-400">
            {formatSymbol(symbol)}
          </span>
        )}
      </header>
      {series.length > 0 ? (
        <>
          <dl className="grid grid-cols-3 gap-2 px-4 pb-3">
            {[
              ["Latest", formatCount(latest)],
              ["Peak", formatCount(peak)],
              ["Window change", formatPct(change, { signed: true })],
            ].map(([label, value]) => (
              <div className="min-w-0" key={label}>
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="mt-0.5 break-words font-numeric text-sm text-emerald-200">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <TelemetryArea
            points={series}
            label={title}
            color="#34d399"
            format={formatCount}
            height={compact ? 135 : 188}
          />
        </>
      ) : (
        <p className="bg-[#070a10] p-5 text-sm text-slate-400">
          CoinGecko holder history is unavailable for this token.
        </p>
      )}
      <CoinGeckoAttribution variant="card" />
    </section>
  );
}
