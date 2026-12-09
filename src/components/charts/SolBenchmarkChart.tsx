"use client";

import { TrendingUp } from "lucide-react";
import { useMemo } from "react";
import type { SolMarketChart } from "@/lib/contracts";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import { formatPct } from "../Formatters";
import { preciseUsd, TelemetryArea } from "./ProPriceChart";

export function SolBenchmarkChart({
  solChart,
  solPriceUsd,
  walletReturnPct = null,
  periodLabel = "Period",
}: {
  solChart: SolMarketChart | null;
  solPriceUsd?: number | null;
  walletReturnPct?: number | null;
  periodLabel?: string;
}) {
  const series = useMemo(
    () =>
      (solChart?.points ?? []).map(({ timestampMs, priceUsd }) => ({
        time: Math.floor(timestampMs / 1000),
        value: priceUsd,
      })),
    [solChart],
  );
  const returns: Array<[string, number | null | undefined]> = [
    ["24h SOL", solChart?.returnPct24h],
    ["7d SOL", solChart?.returnPct7d],
    ["30d SOL", solChart?.returnPct30d],
  ];
  if (walletReturnPct != null)
    returns.push([`${periodLabel} wallet`, walletReturnPct]);
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0b111b]">
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <TrendingUp className="shrink-0 text-cyan-300" size={17} />
          SOL Macro Benchmark
        </h3>
        {solPriceUsd != null && (
          <span className="font-numeric text-xs text-cyan-200">
            SOL {preciseUsd(solPriceUsd)}
          </span>
        )}
      </header>
      {series.length > 0 ? (
        <>
          <dl className="grid grid-cols-2 gap-3 px-4 pb-3 sm:grid-cols-4">
            {returns.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="break-words text-xs text-slate-400">{label}</dt>
                <dd className="mt-0.5 font-numeric text-sm text-cyan-200">
                  {formatPct(value, { signed: true })}
                </dd>
              </div>
            ))}
          </dl>
          <TelemetryArea
            points={series}
            label="SOL market price over time"
            color="#22d3ee"
            format={preciseUsd}
          />
        </>
      ) : (
        <p className="bg-[#070a10] p-5 text-sm text-slate-400">
          CoinGecko SOL benchmark history is unavailable.
        </p>
      )}
      <CoinGeckoAttribution variant="card" />
    </section>
  );
}
