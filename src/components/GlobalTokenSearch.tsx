"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { LAUNCHPAD_BY_SLUG, type TokenDirectoryEntry } from "@/lib/contracts";
import { formatScore, shortAddress } from "./Formatters";

interface GlobalTokenSearchProps {
  tokens: TokenDirectoryEntry[];
}

const OUTCOME_DOT: Record<TokenDirectoryEntry["outcomeClass"], string> = {
  thriving: "bg-status-thriving",
  surviving: "bg-status-surviving",
  zombie: "bg-status-zombie",
  dead: "bg-status-dead",
};

export function GlobalTokenSearch({ tokens }: GlobalTokenSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return tokens.slice(0, 6);
    }
    return tokens
      .filter(
        (t) =>
          t.symbol.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.tokenAddress.toLowerCase().includes(q) ||
          t.launchpadSlug.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [query, tokens]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleShortcut(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleShortcut);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleShortcut);
    };
  }, []);

  if (tokens.length === 0) {
    return null;
  }

  function navigateToToken(address: string) {
    setOpen(false);
    setQuery("");
    router.push(`/token/${address}`);
  }

  return (
    <div ref={containerRef} className="relative w-full sm:w-64 lg:w-72">
      <label htmlFor="global-token-search" className="sr-only">
        Search synced Solana tokens by symbol, name, or mint address
      </label>
      <div className="relative flex items-center border border-border-strong bg-bg-recessed focus-within:border-accent-amber">
        <Search
          className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-text-muted"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id="global-token-search"
          type="text"
          value={query}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((prev) =>
                matches.length > 0 ? (prev + 1) % matches.length : 0,
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((prev) =>
                matches.length > 0
                  ? (prev - 1 + matches.length) % matches.length
                  : 0,
              );
            } else if (e.key === "Enter" && matches[activeIndex]) {
              e.preventDefault();
              navigateToToken(matches[activeIndex].tokenAddress);
            }
          }}
          placeholder={`Triage ${tokens.length} tokens ( / )`}
          className="w-full bg-transparent px-2 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="mr-1.5 p-0.5 text-text-muted hover:text-text-primary"
            aria-label="Clear token search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          className="absolute right-0 z-50 mt-1 w-full min-w-[280px] border border-border-strong bg-bg-surface shadow-2xl"
          role="listbox"
          aria-label="Matching Solana tokens"
        >
          <div className="flex items-center justify-between border-b border-border-hairline bg-bg-elevated px-3 py-1.5 font-numeric text-[10px] uppercase tracking-wider text-text-secondary">
            <span>{query.trim() ? "Matching Specimens" : "Top Scored Specimens"}</span>
            <span>{matches.length} shown</span>
          </div>
          {matches.length === 0 ? (
            <div className="px-3 py-4 text-xs text-text-secondary">
              No synced Solana token matches &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul className="max-h-72 overflow-y-auto divide-y divide-border-hairline">
              {matches.map((item, idx) => {
                const lp = LAUNCHPAD_BY_SLUG[item.launchpadSlug];
                const isSelected = idx === activeIndex;
                return (
                  <li key={item.tokenAddress}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => navigateToToken(item.tokenAddress)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                        isSelected ? "bg-bg-elevated" : "hover:bg-bg-elevated/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 ${OUTCOME_DOT[item.outcomeClass]}`}
                            aria-hidden="true"
                          />
                          <span className="truncate font-semibold text-xs text-text-primary">
                            {item.symbol}
                          </span>
                          <span className="truncate text-[11px] text-text-secondary">
                            {lp?.shortName ?? item.launchpadSlug}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-numeric text-[10px] text-text-muted">
                          {shortAddress(item.tokenAddress, 6, 5)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-numeric text-xs font-semibold text-text-primary">
                          {formatScore(item.score)}
                        </div>
                        <div className="font-display text-[10px] uppercase tracking-wider text-text-muted">
                          {item.outcomeClass}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
