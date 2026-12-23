import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { MarketWrappedView } from "@/components/wrapped/MarketWrappedView";
import { getMarketDayData, getMarketWrappedData } from "@/lib/app-data";

export const revalidate = 604800;

const DESCRIPTION =
  "Day in the Trenches — Daily Solana Trench Warfare Visualizer: explore today and past indexed UTC days of launchpad survival, live token traders, copycat clone swarms, and personal wallet journeys powered by CoinGecko API & GeckoTerminal.";

export const metadata: Metadata = {
  title: {
    absolute: "Day in the Trenches — Daily Solana Trench Visualizer",
  },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Day in the Trenches",
    title: "Day in the Trenches — Daily Solana Trench Visualizer",
    description: DESCRIPTION,
    images: [
      {
        url: "/api/og/wrapped/daily",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Day in the Trenches — Daily Solana Trench Visualizer Card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Day in the Trenches — Daily Solana Trench Visualizer",
    description: DESCRIPTION,
    images: [
      {
        url: "/api/og/wrapped/daily",
        width: 1200,
        height: 630,
        alt: "Day in the Trenches — Daily Solana Trench Visualizer Card",
      },
    ],
  },
};

export default async function HomePage() {
  const data = (await getMarketDayData()) ?? (await getMarketWrappedData("daily"));
  return (
    <>
      <SiteHeader
        solPriceUsd={data.solPriceUsd}
        asOfIso={data.asOfIso}
        activeNav="wrapped"
      />
      <main className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <MarketWrappedView data={data} />
      </main>
      <SiteFooter />
    </>
  );
}
