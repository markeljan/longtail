import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TraderBoardView } from "@/components/traders/TraderBoardView";
import { getMarketDayData, getTraderBoardByDay } from "@/lib/app-data";
import { isIsoDay } from "@/lib/contracts";

export const dynamic = "force-dynamic";

const TITLE = "Best & Worst Solana Trench Traders";
const DESCRIPTION =
  "Daily leaderboard of top winning and losing Solana launchpad wallets aggregated from CoinGecko top_traders telemetry with bot filtering, zero-buy insider flags, and Pump.fun / FOMO handles.";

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
        url: "/api/og/traders/daily",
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
    images: ["/api/og/traders/daily"],
  },
};

export default async function TradersPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string }>;
}) {
  const sp = await searchParams;
  const requestedDay = sp?.day && isIsoDay(sp.day) ? sp.day : null;
  const [market, board] = await Promise.all([
    getMarketDayData(requestedDay).then((m) => m ?? getMarketDayData()),
    getTraderBoardByDay(requestedDay),
  ]);

  return (
    <>
      <SiteHeader
        solPriceUsd={market?.solPriceUsd ?? null}
        asOfIso={board?.asOfIso ?? market?.asOfIso ?? null}
        activeNav="traders"
      />
      <main className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <TraderBoardView
          board={board}
          sampleWallets={market?.sampleWallets ?? []}
        />
      </main>
      <SiteFooter />
    </>
  );
}
