import type { Metadata, Viewport } from "next";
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

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
  "https://dayinthetrenches.vercel.app";

const SITE_NAME = "A Day in the Trenches — Launchpad Survival";
const SITE_DESCRIPTION =
  "Watch a 24-hour Solana launchpad survival replay, inspect rugs, duplicate-ticker copycat swarms, dead pools, and rare survivors powered by real CoinGecko API & GeckoTerminal data.";

export const viewport: Viewport = {
  themeColor: "#0d100d",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Launchpad Survival",
  title: {
    default: SITE_NAME,
    template: "%s — Launchpad Survival",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Solana",
    "Solana trenches",
    "launchpad survival",
    "Pump.fun",
    "PumpSwap",
    "Raydium LaunchLab",
    "Meteora DBC",
    "token rug tracker",
    "copycat tokens",
    "CoinGecko API",
    "GeckoTerminal",
    "onchain analytics",
  ],
  authors: [{ name: "Launchpad Survival" }],
  creator: "Launchpad Survival",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", type: "image/svg+xml" },
    ],
    shortcut: "/icon.svg",
    apple: [{ url: "/apple-icon", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "Launchpad Survival",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/api/og/cohort/latest",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "A Day in the Trenches — Live Solana Launchpad Survival Report Card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/api/og/cohort/latest",
        width: 1200,
        height: 630,
        alt: "A Day in the Trenches — Live Solana Launchpad Survival Report Card",
      },
    ],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  alternateName: "Launchpad Survival",
  url: SITE_URL,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  description: SITE_DESCRIPTION,
  isAccessibleForFree: true,
  provider: {
    "@type": "Organization",
    name: "Launchpad Survival",
    url: SITE_URL,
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        {children}
        {process.env.VERCEL === "1" ? <Analytics /> : null}
      </body>
    </html>
  );
}
