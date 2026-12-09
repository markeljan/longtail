import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TraderBoardView } from "@/components/traders/TraderBoardView";
import { getMarketWrappedData, getTraderBoardData } from "@/lib/app-data";

export const revalidate = 21600;

const TITLE = "Best & Worst Solana Trench Traders";
const DESCRIPTION =
  "Leaderboard of top winning and losing Solana launchpad wallets aggregated from CoinGecko top_traders telemetry with bot filtering and zero-buy insider flags.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/traders" },
  openGraph: {
    type: "website",
    url: "/traders",
    siteName: "Day in the Trenches",
    title: `${TITLE} — Day in the Trenches`,
    description: DESCRIPTION,
    images: [
      {
        url: "/api/og/traders/weekly",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Best and Worst Solana Trench Traders Card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} — Day in the Trenches`,
    description: DESCRIPTION,
    images: ["/api/og/traders/weekly"],
  },
};

export default async function TradersPage() {
  const [market, dailyBoard, weeklyBoard, monthlyBoard] = await Promise.all([
    getMarketWrappedData("weekly"),
    getTraderBoardData("daily"),
    getTraderBoardData("weekly"),
    getTraderBoardData("monthly"),
  ]);

  return (
    <>
      <SiteHeader
        solPriceUsd={market.solPriceUsd}
        asOfIso={weeklyBoard?.asOfIso ?? market.asOfIso}
        activeNav="traders"
      />
      <main className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <TraderBoardView
          boards={{
            daily: dailyBoard,
            weekly: weeklyBoard,
            monthly: monthlyBoard,
          }}
          sampleWallets={market.sampleWallets}
        />
      </main>
      <SiteFooter />
    </>
  );
}
