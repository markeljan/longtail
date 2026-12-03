import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-bg-canvas text-text-primary">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-16 sm:px-6">
        <section className="w-full border border-border-strong bg-bg-surface">
          <div className="flex items-center gap-2 border-b border-border-strong bg-bg-elevated px-5 py-3">
            <AlertTriangle className="h-4 w-4 text-status-dead" aria-hidden="true" />
            <h1 className="font-display text-lg font-bold uppercase tracking-[0.06em] text-text-primary">
              Sector or Specimen Not Found (404)
            </h1>
          </div>
          <div className="space-y-4 p-6">
            <p className="max-w-prose text-sm leading-relaxed text-text-secondary">
              The requested Solana launchpad sector or token mint is not present
              in the synced snapshot database. Verify the launchpad slug or token
              mint address, or run <code className="font-numeric text-accent-amber">bun run sync</code> to refresh snapshots.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 border border-accent-amber bg-accent-amber px-4 py-2 font-display text-sm font-bold uppercase tracking-[0.08em] text-bg-canvas transition-colors hover:bg-accent-amber/90"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Return to Quarantine Board
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
