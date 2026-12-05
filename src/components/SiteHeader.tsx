import Link from "next/link";
import type { TokenDirectoryEntry } from "@/lib/contracts";
import { BrandMark } from "./BrandMark";
import { formatDateUtc, formatPriceUsd } from "./Formatters";
import { GlobalTokenSearch } from "./GlobalTokenSearch";

export function SiteHeader({
  solPriceUsd,
  asOfIso,
  tokenDirectory = [],
}: {
  solPriceUsd?: number | null;
  asOfIso?: string | null;
  tokenDirectory?: TokenDirectoryEntry[];
}) {
  return (
    <header className="relative z-30 border-b border-border-strong bg-bg-surface">
      <div className="hazard-stripe" aria-hidden="true" />
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-lg font-bold tracking-wide sm:text-xl"
        >
          <span className="flex items-center gap-2.5 whitespace-nowrap">
            <BrandMark className="size-7 shrink-0 sm:size-8" />
            LAUNCHPAD SURVIVAL
          </span>
          <span className="whitespace-nowrap bg-bg-elevated px-2 py-1 font-numeric text-[11px] text-accent-amber sm:text-xs">
            SOLANA TRENCHES
          </span>
        </Link>
        <nav
          aria-label="Primary"
          className="flex gap-4 text-sm text-text-secondary"
        >
          <Link className="hover:text-accent-amber" href="/">
            Day Replay
          </Link>
          <Link className="hover:text-accent-amber" href="/?mode=report">
            Trench Report
          </Link>
        </nav>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-1 lg:justify-end">
          <GlobalTokenSearch tokens={tokenDirectory} />
          <span className="bg-bg-recessed px-2 py-1 font-numeric text-xs">
            SOL {formatPriceUsd(solPriceUsd)}
          </span>
          <span
            title="Latest snapshot"
            className="bg-bg-recessed px-2 py-1 font-numeric text-xs text-text-secondary"
          >
            {formatDateUtc(asOfIso, { includeTime: true })}
          </span>
        </div>
      </div>
    </header>
  );
}
