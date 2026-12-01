import Link from "next/link";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border-hairline bg-bg-surface/40">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-text-primary">
            <span className="font-display">Launchpad Survival</span>
            <span className="text-text-muted">•</span>
            <span className="text-text-secondary">
              Solana Token Cohort &amp; Liquidity Mortality Index
            </span>
          </div>
          <CoinGeckoAttribution variant="footer" />
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-text-muted">
          <Link href="/" className="hover:text-text-primary">
            Dashboard
          </Link>
          <Link href="/#methodology" className="hover:text-text-primary">
            Scoring Methodology
          </Link>
          <Link href="/#weekly-note" className="hover:text-text-primary">
            Weekly Research Note
          </Link>
          <a
            href="/api/og/cohort/latest"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-text-primary"
          >
            Latest Cohort OG Card
          </a>
        </div>
      </div>
    </footer>
  );
}
