"use client";

import Link from "next/link";
import { ArrowUpRight, Flag, Skull, Swords, Trophy } from "lucide-react";
import type {
  FeaturedTokenSpotlight,
  MarketWrappedData,
  OhlcvCandle,
} from "@/lib/contracts";
import type { TrenchToken, TrenchVerdict } from "@/lib/scoring/trench";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import {
  formatCount,
  formatPct,
  formatSymbol,
  formatUsd,
  sanitizeDisplayText,
} from "../Formatters";
import { ShareCardPreview } from "../ShareCardPreview";
import { TrenchAvatar } from "../SiteHeader";
import { TrenchMapVisualizer } from "../visualizer/TrenchMapVisualizer";

interface DuelSide {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  launchpadName: string;
  verdict: TrenchVerdict;
  verdictReason: string;
  mcapUsd: number | null;
  volume24hUsd: number | null;
  reserveUsd: number | null;
  athDrawdownPct: number | null;
  priceChange24hPct: number | null;
  candles: OhlcvCandle[];
}

function findTokenImage(data: MarketWrappedData, address: string): string | null {
  const hit =
    data.topTokensPreview.find((t) => t.tokenAddress === address) ??
    data.copycatSwarms.flatMap((s) => s.tokens ?? []).find((t) => t?.tokenAddress === address);
  return hit?.imageUrl ?? null;
}

function fromSpotlight(data: MarketWrappedData, s: FeaturedTokenSpotlight): DuelSide {
  return {
    address: s.tokenAddress,
    symbol: sanitizeDisplayText(s.symbol),
    name: sanitizeDisplayText(s.name),
    imageUrl: findTokenImage(data, s.tokenAddress),
    launchpadName: sanitizeDisplayText(s.launchpadName),
    verdict: s.verdict,
    verdictReason: sanitizeDisplayText(s.verdictReason),
    mcapUsd: s.fdvUsd,
    volume24hUsd: s.volume24hUsd,
    reserveUsd: s.reserveUsd,
    athDrawdownPct: s.athDrawdownPct,
    priceChange24hPct: s.priceChange24hPct,
    candles: s.ohlcv,
  };
}

function fromToken(t: TrenchToken): DuelSide {
  return {
    address: t.tokenAddress,
    symbol: sanitizeDisplayText(t.symbol),
    name: sanitizeDisplayText(t.name),
    imageUrl: t.imageUrl,
    launchpadName: sanitizeDisplayText(t.launchpadName),
    verdict: t.verdict,
    verdictReason: sanitizeDisplayText(t.verdictReason),
    mcapUsd: t.effectiveValuationUsd,
    volume24hUsd: t.volume24hUsd,
    reserveUsd: t.reserveUsd,
    athDrawdownPct: t.athDrawdownPct,
    priceChange24hPct: t.priceChange24hPct,
    candles: [],
  };
}

export function MarketWrappedView({ data }: { data: MarketWrappedData }) {
  const summary = data.periodTokenCount > 0 ? data.periodSummary : data.allTimeSummary;

  const survivor = data.featuredSurvivor
    ? fromSpotlight(data, data.featuredSurvivor)
    : summary.topSurvivor
      ? fromToken(summary.topSurvivor)
      : null;
  const casualty = data.featuredCasualty
    ? fromSpotlight(data, data.featuredCasualty)
    : summary.biggestRug
      ? fromToken(summary.biggestRug)
      : null;

  const territories = [...data.launchpadTrenchRows]
    .filter((row) => row.totalTokens > 0)
    .sort((a, b) => b.totalTokens - a.totalTokens)
    .slice(0, 6);
  const swarms = [...data.copycatSwarms].sort((a, b) => b.count - a.count).slice(0, 6);

  return (
    <div className="space-y-6">
      <h1 className="sr-only">
        Day in the Trenches — {data.periodWindowLabel}
      </h1>

      <TrenchMapVisualizer data={data} />

      {/* 1 · Spotlight duel */}
      <section aria-labelledby="duel-heading" className="space-y-3">
        <IntelHeading id="duel-heading" icon={Swords} label="Spotlight Duel" meta={summary.windowLabel} />
        <div className="relative grid gap-3 md:grid-cols-2">
          <DuelCard side={survivor} kind="survivor" />
          <DuelCard side={casualty} kind="casualty" />
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 hidden size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-bg-canvas font-display text-xs font-bold text-text-secondary md:flex"
          >
            VS
          </span>
        </div>
      </section>

      {/* 2 · Launchpad territory + clone swarms */}
      <section aria-labelledby="territory-heading" className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
        <div className="glass-panel min-w-0 rounded-2xl p-4">
          <IntelHeading
            id="territory-heading"
            icon={Flag}
            label="Launchpad Territory"
            meta="Survival rate"
          />
          {territories.length === 0 ? (
            <p className="mt-3 text-xs text-text-secondary">No launchpad telemetry synced for this window.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {territories.map((row) => (
                <li key={row.launchpadSlug}>
                  <Link
                    href={`/launchpad/${row.launchpadSlug}`}
                    className="group block rounded-lg px-1.5 py-1 hover:bg-white/[0.04]"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate font-semibold text-text-primary group-hover:text-accent-amber">
                        {sanitizeDisplayText(row.launchpadName)}
                      </span>
                      <span className="shrink-0 font-numeric text-[11px] text-text-secondary">
                        <span className="text-accent-emerald">{formatPct(row.survivalRatePct, { signed: false })}</span>
                        <span className="text-text-muted">
                          {" "}· {formatCount(row.totalTokens)} launches · {formatCount(row.rugsCount)} rugs
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <span
                        className="h-full bg-accent-emerald"
                        style={{ width: `${(row.survivorsCount / row.totalTokens) * 100}%` }}
                      />
                      <span
                        className="h-full bg-accent-amber"
                        style={{ width: `${(row.copycatsCount / row.totalTokens) * 100}%` }}
                      />
                      <span
                        className="h-full bg-accent-crimson"
                        style={{ width: `${(row.rugsCount / row.totalTokens) * 100}%` }}
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass-panel min-w-0 rounded-2xl p-4">
          <IntelHeading
            id="swarm-heading"
            icon={Skull}
            label="Clone Swarm Intercepts"
            meta={`${formatCount(summary.totalCloneSwarms)} swarms`}
          />
          {swarms.length === 0 ? (
            <p className="mt-3 text-xs text-text-secondary">No copycat swarms detected in this window.</p>
          ) : (
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {swarms.map((swarm) => {
                const lead = swarm.tokens?.find((t) => t?.tokenAddress);
                const body = (
                  <>
                    <div className="flex items-center gap-2">
                      <TrenchAvatar
                        src={lead?.imageUrl}
                        label={swarm.displaySymbol}
                        className="size-7"
                        textClassName="text-[9px]"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-bold text-text-primary">
                          {formatSymbol(swarm.displaySymbol)}{" "}
                          <span className="text-accent-amber">×{swarm.count}</span>
                        </div>
                        <div className="truncate text-[10px] text-text-muted">
                          {swarm.launchpadNames.map((n) => sanitizeDisplayText(n)).join(" · ")}
                        </div>
                      </div>
                    </div>
                    <div className="mt-1.5 flex justify-between font-numeric text-[10px]">
                      <span className="text-text-secondary">{formatUsd(swarm.totalVolume24hUsd)} vol</span>
                      <span>
                        <span className="text-accent-emerald">{swarm.survivorsCount}</span>
                        <span className="text-text-muted">/</span>
                        <span className="text-accent-crimson">{swarm.rugsCount}</span>
                      </span>
                    </div>
                  </>
                );
                return (
                  <li key={swarm.normalizedSymbol} className="min-w-0">
                    {lead ? (
                      <Link
                        href={`/token/${lead.tokenAddress}`}
                        prefetch={false}
                        className="block rounded-xl border border-accent-amber/20 bg-accent-amber/[0.04] p-2.5 transition-colors hover:border-accent-amber/50"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="rounded-xl border border-accent-amber/20 bg-accent-amber/[0.04] p-2.5">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* 3 · Share card + attribution */}
      <section aria-label="Share card" className="space-y-3">
        <ShareCardPreview
          title="Day in the Trenches Share Card"
          subtitle={data.periodWindowLabel}
          imagePath={
            data.selectedDay
              ? `/api/og/day/${data.selectedDay}`
              : "/api/og/wrapped/daily"
          }
          pagePath={
            data.selectedDay &&
            data.readyDays &&
            data.readyDays[data.readyDays.length - 1]?.date !== data.selectedDay
              ? `/day/${data.selectedDay}`
              : "/"
          }
          xShareText={summary.xRecapText}
        />
        <CoinGeckoAttribution variant="inline" className="rounded-xl border border-white/[0.06]" />
      </section>
    </div>
  );
}

function IntelHeading({
  id,
  icon: Icon,
  label,
  meta,
}: {
  id: string;
  icon: typeof Swords;
  label: string;
  meta?: string;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <h2
        id={id}
        className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-[0.14em] text-text-primary"
      >
        <Icon className="size-4 text-accent-amber" aria-hidden="true" />
        {label}
      </h2>
      {meta ? (
        <span className="min-w-0 truncate font-numeric text-[10px] uppercase tracking-wider text-text-muted">
          {meta}
        </span>
      ) : null}
    </div>
  );
}

function Sparkline({ candles, positive }: { candles: OhlcvCandle[]; positive: boolean }) {
  const sorted = [...candles].sort((a, b) => a.timestampSec - b.timestampSec);
  if (sorted.length < 2) {
    return (
      <div className="flex h-14 items-center justify-center rounded-lg border border-dashed border-white/10 font-numeric text-[10px] text-text-muted">
        Not enough candles synced
      </div>
    );
  }
  const closes = sorted.map((c) => c.close);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || 1;
  const points = closes
    .map((c, i) => `${((i / (closes.length - 1)) * 100).toFixed(2)},${(30 - ((c - min) / span) * 28).toFixed(2)}`)
    .join(" ");
  const stroke = positive ? "#2fe39a" : "#ff4d5e";
  const gradId = positive ? "spark-up" : "spark-down";
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-14 w-full" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,32 ${points} 100,32`} fill={`url(#${gradId})`} />
      <polyline
        points={points}
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DuelCard({ side, kind }: { side: DuelSide | null; kind: "survivor" | "casualty" }) {
  const isSurvivor = kind === "survivor";
  const tone = isSurvivor ? "text-accent-emerald" : "text-accent-crimson";
  const border = isSurvivor ? "border-accent-emerald/25" : "border-accent-crimson/25";
  const Icon = isSurvivor ? Trophy : Skull;

  if (!side) {
    return (
      <div className={`glass-panel rounded-2xl border ${border} p-4`}>
        <div className={`flex items-center gap-1.5 font-numeric text-[10px] uppercase tracking-[0.16em] ${tone}`}>
          <Icon className="size-3.5" aria-hidden="true" />
          {isSurvivor ? "Survivor" : "Casualty"}
        </div>
        <p className="mt-3 text-xs text-text-secondary">
          No qualifying {isSurvivor ? "survivor" : "casualty"} spotlight in this window yet.
        </p>
      </div>
    );
  }

  const metrics = [
    { label: "Mcap", value: formatUsd(side.mcapUsd) },
    { label: "24h Vol", value: formatUsd(side.volume24hUsd) },
    { label: "Liquidity", value: formatUsd(side.reserveUsd) },
    {
      label: isSurvivor ? "24h" : "From ATH",
      value: isSurvivor ? formatPct(side.priceChange24hPct, { signed: true }) : formatPct(side.athDrawdownPct),
    },
  ];

  return (
    <Link
      href={`/token/${side.address}`}
      prefetch={false}
      className={`glass-panel group block min-w-0 rounded-2xl border ${border} p-4 transition-colors ${
        isSurvivor ? "hover:border-accent-emerald/60" : "hover:border-accent-crimson/60"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`flex items-center gap-1.5 font-numeric text-[10px] uppercase tracking-[0.16em] ${tone}`}>
          <Icon className="size-3.5" aria-hidden="true" />
          {isSurvivor ? "Survivor" : "Casualty"}
        </span>
        <ArrowUpRight className="size-4 text-text-muted transition-colors group-hover:text-text-primary" aria-hidden="true" />
      </div>
      <div className="mt-2 flex min-w-0 items-center gap-3">
        <span className="relative shrink-0">
          <span className={`aura ${isSurvivor ? "aura-survivor" : "aura-rug"}`} />
          <TrenchAvatar src={side.imageUrl} label={side.symbol} className="size-12" textClassName="text-sm" />
        </span>
        <div className="min-w-0">
          <div className={`truncate font-display text-2xl font-bold leading-tight ${tone} ${isSurvivor ? "text-glow-emerald" : "text-glow-crimson"}`}>
            {formatSymbol(side.symbol)}
          </div>
          <div className="truncate text-[11px] text-text-muted">
            {side.name} · {side.launchpadName}
          </div>
        </div>
      </div>
      <div className="mt-3">
        <Sparkline candles={side.candles} positive={isSurvivor} />
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-1.5">
        {metrics.map((m) => (
          <div key={m.label} className="min-w-0 rounded-lg bg-black/30 px-1.5 py-1.5">
            <dt className="truncate font-numeric text-[9px] uppercase text-text-muted">{m.label}</dt>
            <dd className="truncate font-numeric text-xs font-semibold tabular-nums text-text-primary">{m.value}</dd>
          </div>
        ))}
      </dl>
      {side.verdictReason ? (
        <p className="mt-2.5 line-clamp-2 text-[11px] leading-snug text-text-secondary">{side.verdictReason}</p>
      ) : null}
    </Link>
  );
}
