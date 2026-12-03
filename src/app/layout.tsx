import type { Metadata } from "next";
import { Martian_Mono, Oswald, Public_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const oswald = Oswald({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-oswald",
  display: "swap",
});

const publicSans = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-public-sans",
  display: "swap",
});

const martianMono = Martian_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-martian-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "Launchpad Survival — Solana Quarantine Command & Mortality Index",
    template: "%s — Launchpad Survival",
  },
  description:
    "Live Solana launchpad survival board tracking 1-, 7-, and 30-day token survival, outcome grades, and cohort decay from real CoinGecko onchain market data.",
  openGraph: {
    title: "Launchpad Survival — Solana Quarantine Command & Mortality Index",
    description:
      "Live Solana launchpad survival board tracking 1-, 7-, and 30-day token survival, outcome grades, and cohort decay from real CoinGecko onchain market data.",
    type: "website",
    images: [
      {
        url: "/api/og/cohort/latest",
        width: 1200,
        height: 630,
        alt: "Launchpad Survival — Latest Solana Launch Cohort Card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Launchpad Survival — Solana Quarantine Command & Mortality Index",
    description:
      "Live Solana launchpad survival board powered by CoinGecko onchain data.",
    images: ["/api/og/cohort/latest"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${oswald.variable} ${publicSans.variable} ${martianMono.variable} dark`}
    >
      <body className="min-h-screen bg-bg-canvas text-text-primary antialiased overflow-x-clip">
        {children}
        {process.env.VERCEL === "1" ? <Analytics /> : null}
      </body>
    </html>
  );
}
