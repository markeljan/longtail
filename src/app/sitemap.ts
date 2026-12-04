import type { MetadataRoute } from "next";
import { SOLANA_LAUNCHPADS } from "@/lib/contracts";
import { getStorage } from "@/lib/storage";

export const dynamic = "force-dynamic";

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
  "https://dayinthetrenches.vercel.app";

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
      url: `${SITE_URL}/?mode=report`,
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
    const storage = getStorage();
    await storage.init();
    const tokens = await storage.listTokensWithOutcomes({ limit: 80 });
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
