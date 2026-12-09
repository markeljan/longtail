import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { MarketWrappedView } from "@/components/wrapped/MarketWrappedView";
import { getMarketWrappedData } from "@/lib/app-data";
import { isWrappedPeriod, type WrappedPeriod } from "@/lib/contracts";

export const revalidate = 21600;

export function generateStaticParams(): Array<{ period: WrappedPeriod }> {
  return [{ period: "daily" }, { period: "weekly" }, { period: "monthly" }];
}

type Props = { params: Promise<{ period: string }> };

const LABELS: Readonly<Record<WrappedPeriod, string>> = {
  daily: "Daily Trench Wrapped",
  weekly: "Weekly Trench Wrapped",
  monthly: "Monthly Trench Wrapped",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { period } = await params;
  if (!isWrappedPeriod(period)) {
    return { title: "Wrapped Period Not Found" };
  }
  const label = LABELS[period];
  const description = `${label}: live Solana launchpad survival rates, hero survivors, rugs, clone swarms, and top/worst traders powered by CoinGecko API & GeckoTerminal.`;
  const ogImage = `/api/og/wrapped/${period}`;
  return {
    title: label,
    description,
    alternates: { canonical: `/wrapped/${period}` },
    openGraph: {
      type: "website",
      url: `/wrapped/${period}`,
      siteName: "Day in the Trenches",
      title: `${label} — Day in the Trenches`,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${label} — Solana Dispatch Card`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${label} — Day in the Trenches`,
      description,
      images: [ogImage],
    },
  };
}

export default async function WrappedPeriodPage({ params }: Props) {
  const { period } = await params;
  if (!isWrappedPeriod(period)) notFound();
  const data = await getMarketWrappedData(period);

  return (
    <>
      <SiteHeader
        solPriceUsd={data.solPriceUsd}
        asOfIso={data.asOfIso}
        activeNav={period === "daily" ? "report" : "wrapped"}
      />
      <main className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <MarketWrappedView data={data} />
      </main>
      <SiteFooter />
    </>
  );
}
