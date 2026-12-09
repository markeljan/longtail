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
  "https://dayinthetrenches.xyz";

const SITE_NAME = "Day in the Trenches — Daily Solana Trench Visualizer";
const SITE_DESCRIPTION =
  "Daily Solana Trench Warfare Visualizer: explore today and indexed UTC days of launchpad survival, live token traders, copycat swarms, and personal wallet journeys powered by CoinGecko API & GeckoTerminal.";

export const viewport: Viewport = {
  themeColor: "#0d100d",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Day in the Trenches",
  title: {
    default: SITE_NAME,
    template: "%s — Day in the Trenches",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Solana",
    "Solana Trench Wrapped",
    "Solana wallet PnL",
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
  authors: [{ name: "Day in the Trenches" }],
  creator: "Day in the Trenches",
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
    siteName: "Day in the Trenches",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/api/og/wrapped/daily",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Day in the Trenches — Daily Solana Trench Visualizer Card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/api/og/wrapped/daily",
        width: 1200,
        height: 630,
        alt: "Day in the Trenches — Daily Solana Trench Visualizer Card",
      },
    ],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  alternateName: "Day in the Trenches",
  url: SITE_URL,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  description: SITE_DESCRIPTION,
  isAccessibleForFree: true,
  provider: {
    "@type": "Organization",
    name: "Day in the Trenches",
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
      <body className="min-h-screen overflow-x-clip bg-bg-canvas text-text-primary antialiased">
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
