"use client";

import Link from "next/link";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatIsoDayLabel, type ReadyDayEntry } from "@/lib/contracts";
import { formatCount } from "./Formatters";

export type TrenchDayRouteMode = "map" | "traders" | "wallet";

export interface TrenchDayPickerProps {
  selectedDay: string | null | undefined;
  readyDays: readonly ReadyDayEntry[] | undefined;
  routeMode: TrenchDayRouteMode;
  walletAddress?: string;
  align?: "left" | "right";
  className?: string;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function toIsoDay(year: number, monthIdx: number, day: number): string {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

function parseYearMonth(isoDay: string): { year: number; monthIdx: number } {
  const [y, m] = isoDay.split("-").map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    monthIdx: Number.isFinite(m) ? Math.max(0, Math.min(11, m - 1)) : 0,
  };
}

function monthOrder(year: number, monthIdx: number): number {
  return year * 12 + monthIdx;
}

export function buildDayHref(
  day: string,
  latestDay: string | null,
  routeMode: TrenchDayRouteMode,
  walletAddress?: string,
): string {
  const isLatest = latestDay !== null && day === latestDay;
  if (routeMode === "map") {
    return isLatest ? "/" : `/day/${day}`;
  }
  if (routeMode === "traders") {
    return isLatest ? "/traders" : `/traders?day=${encodeURIComponent(day)}`;
  }
  const base = `/wallet/${walletAddress ?? ""}`;
  return isLatest ? base : `${base}?day=${encodeURIComponent(day)}`;
}

export function TrenchDayPicker({
  selectedDay,
  readyDays = [],
  routeMode,
  walletAddress,
  align = "left",
  className = "",
}: TrenchDayPickerProps) {
  const sortedDays = useMemo(
    () => [...readyDays].sort((a, b) => a.date.localeCompare(b.date)),
    [readyDays],
  );
  const readyMap = useMemo(
    () => new Map(sortedDays.map((d) => [d.date, d])),
    [sortedDays],
  );

  const earliestDay = sortedDays[0]?.date ?? null;
  const latestDay = sortedDays[sortedDays.length - 1]?.date ?? null;
  const activeDay =
    (selectedDay && readyMap.has(selectedDay) ? selectedDay : latestDay) ??
    selectedDay ??
    null;

  const activeIdx = activeDay
    ? sortedDays.findIndex((d) => d.date === activeDay)
    : -1;
  const prevDay = activeIdx > 0 ? sortedDays[activeIdx - 1]?.date ?? null : null;
  const nextDay =
    activeIdx >= 0 && activeIdx < sortedDays.length - 1
      ? sortedDays[activeIdx + 1]?.date ?? null
      : null;

  const isToday = activeDay !== null && activeDay === latestDay;

  const [open, setOpen] = useState(false);
  const initialYM = parseYearMonth(activeDay ?? latestDay ?? "2026-12-09");
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.monthIdx);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const minYM = earliestDay ? parseYearMonth(earliestDay) : initialYM;
  const maxYM = latestDay ? parseYearMonth(latestDay) : initialYM;
  const canPrevMonth =
    monthOrder(viewYear, viewMonth) > monthOrder(minYM.year, minYM.monthIdx);
  const canNextMonth =
    monthOrder(viewYear, viewMonth) < monthOrder(maxYM.year, maxYM.monthIdx);

  const shiftMonth = (delta: number) => {
    const next = monthOrder(viewYear, viewMonth) + delta;
    setViewYear(Math.floor(next / 12));
    setViewMonth(((next % 12) + 12) % 12);
  };

  const cells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(
      Date.UTC(viewYear, viewMonth + 1, 0),
    ).getUTCDate();
    const list: Array<{ dayNum: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      list.push({ dayNum: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ dayNum: d, iso: toIsoDay(viewYear, viewMonth, d) });
    }
    return list;
  }, [viewYear, viewMonth]);

  const activeEntry = activeDay ? readyMap.get(activeDay) ?? null : null;
  const displayLabel = activeDay ? formatIsoDayLabel(activeDay) : "Latest Day";
  const prefetchLinks = routeMode !== "wallet";

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <div
        role="group"
        aria-label="Select indexed day"
        className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.12] bg-bg-canvas/85 p-0.5 backdrop-blur-md"
      >
        {prevDay ? (
          <Link
            href={buildDayHref(prevDay, latestDay, routeMode, walletAddress)}
            prefetch={prefetchLinks}
            aria-label={`Previous ready day (${formatIsoDayLabel(prevDay)})`}
            title={`Previous day · ${formatIsoDayLabel(prevDay)}`}
            className="inline-flex size-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-white/[0.08] hover:text-text-primary"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span
            aria-disabled="true"
            title="Earliest indexed day"
            className="inline-flex size-7 cursor-not-allowed items-center justify-center rounded-md text-text-muted/35"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </span>
        )}

        <button
          type="button"
          onClick={() => {
            if (!open && activeDay) {
              const ym = parseYearMonth(activeDay);
              setViewYear(ym.year);
              setViewMonth(ym.monthIdx);
            }
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-numeric text-xs font-semibold text-text-primary transition-colors hover:bg-white/[0.08]"
        >
          <CalendarIcon className="size-3.5 text-accent-emerald" aria-hidden="true" />
          <span>{displayLabel}</span>
          {isToday ? (
            <span className="rounded bg-accent-emerald/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-accent-emerald">
              Today
            </span>
          ) : (
            <span className="rounded bg-accent-amber/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-accent-amber">
              Archive
            </span>
          )}
        </button>

        {nextDay ? (
          <Link
            href={buildDayHref(nextDay, latestDay, routeMode, walletAddress)}
            prefetch={prefetchLinks}
            aria-label={`Next ready day (${formatIsoDayLabel(nextDay)})`}
            title={`Next day · ${formatIsoDayLabel(nextDay)}`}
            className="inline-flex size-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-white/[0.08] hover:text-text-primary"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span
            aria-disabled="true"
            title="Latest indexed day (Today)"
            className="inline-flex size-7 cursor-not-allowed items-center justify-center rounded-md text-text-muted/35"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </span>
        )}
      </div>

      {open ? (
        <div
          role="dialog"
          aria-label="Indexed trench days calendar"
          className={`absolute top-full z-50 mt-2 w-[286px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.14] bg-[#080c14]/98 p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.75)] backdrop-blur-xl ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {/* Calendar month header */}
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              disabled={!canPrevMonth}
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="inline-flex size-7 items-center justify-center rounded-md border border-white/[0.08] text-text-secondary hover:bg-white/[0.07] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
            </button>
            <div className="font-display text-sm font-bold tracking-wide text-text-primary">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              disabled={!canNextMonth}
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="inline-flex size-7 items-center justify-center rounded-md border border-white/[0.08] text-text-secondary hover:bg-white/[0.07] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Weekday row */}
          <div className="mb-1 grid grid-cols-7 text-center font-numeric text-[10px] uppercase tracking-wider text-text-muted">
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1">
                {w}
              </span>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell.dayNum || !cell.iso) {
                return <span key={`empty-${idx}`} className="h-9" />;
              }
              const entry = readyMap.get(cell.iso);
              const isSelected = cell.iso === activeDay;
              const isCellToday = cell.iso === latestDay;

              if (!entry) {
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled
                    aria-label={`${formatIsoDayLabel(cell.iso)} — not indexed`}
                    title="Not indexed yet"
                    className="flex h-9 cursor-not-allowed flex-col items-center justify-center rounded-lg font-numeric text-xs text-slate-600/45"
                  >
                    <span>{cell.dayNum}</span>
                  </button>
                );
              }

              return (
                <Link
                  key={cell.iso}
                  href={buildDayHref(cell.iso, latestDay, routeMode, walletAddress)}
                  prefetch={prefetchLinks}
                  onClick={() => setOpen(false)}
                  aria-current={isSelected ? "date" : undefined}
                  title={`${formatIsoDayLabel(cell.iso)} · ${formatCount(entry.tokenCount)} indexed launches · ${entry.survivorsCount} survivors · ${entry.rugsCount} rugs`}
                  className={`flex h-9 flex-col items-center justify-center rounded-lg font-numeric text-xs font-semibold transition-all ${
                    isSelected
                      ? "border border-accent-emerald bg-accent-emerald/20 text-accent-emerald shadow-[0_0_12px_rgba(34,197,94,0.3)]"
                      : isCellToday
                        ? "border border-accent-emerald/45 bg-white/[0.06] text-text-primary hover:border-accent-emerald hover:bg-accent-emerald/15"
                        : "border border-white/[0.07] bg-white/[0.03] text-text-primary hover:border-white/25 hover:bg-white/[0.09]"
                  }`}
                >
                  <span>{cell.dayNum}</span>
                  <span
                    className={`mt-0.5 size-1 rounded-full ${
                      entry.survivorsCount > 0
                        ? "bg-accent-emerald"
                        : "bg-accent-amber"
                    }`}
                  />
                </Link>
              );
            })}
          </div>

          {/* Calendar footer */}
          <div className="mt-3 flex flex-col gap-2 border-t border-white/[0.08] pt-2.5 text-[11px]">
            {activeEntry ? (
              <div className="flex items-center justify-between font-numeric text-[10px] text-text-secondary">
                <span>{formatIsoDayLabel(activeEntry.date)} (UTC)</span>
                <span>
                  <span className="text-text-primary">{formatCount(activeEntry.tokenCount)}</span> launches ·{" "}
                  <span className="text-accent-emerald">{activeEntry.survivorsCount}S</span> /{" "}
                  <span className="text-accent-crimson">{activeEntry.rugsCount}R</span>
                </span>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 text-[10px] text-text-muted">
              <span>
                {earliestDay && latestDay
                  ? `Ready: ${formatIsoDayLabel(earliestDay).replace(/, \d{4}$/, "")} – ${formatIsoDayLabel(latestDay)} (${sortedDays.length}d)`
                  : "Indexed UTC days only"}
              </span>
              {latestDay && !isToday ? (
                <Link
                  href={buildDayHref(latestDay, latestDay, routeMode, walletAddress)}
                  prefetch={prefetchLinks}
                  onClick={() => setOpen(false)}
                  className="font-semibold text-accent-emerald hover:underline"
                >
                  Today →
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
