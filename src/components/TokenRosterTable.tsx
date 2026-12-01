"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  OUTCOME_CLASS_META,
  type OutcomeClass,
  type TokenWithOutcome,
} from "@/lib/contracts";
import {
  formatDateUtc,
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

function SortBtn({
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
      className={`inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider transition-colors hover:text-text-primary ${
        active ? "text-status-surviving" : "text-text-muted"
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
        <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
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
    <div className="rounded-xl border border-border-hairline bg-bg-surface">
      <div className="flex flex-col gap-3 border-b border-border-hairline px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol, name, or mint…"
            aria-label="Filter tokens by symbol, name, or mint address"
            className="h-8 w-full rounded-md border border-border-hairline bg-bg-elevated pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:border-status-surviving focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "thriving", "surviving", "zombie", "dead"] as const).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setOutcomeFilter(key)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  outcomeFilter === key
                    ? "border-status-surviving/50 bg-status-surviving/15 text-text-primary"
                    : "border-border-hairline bg-bg-elevated/60 text-text-secondary hover:border-border-strong hover:text-text-primary"
                }`}
              >
                {key === "all"
                  ? `All (${tokens.length})`
                  : OUTCOME_CLASS_META[key].label}
              </button>
            ),
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-text-secondary">
          {tokens.length === 0
            ? "No tokens synced for this launchpad yet."
            : "No tokens match your current filter."}
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border-hairline bg-bg-elevated/40">
                <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-text-muted sm:px-5">
                  Token
                </th>
                <th className="px-3 py-3">
                  <SortBtn label="Outcome / Score" field="score" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                </th>
                <th className="px-3 py-3 text-right font-mono text-[11px] uppercase tracking-wider text-text-muted">
                  Price
                </th>
                <th className="px-3 py-3 text-right">
                  <SortBtn label="Liquidity" field="reserveUsd" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortBtn label="24h Volume" field="volume24hUsd" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortBtn label="Valuation" field="effectiveValuationUsd" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                </th>
                <th className="px-4 py-3 text-right sm:px-5">
                  <SortBtn label="Launched (UTC)" field="poolCreatedAt" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {filtered.map((token) => (
                <tr
                  key={token.tokenAddress}
                  className="transition-colors hover:bg-bg-elevated/35"
                >
                  <td className="px-4 py-3 sm:px-5">
                    <Link
                      href={`/token/${token.tokenAddress}`}
                      className="group flex items-center gap-3"
                    >
                      <TokenAvatar
                        symbol={token.symbol}
                        name={token.name}
                        imageUrl={token.imageUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-text-primary group-hover:text-status-surviving">
                            {token.symbol}
                          </span>
                          <span className="max-w-[140px] truncate text-xs text-text-secondary">
                            {token.name}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-text-muted">
                          {shortAddress(token.tokenAddress, 6, 4)}
                        </div>
                      </div>
                    </Link>
                  </td>

                  <td className="px-3 py-3">
                    <OutcomeBadge
                      outcome={token.outcome.outcomeClass}
                      score={token.outcome.score}
                    />
                  </td>

                  <td className="font-numeric px-3 py-3 text-right text-xs text-text-secondary">
                    {formatPriceUsd(token.priceUsd)}
                  </td>

                  <td className="font-numeric px-3 py-3 text-right text-xs font-medium text-text-primary">
                    {formatUsd(token.reserveUsd)}
                  </td>

                  <td className="font-numeric px-3 py-3 text-right text-xs text-text-secondary">
                    {formatUsd(token.volume24hUsd)}
                  </td>

                  <td className="font-numeric px-3 py-3 text-right text-xs text-text-secondary">
                    {formatUsd(token.effectiveValuationUsd)}
                  </td>

                  <td className="font-numeric px-4 py-3 text-right text-xs text-text-muted sm:px-5">
                    <div>{formatDateUtc(token.poolCreatedAt)}</div>
                    <div className="text-[10px]">
                      Age {token.outcome.ageDays.toFixed(1)}d
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
