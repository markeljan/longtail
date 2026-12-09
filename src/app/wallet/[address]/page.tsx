import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { shortAddress } from "@/components/Formatters";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WalletWrappedView } from "@/components/wrapped/WalletWrappedView";
import { getMarketWrappedData, getWalletWrappedData } from "@/lib/app-data";
import { isValidSolanaAddress } from "@/lib/contracts";

export const revalidate = 21600;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ address: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return { title: "Wallet Not Found" };
  }
  const title = `${shortAddress(address)} Weekly Trench Wrapped`;
  const description = `Personal Solana Trench Wrapped dossier for ${address}: matched PnL, trade receipts, holder curves, SPL bags, and survival score powered by CoinGecko API.`;
  const ogImage = `/api/og/wallet/${address}?period=weekly`;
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
          alt: `${shortAddress(address)} Solana Trench Wrapped Card`,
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

export default async function WalletWrappedDefaultPage({ params }: Props) {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) notFound();

  const [market, wallet] = await Promise.all([
    getMarketWrappedData("weekly"),
    getWalletWrappedData(address, "weekly"),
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
          period="weekly"
          data={wallet}
        />
      </main>
      <SiteFooter />
    </>
  );
}
