import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "A Day in the Trenches — Launchpad Survival",
    short_name: "The Trenches",
    description:
      "24-hour Solana launchpad survival replay, rug & copycat clone forensics, and daily Trench Report powered by CoinGecko API and GeckoTerminal.",
    start_url: "/",
    display: "standalone",
    background_color: "#0d100d",
    theme_color: "#0d100d",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
