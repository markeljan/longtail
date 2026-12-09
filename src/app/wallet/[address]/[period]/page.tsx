import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { shortAddress } from "@/components/Formatters";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WalletWrappedView } from "@/components/wrapped/WalletWrappedView";
import { getMarketWrappedData, getWalletWrappedData } from "@/lib/app-data";
import { isValidSolanaAddress, isWrappedPeriod } from "@/lib/contracts";

export const revalidate = 21600;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ address: string; period: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address, period } = await params;
  if (!isValidSolanaAddress(address) || !isWrappedPeriod(period)) {
    return { title: "Wallet Wrapped Not Found" };
  }
  const periodCap = period.charAt(0).toUpperCase() + period.slice(1);
  const title = `${shortAddress(address)} ${periodCap} Trench Wrapped`;
  const description = `Personal ${period} Solana Trench Wrapped dossier for ${address}: matched PnL, execution receipts, SPL bags, and survival score powered by CoinGecko API.`;
  const ogImage = `/api/og/wallet/${address}?period=${period}`;
  const canonical =
    period === "weekly" ? `/wallet/${address}` : `/wallet/${address}/${period}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "profile",
      url: canonical,
      siteName: "Day in the Trenches",
      title: `${title} — Day in the Trenches`,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${shortAddress(address)} ${periodCap} Trench Wrapped Card`,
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

export default async function WalletWrappedPeriodPage({ params }: Props) {
  const { address, period } = await params;
  if (!isValidSolanaAddress(address) || !isWrappedPeriod(period)) notFound();

  const [market, wallet] = await Promise.all([
    getMarketWrappedData(period),
    getWalletWrappedData(address, period),
  ]);

  return (
    <>
      <SiteHeader
        solPriceUsd={market.solPriceUsd}
        asOfIso={wallet?.asOfIso ?? market.asOfIso}
      />
      <main className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <WalletWrappedView
          walletAddress={address}
          period={period}
          data={wallet}
        />
      </main>
      <SiteFooter />
    </>
  );
}
