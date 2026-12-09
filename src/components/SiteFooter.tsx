import Link from "next/link";
import { BrandMark } from "./BrandMark";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";

export function SiteFooter() {
  return (
    <footer className="mt-14 border-t border-border-strong bg-bg-surface">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-4 px-4 py-7 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-text-primary hover:text-accent-amber"
          >
            <BrandMark className="size-6 shrink-0" />
            <span>Day in the Trenches</span>
          </Link>
          <CoinGeckoAttribution variant="footer" />
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-secondary [&_a:hover]:text-accent-amber"
        >
          <Link href="/">Home</Link>
          <Link href="/wrapped/daily">Daily Wrapped</Link>
          <Link href="/wrapped/weekly">Weekly Wrapped</Link>
          <Link href="/wrapped/monthly">Monthly Wrapped</Link>
          <Link href="/traders">Best &amp; Worst Traders</Link>
          <Link href="/launchpad/pump-fun">Launchpads</Link>
          <a
            href="/api/og/wrapped/weekly"
            target="_blank"
            rel="noopener noreferrer"
          >
            Weekly Card PNG
          </a>
        </nav>
      </div>
    </footer>
  );
}
