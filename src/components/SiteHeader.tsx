import Link from "next/link";
import { Activity } from "lucide-react";
import type { TokenDirectoryEntry } from "@/lib/contracts";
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
          className="flex items-center gap-2.5 font-display text-xl font-bold tracking-wide"
        >
          <Activity className="size-7 text-accent-amber" aria-hidden />
          LAUNCHPAD SURVIVAL
          <span className="bg-bg-elevated px-2 py-1 font-numeric text-xs text-accent-amber">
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
        <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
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
