import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { MarketWrappedView } from "@/components/wrapped/MarketWrappedView";
import { getMarketWrappedData } from "@/lib/app-data";

export const revalidate = 21600;

const DESCRIPTION =
  "Solana Trench Wrapped & Wallet Dossier: daily, weekly, and monthly launchpad survival rates, copycat clone swarms, candlestick receipts, and best & worst traders powered by CoinGecko API & GeckoTerminal.";

export const metadata: Metadata = {
  title: {
    absolute: "Day in the Trenches — Solana Trench Wrapped & Wallet Dossier",
  },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Day in the Trenches",
    title: "Day in the Trenches — Solana Trench Wrapped & Wallet Dossier",
    description: DESCRIPTION,
    images: [
      {
        url: "/api/og/wrapped/weekly",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Day in the Trenches — Weekly Solana Trench Wrapped Card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Day in the Trenches — Solana Trench Wrapped & Wallet Dossier",
    description: DESCRIPTION,
    images: [
      {
        url: "/api/og/wrapped/weekly",
        width: 1200,
        height: 630,
        alt: "Day in the Trenches — Weekly Solana Trench Wrapped Card",
      },
    ],
  },
};

export default async function HomePage() {
  const data = await getMarketWrappedData("weekly");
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
