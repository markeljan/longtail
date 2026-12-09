import Link from "next/link";
import { BrandMark } from "./BrandMark";
import { formatDateUtc, formatPriceUsd } from "./Formatters";
import { GlobalTokenSearch } from "./GlobalTokenSearch";

export type PrimaryNavKey = "wrapped" | "traders" | "launchpads" | "report";

const NAV_ITEMS: ReadonlyArray<{
  key: PrimaryNavKey;
  href: string;
  label: string;
}> = [
  { key: "wrapped", href: "/", label: "Wrapped" },
  { key: "traders", href: "/traders", label: "Traders" },
  { key: "launchpads", href: "/launchpad/pump-fun", label: "Launchpads" },
  { key: "report", href: "/wrapped/daily", label: "Report" },
];

export function SiteHeader({
  solPriceUsd,
  asOfIso,
  activeNav,
}: {
  solPriceUsd?: number | null;
  asOfIso?: string | null;
  activeNav?: PrimaryNavKey;
}) {
  return (
    <header className="relative z-30 border-b border-border-strong bg-bg-surface">
      <div className="hazard-stripe" aria-hidden="true" />
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-lg font-bold tracking-wide sm:text-xl"
        >
          <span className="flex items-center gap-2.5 whitespace-nowrap text-text-primary">
            <BrandMark className="size-7 shrink-0 sm:size-8" />
            DAY IN THE TRENCHES
          </span>
          <span className="whitespace-nowrap border border-accent-amber/50 bg-accent-amber-soft px-2 py-0.5 font-numeric text-[10px] font-semibold tracking-wider text-accent-amber sm:text-[11px]">
            SOLANA WRAPPED
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="flex flex-wrap items-center gap-4 text-sm text-text-secondary"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`border-b-2 py-1 transition-colors ${
                  isActive
                    ? "border-accent-amber font-semibold text-text-primary"
                    : "border-transparent hover:text-accent-amber"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-1 lg:justify-end">
          <GlobalTokenSearch />
          <span className="border border-border-hairline bg-bg-recessed px-2 py-1 font-numeric text-xs text-text-primary">
            SOL {formatPriceUsd(solPriceUsd)}
          </span>
          <span
            title="Latest synced CoinGecko snapshot"
            className="inline-flex items-center gap-1.5 border border-border-hairline bg-bg-recessed px-2 py-1 font-numeric text-xs text-text-secondary"
          >
            <span
              aria-hidden="true"
              className="telemetry-pulse inline-block h-1.5 w-1.5 bg-status-thriving"
            />
            {formatDateUtc(asOfIso, { includeTime: true })}
          </span>
        </div>
      </div>
    </header>
  );
}
