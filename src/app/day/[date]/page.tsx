import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { MarketWrappedView } from "@/components/wrapped/MarketWrappedView";
import { getMarketDayData, getReadyDays } from "@/lib/app-data";
import { formatIsoDayLabel, isIsoDay } from "@/lib/contracts";

export const revalidate = 604800;

type Props = { params: Promise<{ date: string }> };

export async function generateStaticParams() {
  try {
    const days = await getReadyDays();
    return days.map((d) => ({ date: d.date }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { date } = await params;
  if (!isIsoDay(date)) return { title: "Day Not Indexed" };
  const label = formatIsoDayLabel(date);
  const title = `${label} — Day in the Trenches`;
  const description = `Solana Trench Map & daily survival telemetry for ${label} (UTC) powered by CoinGecko API & GeckoTerminal.`;
  const ogImage = `/api/og/day/${date}`;
  return {
    title,
    description,
    alternates: { canonical: `/day/${date}` },
    openGraph: {
      type: "website",
      url: `/day/${date}`,
      siteName: "Day in the Trenches",
      title,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${label} Solana Trench Visualizer Card`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function TrenchDayPage({ params }: Props) {
  const { date } = await params;
  if (!isIsoDay(date)) notFound();

  const data = await getMarketDayData(date);
  if (!data) notFound();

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
