"use client";

import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  OUTCOME_CLASS_META,
  type OutcomeClass,
  type TokenWithOutcome,
} from "@/lib/contracts";
import {
  formatCount,
  formatDateUtc,
  formatDays,
  formatPct,
  formatPriceUsd,
  formatUsd,
  shortAddress,
} from "./Formatters";
import { OutcomeBadge } from "./OutcomeBadge";
import { TokenAvatar } from "./TokenAvatar";

interface TokenRosterTableProps {
  tokens: TokenWithOutcome[];
}

type SortField =
  | "score"
  | "reserveUsd"
  | "volume24hUsd"
  | "effectiveValuationUsd"
  | "poolCreatedAt";

const OUTCOME_FILTER_ORDER: readonly ("all" | OutcomeClass)[] = [
  "all",
  "thriving",
  "surviving",
  "zombie",
  "dead",
];

const OUTCOME_ACTIVE_TONE: Record<"all" | OutcomeClass, string> = {
  all: "border-accent-amber bg-accent-amber-soft text-accent-amber",
  thriving:
    "border-status-thriving/80 bg-status-thriving/15 text-status-thriving",
  surviving:
    "border-status-surviving/80 bg-status-surviving/15 text-status-surviving",
  zombie: "border-status-zombie/80 bg-status-zombie/15 text-status-zombie",
  dead: "border-status-dead/85 bg-status-dead/15 text-status-dead",
};

const SORT_LABELS: Record<SortField, string> = {
  score: "Survival Score",
  reserveUsd: "Pool Reserve",
  volume24hUsd: "24h Volume",
  effectiveValuationUsd: "Valuation",
  poolCreatedAt: "Launch Date",
};

function SortHeaderButton({
  label,
  field,
  sortField,
  sortDir,
  onSort,
}: {
  label: string;
  field: SortField;
  sortField: SortField;
  sortDir: "asc" | "desc";
  onSort: (field: SortField) => void;
}) {
  const active = sortField === field;
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      className={`inline-flex items-center gap-1 font-numeric text-[11px] uppercase tracking-wider transition-colors hover:text-text-primary ${
        active ? "text-accent-amber" : "text-text-muted"
      }`}
    >
      <span>{label}</span>
      {active ? (
        sortDir === "desc" ? (
          <ArrowDown className="h-3 w-3" aria-hidden="true" />
        ) : (
          <ArrowUp className="h-3 w-3" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-55" aria-hidden="true" />
      )}
    </button>
  );
}

export function TokenRosterTable({ tokens }: TokenRosterTableProps) {
  const [query, setQuery] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | OutcomeClass>(
    "all",
  );
  const [sortField, setSortField] = useState<SortField>("score");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const counts = useMemo(() => {
    const map: Record<"all" | OutcomeClass, number> = {
      all: tokens.length,
      thriving: 0,
      surviving: 0,
      zombie: 0,
      dead: 0,
    };
    for (const token of tokens) {
      map[token.outcome.outcomeClass] += 1;
    }
    return map;
  }, [tokens]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tokens
      .filter((t) => {
        if (
          outcomeFilter !== "all" &&
          t.outcome.outcomeClass !== outcomeFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          t.symbol.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.tokenAddress.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let av = 0;
        let bv = 0;
        switch (sortField) {
          case "score":
            av = a.outcome.score;
            bv = b.outcome.score;
            break;
          case "reserveUsd":
            av = a.reserveUsd;
            bv = b.reserveUsd;
            break;
          case "volume24hUsd":
            av = a.volume24hUsd;
            bv = b.volume24hUsd;
            break;
          case "effectiveValuationUsd":
            av = a.effectiveValuationUsd ?? -1;
            bv = b.effectiveValuationUsd ?? -1;
            break;
          case "poolCreatedAt":
            av = Date.parse(a.poolCreatedAt) || 0;
            bv = Date.parse(b.poolCreatedAt) || 0;
            break;
        }
        if (av === bv) {
          return b.reserveUsd - a.reserveUsd;
        }
        return sortDir === "desc" ? bv - av : av - bv;
      });
  }, [tokens, query, outcomeFilter, sortField, sortDir]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  }

  return (
    <div className="border border-border-strong bg-bg-surface">
      {/* Triage Filter & Sort Bar */}
      <div className="flex flex-col gap-3 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-xs">
            <label htmlFor="roster-token-filter" className="sr-only">
              Filter tokens by symbol, name, or mint address
            </label>
            <div className="flex items-center border border-border-strong bg-bg-recessed focus-within:border-accent-amber">
              <Search
                className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-text-muted"
                aria-hidden="true"
              />
              <input
                id="roster-token-filter"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter symbol, name, or mint..."
                className="h-8 w-full bg-transparent px-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="mr-1.5 p-0.5 text-text-muted hover:text-text-primary"
                  aria-label="Clear filter"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Filter roster by outcome class"
            >
              {OUTCOME_FILTER_ORDER.map((key) => {
                const active = outcomeFilter === key;
                const label =
                  key === "all"
                    ? "ALL"
                    : OUTCOME_CLASS_META[key].shortLabel.toUpperCase();
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOutcomeFilter(key)}
                    aria-pressed={active}
                    className={`border px-2.5 py-1 font-display text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors ${
                      active
                        ? OUTCOME_ACTIVE_TONE[key]
                        : "border-border-strong bg-bg-recessed text-text-secondary hover:border-border-strong hover:text-text-primary"
                    }`}
                  >
                    {label}{" "}
                    <span className="font-numeric text-[10px] opacity-80">
                      {counts[key]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center border border-border-strong bg-bg-recessed">
              <label htmlFor="roster-sort-select" className="sr-only">
                Sort tokens by
              </label>
              <select
                id="roster-sort-select"
                value={sortField}
                onChange={(e) => {
                  setSortField(e.target.value as SortField);
                  setSortDir("desc");
                }}
                className="h-7 bg-bg-recessed px-2 font-numeric text-[11px] text-text-primary focus:outline-none"
              >
                {(Object.keys(SORT_LABELS) as SortField[]).map((field) => (
                  <option key={field} value={field}>
                    Sort: {SORT_LABELS[field]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  setSortDir((prev) => (prev === "desc" ? "asc" : "desc"))
                }
                aria-label={`Sort direction: ${sortDir === "desc" ? "descending" : "ascending"}`}
                className="inline-flex h-7 items-center gap-1 border-l border-border-strong px-2 font-numeric text-[10px] uppercase text-accent-amber hover:bg-bg-elevated"
              >
                {sortDir === "desc" ? (
                  <ArrowDown className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <ArrowUp className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{sortDir}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-text-secondary">
          {tokens.length === 0
            ? "No tokens synced for this sector yet."
            : "No tokens match the active quarantine filter."}
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border-strong bg-bg-recessed">
                <th className="px-4 py-2.5 font-numeric text-[11px] uppercase tracking-wider text-text-muted sm:px-5">
                  Token / Mint
                </th>
                <th className="px-3 py-2.5">
                  <SortHeaderButton
                    label="Outcome / Score"
                    field="score"
                    sortField={sortField}
                    sortDir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-3 py-2.5 text-right font-numeric text-[11px] uppercase tracking-wider text-text-muted">
                  Price
                </th>
                <th className="px-3 py-2.5 text-right">
                  <SortHeaderButton
                    label="Valuation"
                    field="effectiveValuationUsd"
                    sortField={sortField}
                    sortDir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-3 py-2.5 text-right">
                  <SortHeaderButton
                    label="Reserve"
                    field="reserveUsd"
                    sortField={sortField}
                    sortDir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-3 py-2.5 text-right">
                  <SortHeaderButton
                    label="24h Vol"
                    field="volume24hUsd"
                    sortField={sortField}
                    sortDir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-3 py-2.5 text-right font-numeric text-[11px] uppercase tracking-wider text-text-muted">
                  24h Tx
                </th>
                <th className="px-4 py-2.5 text-right sm:px-5">
                  <SortHeaderButton
                    label="Launched / Age"
                    field="poolCreatedAt"
                    sortField={sortField}
                    sortDir={sortDir}
                    onSort={handleSort}
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {filtered.map((token) => {
                const sec = token.securityAndHolders;
                const graduated = sec?.graduationCompleted === true;
                const gradPct =
                  sec && sec.graduationPct !== null
                    ? sec.graduationPct
                    : null;
                const txTotal = token.txBuys24h + token.txSells24h;
                const valType =
                  token.marketCapUsd !== null
                    ? "MCap"
                    : token.fdvUsd !== null
                      ? "FDV"
                      : null;

                return (
                  <tr
                    key={token.tokenAddress}
                    className="transition-colors hover:bg-bg-elevated/65"
                  >
                    <td className="px-4 py-3 sm:px-5">
                      <Link
                        href={`/token/${token.tokenAddress}`}
                        className="group flex items-center gap-3"
                      >
                        <TokenAvatar
                          symbol={token.symbol}
                          name={token.name}
                          src={token.imageUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-sm text-text-primary transition-colors group-hover:text-accent-amber">
                              {token.symbol}
                            </span>
                            <span className="max-w-[140px] truncate text-xs text-text-secondary">
                              {token.name}
                            </span>
                            {graduated ? (
                              <span
                                className="inline-flex items-center gap-1 border border-status-thriving/60 bg-status-thriving/10 px-1.5 py-0.5 font-numeric text-[9px] uppercase tracking-wider text-status-thriving"
                                title="Graduated from bonding curve"
                              >
                                <CheckCircle2
                                  className="h-2.5 w-2.5"
                                  aria-hidden="true"
                                />
                                Grad
                              </span>
                            ) : gradPct !== null ? (
                              <span
                                className="border border-border-strong bg-bg-recessed px-1.5 py-0.5 font-numeric text-[9px] uppercase tracking-wider text-text-secondary"
                                title="Bonding curve graduation progress"
                              >
                                Curve {formatPct(gradPct, { decimals: 0 })}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-0.5 font-numeric text-[10px] text-text-muted">
                            {shortAddress(token.tokenAddress, 6, 4)}
                          </div>
                        </div>
                      </Link>
                    </td>

                    <td className="px-3 py-3">
                      <OutcomeBadge
                        outcomeClass={token.outcome.outcomeClass}
                        score={token.outcome.score}
                      />
                    </td>

                    <td className="px-3 py-3 text-right font-numeric text-xs text-text-secondary">
                      {formatPriceUsd(token.priceUsd)}
                    </td>

                    <td className="px-3 py-3 text-right">
                      <div className="font-numeric text-xs font-medium text-text-primary">
                        {formatUsd(token.effectiveValuationUsd)}
                      </div>
                      {valType ? (
                        <div className="font-numeric text-[10px] text-text-muted">
                          {valType}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-3 py-3 text-right font-numeric text-xs font-semibold text-text-primary">
                      {formatUsd(token.reserveUsd)}
                    </td>

                    <td className="px-3 py-3 text-right font-numeric text-xs text-text-secondary">
                      {formatUsd(token.volume24hUsd)}
                    </td>

                    <td className="px-3 py-3 text-right">
                      <div className="font-numeric text-xs text-text-primary">
                        {formatCount(txTotal)}
                      </div>
                      <div className="font-numeric text-[10px] text-text-muted">
                        {formatCount(token.txBuys24h)}B /{" "}
                        {formatCount(token.txSells24h)}S
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right font-numeric text-xs text-text-secondary sm:px-5">
                      <div>{formatDateUtc(token.poolCreatedAt)}</div>
                      <div className="text-[10px] text-text-muted">
                        Age {formatDays(token.outcome.ageDays)}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline bg-bg-recessed px-4 py-2 font-numeric text-[11px] text-text-muted sm:px-5">
        <span>
          Showing {formatCount(filtered.length)} of{" "}
          {formatCount(tokens.length)} tracked specimens
        </span>
        <span>
          Sorted by {SORT_LABELS[sortField]} ({sortDir.toUpperCase()})
        </span>
      </div>
    </div>
  );
}
