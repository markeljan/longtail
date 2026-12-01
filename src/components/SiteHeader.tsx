"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Radio } from "lucide-react";
import {
  SOLANA_LAUNCHPADS,
  type ApiTier,
  type LaunchpadSlug,
  type TierCapabilityReport,
} from "@/lib/contracts";
import { formatDateUtc, formatPriceUsd } from "./Formatters";

interface SiteHeaderProps {
  asOfIso: string | null;
  solPriceUsd?: number | null;
  tierReport: TierCapabilityReport;
  activeLaunchpadSlug?: LaunchpadSlug;
}

const TIER_BADGE: Record<
  ApiTier,
  { label: string; classes: string; title: string }
> = {
  public: {
    label: "Public / Keyless Tier",
    classes:
      "border-status-zombie/30 bg-status-zombie/10 text-status-zombie",
    title:
      "Running on public keyless CoinGecko & GeckoTerminal endpoints. Add COINGECKO_API_KEY to unlock Analyst endpoints.",
  },
  demo: {
    label: "Demo Tier",
    classes:
      "border-status-surviving/30 bg-status-surviving/10 text-status-surviving",
    title:
      "Running on CoinGecko Demo API tier. Upgrade to Analyst key for megafilter cohorts & top-40 holder tables.",
  },
  analyst: {
    label: "Analyst Tier",
    classes:
      "border-status-thriving/30 bg-status-thriving/10 text-status-thriving",
    title: "Full CoinGecko Analyst tier active.",
  },
};

export function SiteHeader({
  asOfIso,
  solPriceUsd,
  tierReport,
  activeLaunchpadSlug,
}: SiteHeaderProps) {
  const router = useRouter();
  const tierMeta = TIER_BADGE[tierReport.tier];

  return (
    <header className="sticky top-0 z-40 border-b border-border-hairline bg-bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="group flex items-center gap-2.5 focus:outline-none"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-strong bg-bg-surface shadow-sm transition-colors group-hover:border-status-surviving/60">
              <svg
                width="18"
                height="18"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 9H10L13.5 19L18 14L22 21H28"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="10" cy="9" r="2.2" fill="#10b981" />
                <circle cx="22" cy="21" r="2.2" fill="#f59e0b" />
                <circle cx="28" cy="21" r="2.2" fill="#f43f5e" />
              </svg>
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-semibold tracking-tight text-text-primary sm:text-base">
                  Launchpad Survival
                </span>
                <span className="hidden rounded border border-border-hairline bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-text-muted sm:inline-block">
                  Solana Index
                </span>
              </div>
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
                Cohort &amp; Liquidity Mortality Research
              </p>
            </div>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 sm:gap-1.5"
          >
            <Link
              href="/"
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary"
            >
              Dashboard
            </Link>
            <Link
              href="/#weekly-note"
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary"
            >
              Weekly Note
            </Link>
            <Link
              href="/#methodology"
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary"
            >
              Methodology
            </Link>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <label htmlFor="launchpad-switcher" className="sr-only">
              Jump to launchpad
            </label>
            <select
              id="launchpad-switcher"
              value={activeLaunchpadSlug ?? ""}
              onChange={(e) => {
                const next = e.target.value;
                if (next) {
                  router.push(`/launchpad/${next}`);
                }
              }}
              className="h-7 appearance-none rounded-md border border-border-hairline bg-bg-surface py-0 pl-2.5 pr-7 text-xs font-medium text-text-primary transition-colors hover:border-border-strong focus:border-status-surviving focus:outline-none"
            >
              <option value="" disabled>
                Launchpad view…
              </option>
              {SOLANA_LAUNCHPADS.map((lp) => (
                <option key={lp.slug} value={lp.slug}>
                  {lp.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
          </div>

          {solPriceUsd !== undefined ? (
            <div
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-hairline bg-bg-surface px-2.5 text-xs"
              title="Solana (SOL) spot price from CoinGecko"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                SOL
              </span>
              <span className="font-numeric font-medium text-text-primary">
                {formatPriceUsd(solPriceUsd)}
              </span>
            </div>
          ) : null}

          <div
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-hairline bg-bg-surface px-2.5 text-xs"
            title="Latest local SQLite snapshot timestamp"
          >
            <Radio
              className={`h-3 w-3 ${
                asOfIso ? "text-status-thriving" : "text-text-muted"
              }`}
              aria-hidden="true"
            />
            <span className="font-numeric text-[11px] text-text-secondary">
              {asOfIso
                ? formatDateUtc(asOfIso, { includeTime: true })
                : "No sync yet"}
            </span>
          </div>

          <Link
            href="/#api-tiers"
            title={tierMeta.title}
            className={`inline-flex h-7 items-center rounded-md border px-2.5 text-[11px] font-medium transition-opacity hover:opacity-90 ${tierMeta.classes}`}
          >
            {tierMeta.label}
          </Link>
        </div>
      </div>
    </header>
  );
}
