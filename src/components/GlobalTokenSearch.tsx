"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, UserCheck, X } from "lucide-react";
import {
  LAUNCHPAD_BY_SLUG,
  isValidSolanaAddress,
  type TokenDirectoryEntry,
} from "@/lib/contracts";
import { VerdictBadge } from "./TrenchBucketsExplorer";
import { formatSymbol, shortAddress } from "./Formatters";

interface GlobalTokenSearchProps {
  className?: string;
}

interface SearchOption {
  key: string;
  href: string;
  kind: "wallet" | "token_direct" | "token_match";
  token?: TokenDirectoryEntry;
}

function normalizeSearchResponse(payload: unknown): TokenDirectoryEntry[] {
  if (Array.isArray(payload)) {
    return payload as TokenDirectoryEntry[];
  }
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.results)) return obj.results as TokenDirectoryEntry[];
    if (Array.isArray(obj.tokens)) return obj.tokens as TokenDirectoryEntry[];
    if (Array.isArray(obj.items)) return obj.items as TokenDirectoryEntry[];
  }
  return [];
}

export function GlobalTokenSearch({ className = "" }: GlobalTokenSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [results, setResults] = useState<TokenDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchUnavailable, setSearchUnavailable] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = query.trim();
  const isAddress = isValidSolanaAddress(trimmed);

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
      const tag = document.activeElement?.tagName;
      if (
        event.key === "/" &&
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        tag !== "SELECT"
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

  useEffect(() => {
    if (!open || !trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          setSearchUnavailable(true);
          setResults([]);
          return;
        }
        const json: unknown = await res.json();
        setSearchUnavailable(false);
        setResults(normalizeSearchResponse(json).slice(0, 8));
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setSearchUnavailable(true);
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 600);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [trimmed, open]);

  const options = useMemo<SearchOption[]>(() => {
    const list: SearchOption[] = [];
    if (isAddress) {
      list.push({
        key: `wallet-${trimmed}`,
        href: `/wallet/${trimmed}`,
        kind: "wallet",
      });
      list.push({
        key: `token-${trimmed}`,
        href: `/token/${trimmed}`,
        kind: "token_direct",
      });
    }
    for (const item of trimmed ? results : []) {
      list.push({
        key: `match-${item.tokenAddress}`,
        href: `/token/${item.tokenAddress}`,
        kind: "token_match",
        token: item,
      });
    }
    return list;
  }, [isAddress, trimmed, results]);

  function navigateTo(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <div ref={containerRef} className={`relative w-full sm:w-64 ${className}`}>
      <label htmlFor="global-trench-search" className="sr-only">
        Paste Solana wallet address or search token symbol or mint
      </label>
      <div className="relative flex items-center border border-border-strong bg-bg-recessed focus-within:border-accent-amber">
        <Search
          className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-text-muted"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id="global-trench-search"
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
                options.length > 0 ? (prev + 1) % options.length : 0,
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((prev) =>
                options.length > 0
                  ? (prev - 1 + options.length) % options.length
                  : 0,
              );
            } else if (e.key === "Enter") {
              const chosen = options[activeIndex] ?? options[0];
              if (chosen) {
                e.preventDefault();
                navigateTo(chosen.href);
              }
            }
          }}
          placeholder="Paste wallet or search token ( / )"
          className="w-full bg-transparent px-2 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              inputRef.current?.focus();
            }}
            className="mr-1.5 p-0.5 text-text-muted hover:text-text-primary"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          className="absolute right-0 z-50 mt-1 w-full min-w-[300px] border border-border-strong bg-bg-surface shadow-2xl"
          role="listbox"
          aria-label="Wallet lookup and token search results"
        >
          <div className="flex items-center justify-between border-b border-border-hairline bg-bg-elevated px-3 py-1.5 font-numeric text-[11px] uppercase tracking-wider text-text-secondary">
            <span>
              {isAddress
                ? "Solana Address Detected"
                : trimmed
                  ? "Search Results"
                  : "Quick Lookup"}
            </span>
            <span>{loading ? "Querying…" : `${options.length} options`}</span>
          </div>

          {options.length === 0 ? (
            <div className="px-3 py-3.5 text-xs leading-relaxed text-text-secondary">
              {loading
                ? "Searching synced Solana tokens…"
                : trimmed
                  ? searchUnavailable
                    ? "Token search endpoint is warming up. Paste any 32–44 char Solana wallet or mint address to jump straight in."
                    : `No synced Solana token matches "${trimmed}". Paste a full Solana address to inspect its Wallet Wrapped or Token Autopsy.`
                  : "Type a ticker (e.g. BONK, PUMP) or paste any Solana wallet / mint address."}
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-border-hairline overflow-y-auto">
              {options.map((opt, idx) => {
                const isSelected = idx === activeIndex;
                if (opt.kind === "wallet") {
                  return (
                    <li key={opt.key}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => navigateTo(opt.href)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors ${
                          isSelected ? "bg-accent-amber-soft" : "hover:bg-bg-elevated"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-amber">
                            <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Open Wallet Trench Wrapped</span>
                          </div>
                          <div className="mt-0.5 truncate font-numeric text-[11px] text-text-secondary">
                            {shortAddress(trimmed, 8, 6)} · PnL &amp; Bags Dossier
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-accent-amber" aria-hidden="true" />
                      </button>
                    </li>
                  );
                }
                if (opt.kind === "token_direct") {
                  return (
                    <li key={opt.key}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => navigateTo(opt.href)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                          isSelected ? "bg-bg-elevated" : "hover:bg-bg-elevated/60"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-text-primary">
                            Inspect Token Autopsy
                          </div>
                          <div className="mt-0.5 truncate font-numeric text-[11px] text-text-muted">
                            {shortAddress(trimmed, 8, 6)} · OHLCV &amp; Top Holders
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-text-secondary" aria-hidden="true" />
                      </button>
                    </li>
                  );
                }
                const item = opt.token!;
                const lp = LAUNCHPAD_BY_SLUG[item.launchpadSlug];
                return (
                  <li key={opt.key}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => navigateTo(opt.href)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? "bg-bg-elevated"
                          : "hover:bg-bg-elevated/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-text-primary">
                            {formatSymbol(item.symbol)}
                          </span>
                          <span className="truncate text-xs text-text-secondary">
                            {lp?.shortName ?? item.launchpadSlug}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-numeric text-[11px] text-text-muted">
                          {shortAddress(item.tokenAddress, 6, 5)}
                        </div>
                      </div>
                      <VerdictBadge verdict={item.verdict} />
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
