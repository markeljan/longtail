import Link from "next/link";
import { BrandMark } from "./BrandMark";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";

export function SiteFooter() {
  return (
    <footer className="mt-14 border-t border-border-strong bg-bg-surface">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-4 py-7 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-text-primary hover:text-accent-amber"
          >
            <BrandMark className="size-6 shrink-0" />
            <span>Launchpad Survival</span>
          </Link>
          <CoinGeckoAttribution variant="compact" />
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-secondary [&_a:hover]:text-accent-amber"
        >
          <Link href="/">Day Replay</Link>
          <Link href="/?mode=report">Trench Report</Link>
          <Link href="/launchpad/pump-fun">Pump.fun</Link>
          <Link href="/launchpad/pumpswap">PumpSwap</Link>
          <a
            href="/api/og/cohort/latest"
            target="_blank"
            rel="noopener noreferrer"
          >
            Daily Trench Card PNG
          </a>
        </nav>
      </div>
    </footer>
  );
}
