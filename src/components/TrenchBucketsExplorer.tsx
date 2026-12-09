"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import {
  VERDICT_META,
  type CopycatSwarm,
  type TrenchDaySummary,
  type TrenchToken,
  type TrenchVerdict,
} from "@/lib/scoring/trench";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";
import { formatPct, formatSymbol, formatUsd, shortAddress } from "./Formatters";

const verdictColors = {
  survivor: "text-status-thriving",
  rug: "text-status-dead",
  copycat: "text-accent-amber",
  dead: "text-text-secondary",
  zombie: "text-status-zombie",
};

export function VerdictBadge({
  verdict,
  label,
}: {
  verdict: TrenchVerdict;
  label?: string;
}) {
  return (
    <span
      className={`inline-flex w-fit shrink-0 border border-current px-2 py-0.5 font-numeric text-xs font-semibold tracking-wide ${verdictColors[verdict]}`}
    >
      {label ?? VERDICT_META[verdict].shortLabel}
    </span>
  );
}

export function TrenchStats({
  summary,
  showSample = true,
}: {
  summary: TrenchDaySummary;
  showSample?: boolean;
}) {
  const { counts } = summary;
  const stats = [
    ["Rugs", counts.rug, verdictColors.rug],
    ["Copycats", counts.copycat, verdictColors.copycat],
    ["Dead / Zombie", counts.dead + counts.zombie, verdictColors.dead],
    [
      `Survivors (${formatPct(summary.totalTokens ? summary.survivalRatePct : null)})`,
      counts.survivor,
      verdictColors.survivor,
    ],
  ] as const;
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline sm:grid-cols-4">
        {stats.map(([label, value, color]) => (
          <div
            key={label}
            className="flex min-w-0 flex-col-reverse gap-1 bg-bg-surface px-3 py-3 sm:px-4"
          >
            <dt className="break-words font-numeric text-xs uppercase tracking-wide text-text-secondary">
              {label}
            </dt>
            <dd className={`font-display text-3xl font-semibold ${color}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {showSample && summary.totalTokens > 0 && (
        <div className="space-y-0.5 text-xs leading-relaxed text-text-muted">
          <p>
            <span className="text-text-secondary">Sample:</span>{" "}
            {summary.sampleLabel}. Percentages are of these tracked launches.
          </p>
          <p>{summary.selectionNote}</p>
        </div>
      )}
    </div>
  );
}

export function SwarmDetails({ swarm }: { swarm: CopycatSwarm }) {
  return (
    <details className="min-w-0 border border-border-hairline bg-bg-surface">
      <summary className="cursor-pointer list-none p-4 hover:bg-bg-elevated">
        <span className="flex items-center justify-between gap-3">
          <strong className="break-all font-display text-xl">
            {formatSymbol(swarm.displaySymbol)}
          </strong>
          <span className="inline-flex items-center gap-1 font-numeric text-xs text-accent-amber">
            {swarm.tokens.filter((t) => t.isCopycat).length} clones{" "}
            <ChevronDown size={14} />
          </span>
        </span>
        <span className="mt-1 block text-xs text-text-secondary">
          {swarm.launchpadNames.join(" · ")} ·{" "}
          {formatUsd(swarm.totalVolume24hUsd)} volume
        </span>
      </summary>
      <ul className="divide-y divide-border-hairline border-t border-border-hairline px-4">
        {swarm.tokens.map((t) => (
          <li key={t.tokenAddress}>
            <Link
              href={`/token/${t.tokenAddress}`}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs hover:text-accent-amber"
            >
              <span>
                {t.launchpadName} · {shortAddress(t.tokenAddress)}
                {t.copyCluster?.isOriginal ? " · original" : ""}
              </span>
              <span className="font-numeric">
                {formatUsd(t.reserveUsd)} liq.
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

const tabs = ["Rugs", "Copycats", "Dead & Zombies", "Survivors"] as const;
type Bucket = (typeof tabs)[number];

export function TrenchBucketsExplorer({
  tokens,
  swarms,
  heading = "What Happened in the Trenches",
}: {
  tokens: TrenchToken[];
  swarms: CopycatSwarm[];
  heading?: string;
}) {
  const [tab, setTab] = useState<Bucket>("Rugs");
  const [expanded, setExpanded] = useState(false);
  const groups = {
    Rugs: tokens
      .filter((t) => t.verdict === "rug")
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd),
    "Dead & Zombies": tokens
      .filter((t) => t.verdict === "dead" || t.verdict === "zombie")
      .sort((a, b) => a.reserveUsd - b.reserveUsd),
    Survivors: tokens
      .filter((t) => t.verdict === "survivor")
      .sort((a, b) => b.score - a.score),
  };
  const count = (name: Bucket) =>
    name === "Copycats" ? swarms.length : groups[name].length;
  const limit = expanded ? undefined : 12;
  return (
    <section className="space-y-4">
      <h2 className="font-display text-3xl font-semibold uppercase tracking-wide">
        {heading}
      </h2>
      <div
        className="flex flex-wrap gap-1 border-b border-border-strong"
        role="group"
        aria-label="Outcome filters"
      >
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => {
              setTab(name);
              setExpanded(false);
            }}
            className={`border-b-2 px-3 py-2 text-sm transition-colors ${
              tab === name
                ? "border-accent-amber bg-accent-amber font-semibold text-bg-canvas"
                : "border-transparent text-text-secondary hover:bg-bg-elevated"
            }`}
          >
            {name} ({count(name)}
            {name === "Copycats" && " swarms"})
          </button>
        ))}
      </div>
      {count(tab) === 0 ? (
        <p className="py-4 text-sm text-text-secondary">
          No {tab.toLowerCase()} in this scope.
        </p>
      ) : tab === "Copycats" ? (
        <div className="grid items-start gap-2 md:grid-cols-2">
          {swarms.slice(0, limit).map((s) => (
            <SwarmDetails key={s.normalizedSymbol} swarm={s} />
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-border-hairline border border-border-hairline bg-bg-surface">
          {groups[tab].slice(0, limit).map((t) => (
            <li key={t.tokenAddress}>
              <Link
                href={`/token/${t.tokenAddress}`}
                className="grid items-center gap-2 px-3 py-3.5 hover:bg-bg-elevated md:grid-cols-[minmax(0,1fr)_9rem_9rem_auto]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="break-all">{formatSymbol(t.symbol)}</strong>
                    <span className="text-xs text-text-secondary">
                      {t.launchpadName}
                    </span>
                    <VerdictBadge verdict={t.verdict} />
                  </div>
                  <p className="mt-1 text-sm text-text-secondary">
                    {t.verdictReason}
                  </p>
                </div>
                <span className="font-numeric text-xs">
                  {formatUsd(t.reserveUsd)}{" "}
                  <span className="text-text-muted">liquidity</span>
                </span>
                <span className="font-numeric text-xs">
                  {formatUsd(t.volume24hUsd)}{" "}
                  <span className="text-text-muted">24h vol</span>
                </span>
                <ArrowUpRight className="hidden size-4 text-accent-amber md:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {count(tab) > 12 && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="border border-border-strong bg-bg-surface px-4 py-2 text-sm hover:border-accent-amber hover:text-accent-amber"
        >
          {expanded ? "Show top 12" : `Show all ${count(tab)}`}
        </button>
      )}
      <CoinGeckoAttribution variant="compact" />
    </section>
  );
}
