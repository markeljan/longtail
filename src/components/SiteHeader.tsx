import Link from "next/link";
import { Radio, ShieldAlert } from "lucide-react";
import type {
  ApiTier,
  LaunchpadSlug,
  TierCapabilityReport,
  TokenDirectoryEntry,
} from "@/lib/contracts";
import { formatDateUtc, formatPriceUsd } from "./Formatters";
import { GlobalTokenSearch } from "./GlobalTokenSearch";

interface SiteHeaderProps {
  activeNav?: "dashboard" | "launchpad" | "token";
  activeLaunchpadSlug?: LaunchpadSlug;
  solPriceUsd?: number | null;
  asOfIso?: string | null;
  tier?: ApiTier;
  tierReport?: TierCapabilityReport;
  tokenDirectory?: TokenDirectoryEntry[];
}

export function SiteHeader({
  activeNav = "dashboard",
  activeLaunchpadSlug,
  solPriceUsd = null,
  asOfIso = null,
  tier,
  tierReport,
  tokenDirectory = [],
}: SiteHeaderProps) {
  const resolvedTier: ApiTier = tier ?? tierReport?.tier ?? "public";
  const resolvedActiveNav =
    activeLaunchpadSlug && activeNav === "dashboard" ? "launchpad" : activeNav;
  const tierLabel =
    resolvedTier === "analyst"
      ? "ANALYST KEY"
      : resolvedTier === "demo"
        ? "DEMO KEY"
        : "PUBLIC TIER";

  return (
    <header className="sticky top-0 z-40 bg-bg-surface/95 backdrop-blur-xs">
      <div className="hazard-stripe" aria-hidden="true" />
      <div className="border-b-2 border-border-strong bg-bg-surface">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="group flex items-center gap-3 focus-visible:outline-accent-amber"
            >
              <span className="inline-flex items-center gap-1.5 bg-accent-amber px-2 py-1 font-display text-xs font-bold uppercase tracking-[0.1em] text-bg-canvas">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Quarantine Command</span>
                <span className="sm:hidden">QC</span>
              </span>
              <span className="font-display text-xl font-bold uppercase tracking-[0.04em] text-text-primary transition-colors group-hover:text-accent-amber sm:text-2xl">
                Launchpad Survival
              </span>
            </Link>
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-5 font-display text-sm font-medium uppercase tracking-[0.08em] lg:flex"
          >
            <Link
              href="/#leaderboard"
              className={`border-b-2 pb-0.5 transition-colors ${
                resolvedActiveNav === "dashboard"
                  ? "border-accent-amber text-accent-amber"
                  : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              Sector Board
            </Link>
            <Link
              href="/#cohorts"
              className="border-b-2 border-transparent pb-0.5 text-text-secondary transition-colors hover:text-text-primary"
            >
              Cohort Waves
            </Link>
            <Link
              href="/#compare"
              className="border-b-2 border-transparent pb-0.5 text-text-secondary transition-colors hover:text-text-primary"
            >
              Sector Vs.
            </Link>
            <Link
              href="/#weekly-note"
              className="border-b-2 border-transparent pb-0.5 text-text-secondary transition-colors hover:text-text-primary"
            >
              Radio Dispatch
            </Link>
            <Link
              href="/#methodology"
              className="border-b-2 border-transparent pb-0.5 text-text-secondary transition-colors hover:text-text-primary"
            >
              Formula
            </Link>
          </nav>

          <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <GlobalTokenSearch tokens={tokenDirectory} />
            <div className="flex items-center gap-2 font-numeric text-[11px]">
              {solPriceUsd !== null && (
                <span className="border border-border-strong bg-bg-recessed px-2.5 py-1 text-text-primary">
                  SOL {formatPriceUsd(solPriceUsd)}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 ${
                  resolvedTier === "analyst"
                    ? "border-status-thriving/70 bg-status-thriving/10 text-status-thriving"
                    : "border-accent-amber/75 bg-accent-amber-soft text-accent-amber"
                }`}
                title={
                  asOfIso
                    ? `Latest synced snapshot: ${formatDateUtc(asOfIso, { includeTime: true })}`
                    : "No snapshot synced yet"
                }
              >
                <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{tierLabel}</span>
                {asOfIso && (
                  <span className="hidden text-text-secondary xl:inline">
                    · {formatDateUtc(asOfIso)}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
