import type { Metadata } from "next";
import { SimulationShell } from "@/components/sim/SimulationShell";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getDashboardData } from "@/lib/app-data";

export const dynamic = "force-dynamic";
const title = "A Day in the Trenches";
const description =
  "Replay Solana launches by UTC launch time and inspect the survivors, rugged pools and duplicate tickers in synced CoinGecko and GeckoTerminal snapshots.";
export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    images: [{ url: "/api/og/cohort/latest", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/api/og/cohort/latest"],
  },
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; sector?: string }>;
}) {
  const [data, params] = await Promise.all([getDashboardData(), searchParams]);
  return (
    <>
      <SiteHeader
        solPriceUsd={data.solPriceUsd}
        asOfIso={data.asOfIso}
        tokenDirectory={data.tokenDirectory}
      />
      <main className="mx-auto max-w-[1400px] space-y-6 px-4 pt-5 sm:px-6 lg:px-8">
        <SimulationShell
          tokens={data.trenchTokens}
          rows={data.launchpadTrenchRows}
          summary={data.trenchSummary}
          swarms={data.copycatSwarms}
          formula={data.formulaSpec}
          initialMode={params.mode}
          initialSector={params.sector}
        />
      </main>
      <SiteFooter />
    </>
  );
}
