import type { MetadataRoute } from "next";
import { getSitemapTokens } from "@/lib/app-data";
import { SOLANA_LAUNCHPADS } from "@/lib/contracts";

export const revalidate = 21600;

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
  "https://dayinthetrenches.xyz";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/wrapped/daily`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/wrapped/weekly`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/wrapped/monthly`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/traders`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    ...SOLANA_LAUNCHPADS.map((lp) => ({
      url: `${SITE_URL}/launchpad/${lp.slug}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];

  try {
    const tokens = await getSitemapTokens(80);
    for (const token of tokens) {
      entries.push({
        url: `${SITE_URL}/token/${token.tokenAddress}`,
        lastModified: token.snapshotAt ? new Date(token.snapshotAt) : now,
        changeFrequency: "daily",
        priority: 0.6,
      });
    }
  } catch {
    // Gracefully return static + launchpad routes if DB is unavailable at build time.
  }

  return entries;
}
