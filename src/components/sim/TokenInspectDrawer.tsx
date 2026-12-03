"use client";

import Link from "next/link";
import { ArrowUpRight, ScanLine } from "lucide-react";
import {
  formatCount,
  formatDays,
  formatPct,
  formatUsd,
} from "@/components/Formatters";
import { OutcomeBadge } from "@/components/OutcomeBadge";
import { TokenAvatar } from "@/components/TokenAvatar";
import type { SimTokenPayload } from "@/lib/sim";

interface Props {
  token: SimTokenPayload | null;
  units: SimTokenPayload[];
  onSelect: (address: string) => void;
}

export function TokenInspectDrawer({ token, units, onSelect }: Props) {
  return (
    <aside
      aria-label="Inspect token"
      className="min-w-0 self-start border border-border-strong bg-bg-surface"
    >
      <h2 className="flex items-center gap-2 border-b border-border-strong bg-bg-elevated px-4 py-2.5 font-display text-xl font-bold uppercase">
        <ScanLine size={18} />
        Token Triage
      </h2>
      {token ? (
        <>
          <div className="flex min-w-0 items-start gap-3 px-4 py-4">
            <TokenAvatar
              key={token.tokenAddress}
              symbol={token.symbol}
              name={token.name}
              imageUrl={token.imageUrl}
              size="lg"
            />
            <div className="min-w-0">
              <h3 className="break-all font-display text-2xl font-bold leading-tight">
                {token.symbol}
              </h3>
              <p className="break-words text-sm text-text-secondary">
                {token.name}
              </p>
              <Link
                className="text-xs text-accent-amber underline"
                href={`/launchpad/${token.launchpadSlug}`}
              >
                {token.launchpadName}
              </Link>
            </div>
          </div>
          <div className="px-4 pb-3">
            <OutcomeBadge
              outcome={token.outcomeClass}
              score={token.score}
              size="md"
            />
          </div>
          <dl className="divide-y divide-border-hairline border-y border-border-hairline px-4 text-sm">
            {[
              ["Pool liquidity", formatUsd(token.reserveUsd)],
              ["24h volume", formatUsd(token.volume24hUsd)],
              ["Valuation", formatUsd(token.effectiveValuationUsd)],
              ["Peak valuation", formatUsd(token.peakValuationUsd)],
              ["Peak drawdown", formatPct(token.athDrawdownPct)],
              ["Holders", formatCount(token.holdersCount)],
              ...(token.outcomeClass === "dead"
                ? [["Time to death", formatDays(token.estimatedDaysToDeath)]]
                : []),
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <dt className="text-text-secondary">
                  {label}{" "}
                  {label === "Holders" && token.hasTop40Holders && (
                    <span className="border border-border-strong px-1 text-xs">
                      Top-40 Wallets
                    </span>
                  )}
                </dt>
                <dd className="font-numeric text-xs">{value}</dd>
              </div>
            ))}
          </dl>
          <Link
            href={`/token/${token.tokenAddress}`}
            className="flex items-center justify-between gap-2 px-4 py-3 font-display font-semibold uppercase text-accent-amber hover:bg-bg-elevated"
          >
            Open Full Token Autopsy <ArrowUpRight size={16} />
          </Link>
        </>
      ) : (
        <p className="p-4 text-sm text-text-secondary">
          No units in this wave.
        </p>
      )}
      {units.length > 0 && (
        <div className="border-t border-border-strong bg-bg-recessed px-4 py-3">
          <label className="flex min-w-0 items-center gap-2 text-xs text-text-secondary">
            <span className="shrink-0">Wave roster</span>
            <select
              className="h-10 min-w-0 flex-1 border border-border-strong bg-bg-surface px-2 text-text-primary"
              value={token?.tokenAddress ?? ""}
              onChange={(e) => onSelect(e.target.value)}
            >
              {units.map((unit) => (
                <option value={unit.tokenAddress} key={unit.tokenAddress}>
                  {unit.symbol} · {unit.outcomeClass}
                </option>
              ))}
            </select>
          </label>
          <div
            role="group"
            aria-label="Quick inspect wave units"
            className="mt-2 flex max-w-full gap-1 overflow-x-auto pb-1"
          >
            {units.map((unit) => (
              <button
                key={unit.tokenAddress}
                type="button"
                aria-pressed={token?.tokenAddress === unit.tokenAddress}
                onClick={() => onSelect(unit.tokenAddress)}
                className="max-w-32 shrink-0 truncate border border-border-strong px-2 py-1.5 text-xs hover:border-accent-amber aria-pressed:text-accent-amber"
                title={unit.name + " · " + unit.outcomeClass}
              >
                {unit.symbol}
              </button>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
