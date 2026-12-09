import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { shortAddress } from "@/components/Formatters";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WalletWrappedView } from "@/components/wrapped/WalletWrappedView";
import { getMarketDayData, getWalletWrappedData } from "@/lib/app-data";
import { formatIsoDayLabel, isIsoDay, isValidSolanaAddress } from "@/lib/contracts";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ address: string }>;
  searchParams: Promise<{ day?: string }>;
};

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return { title: "Wallet Not Found" };
  }
  const sp = await searchParams;
  const day = sp?.day && isIsoDay(sp.day) ? sp.day : null;
  const dayText = day ? formatIsoDayLabel(day) : "Daily";
  const title = `${shortAddress(address)} · ${dayText} Trench Journey`;
  const description = `Personal Solana Day in the Trenches journey for ${address}: chronological PnL elevation, trade receipts, SPL bags, and survival rank powered by CoinGecko API.`;
  const ogImage = day
    ? `/api/og/wallet/${address}?day=${encodeURIComponent(day)}`
    : `/api/og/wallet/${address}`;
  return {
    title,
    description,
    alternates: { canonical: `/wallet/${address}` },
    openGraph: {
      type: "profile",
      url: `/wallet/${address}`,
      siteName: "Day in the Trenches",
      title: `${title} — Day in the Trenches`,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${shortAddress(address)} Solana Trench Journey Card`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — Day in the Trenches`,
      description,
      images: [ogImage],
    },
  };
}

export default async function WalletDayPage({ params, searchParams }: Props) {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) notFound();

  const sp = await searchParams;
  const requestedDay = sp?.day && isIsoDay(sp.day) ? sp.day : null;

  const [market, wallet] = await Promise.all([
    getMarketDayData(),
    getWalletWrappedData(address, "daily", requestedDay),
  ]);

  return (
    <>
      <SiteHeader
        solPriceUsd={market?.solPriceUsd ?? null}
        asOfIso={wallet?.asOfIso ?? market?.asOfIso ?? null}
      />
      <main className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <WalletWrappedView
          walletAddress={address}
          period="daily"
          data={wallet}
        />
      </main>
      <SiteFooter />
    </>
  );
}
