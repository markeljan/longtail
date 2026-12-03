import Link from "next/link";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";

export function SiteFooter() {
  return (
    <footer className="mt-14 border-t-2 border-border-strong bg-bg-surface">
      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="bg-accent-amber px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-bg-canvas">
                Solana Onchain
              </span>
              <span className="font-display text-base font-bold uppercase tracking-[0.06em] text-text-primary">
                Launchpad Survival
              </span>
            </div>
            <CoinGeckoAttribution variant="footer" />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-numeric text-xs text-text-secondary">
            <Link href="/" className="hover:text-accent-amber">
              Sector Board
            </Link>
            <Link href="/#methodology" className="hover:text-accent-amber">
              Scoring Formula
            </Link>
            <Link href="/launchpad/pumpswap" className="hover:text-accent-amber">
              PumpSwap
            </Link>
            <Link href="/launchpad/pump-fun" className="hover:text-accent-amber">
              Pump.fun
            </Link>
            <a
              href="/api/og/cohort/latest"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-amber underline decoration-accent-amber/50 hover:text-text-primary"
            >
              Latest Cohort OG Card
            </a>
          </div>
        </div>

        <div className="mt-6 border-t border-border-hairline pt-4 text-xs text-text-muted">
          Long Tail Hackathon entry (Analytics, Data &amp; Media track). All
          figures are read from persisted database snapshots ingested from live
          CoinGecko and GeckoTerminal Solana responses—missing horizons and
          Analyst-key-gated fields are marked honestly and never fabricated.
        </div>
      </div>
    </footer>
  );
}
