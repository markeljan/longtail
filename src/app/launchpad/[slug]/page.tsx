import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { CohortSurvivalChart } from "@/components/CohortSurvivalChart";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { ShareCardPreview } from "@/components/ShareCardPreview";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import {
  TrenchBucketsExplorer,
  TrenchStats,
} from "@/components/TrenchBucketsExplorer";
import { getLaunchpadPageData } from "@/lib/app-data";
import {
  LAUNCHPAD_BY_SLUG,
  SOLANA_LAUNCHPADS,
  isLaunchpadSlug,
} from "@/lib/contracts";

export const revalidate = 604800;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isLaunchpadSlug(slug)) return { title: "Launchpad not found" };
  const lp = LAUNCHPAD_BY_SLUG[slug];
  const title = `${lp.shortName} Trench Report`;
  const image = `/api/og/launchpad/${slug}`;
  return {
    title,
    description: lp.description,
    alternates: { canonical: `/launchpad/${slug}` },
    openGraph: {
      type: "website",
      url: `/launchpad/${slug}`,
      siteName: "Day in the Trenches",
      title: `${title} — Day in the Trenches`,
      description: lp.description,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${lp.shortName} Solana Launchpad Trench Survival Card`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — Day in the Trenches`,
      description: lp.description,
      images: [image],
    },
  };
}

export default async function LaunchpadPage({ params }: Props) {
  const { slug } = await params;
  if (!isLaunchpadSlug(slug)) notFound();
  const data = await getLaunchpadPageData(slug);
  if (!data) notFound();
  const { launchpad, trenchSummary } = data;
  const related = launchpad.parentLaunchpadSlug ?? launchpad.graduationDexId;

  return (
    <>
      <SiteHeader
        solPriceUsd={data.solPriceUsd}
        asOfIso={data.asOfIso}
        activeNav="launchpads"
      />
      <main className="mx-auto max-w-[1400px] space-y-8 px-4 pt-6 sm:px-6 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap gap-2 text-sm text-text-secondary"
        >
          <Link className="hover:text-accent-amber" href="/">
            Trench Wrapped
          </Link>{" "}
          / <span className="text-text-primary">{launchpad.shortName}</span>
        </nav>

        {/* Quick 13-Venue Launchpad Switcher */}
        <div
          aria-label="Solana launchpad sectors"
          className="flex flex-wrap items-center gap-1.5 border border-border-hairline bg-bg-surface p-2.5"
        >
          {SOLANA_LAUNCHPADS.map((lp) => {
            const active = lp.slug === slug;
            return (
              <Link
                key={lp.slug}
                href={`/launchpad/${lp.slug}`}
                aria-current={active ? "page" : undefined}
                className={`px-2.5 py-1 font-numeric text-xs transition-colors ${
                  active
                    ? "bg-accent-amber font-bold text-bg-canvas"
                    : "bg-bg-recessed text-text-secondary hover:text-accent-amber"
                }`}
              >
                {lp.shortName}
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="break-words font-display text-4xl font-bold uppercase sm:text-5xl">
              {launchpad.shortName} Trenches
            </h1>
            <p className="mt-3 text-text-secondary">{trenchSummary.headline}</p>
          </div>
          {related && isLaunchpadSlug(related) && (
            <Link
              className="inline-flex items-center gap-2 text-sm text-accent-amber hover:underline"
              href={`/launchpad/${related}`}
            >
              {launchpad.parentLaunchpadSlug
                ? "Bonding curve"
                : "Graduated AMM"}{" "}
              · {LAUNCHPAD_BY_SLUG[related].shortName} <ArrowRight size={15} />
            </Link>
          )}
        </div>

        <TrenchStats summary={trenchSummary} />

        <CohortSurvivalChart
          weeklyCohorts={data.weeklyCohorts}
          dailyCohorts={data.dailyCohorts}
          lockedLaunchpadLabel={launchpad.shortName}
          launchpadSlug={slug}
        />

        <TrenchBucketsExplorer
          tokens={data.trenchTokens}
          swarms={data.copycatSwarms}
        />

        <div className="max-w-3xl">
          <ShareCardPreview
            title={`${launchpad.shortName} Trench Card`}
            subtitle={trenchSummary.windowLabel}
            imagePath={`/api/og/launchpad/${slug}`}
            pagePath={`/launchpad/${slug}`}
          />
        </div>

        <CoinGeckoAttribution variant="inline" />
      </main>
      <SiteFooter />
    </>
  );
}
