import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 py-20 text-center">
      <div className="rounded-xl border border-border-hairline bg-bg-surface p-8 sm:p-10">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-status-dead">
          404 • Record Not Found
        </p>
        <h1 className="font-display mt-3 text-2xl font-semibold text-text-primary sm:text-3xl">
          Launchpad or Token Not Indexed
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">
          The requested Solana launchpad slug or token mint address was not
          found in the current local SQLite snapshot. Verify the address or run{" "}
          <code className="rounded border border-border-hairline bg-bg-elevated px-1.5 py-0.5 font-mono text-xs text-text-primary">
            bun run sync
          </code>{" "}
          to ingest fresh CoinGecko pool data.
        </p>

        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md border border-border-strong bg-bg-elevated px-4 py-2 text-xs font-medium text-text-primary transition-colors hover:border-status-surviving/60 hover:text-status-surviving"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Launchpad Survival Index</span>
          </Link>
        </div>

        <div className="mt-6 flex justify-center border-t border-border-hairline pt-4">
          <CoinGeckoAttribution variant="inline" />
        </div>
      </div>
    </main>
  );
}
