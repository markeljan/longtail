import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink, Layers, ShieldCheck } from "lucide-react";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import {
  formatCount,
  formatPct,
  formatScore,
  formatSymbol,
  formatUsd,
  shortAddress,
} from "@/components/Formatters";
import { ShareCardPreview } from "@/components/ShareCardPreview";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { HoldersChart } from "@/components/charts/HoldersChart";
import { TokenTradersArena } from "@/components/visualizer/TokenTradersArena";
import { getTokenPageData } from "@/lib/app-data";

export const revalidate = 604800;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ address: string }> };

const labels = {
  survivor: "SURVIVOR",
  rug: "RUGGED",
  copycat: "COPYCAT CLONE",
  dead: "DEAD POOL",
  zombie: "ZOMBIE",
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) return { title: "Token not found" };
  const sym = formatSymbol(data.trenchToken.symbol);
  const pageTitle = `${sym} · ${labels[data.trenchToken.verdict]}`;
  const ogImage = `/api/og/token/${address}`;
  return {
    title: pageTitle,
    description: data.trenchToken.verdictReason,
    alternates: { canonical: `/token/${address}` },
    openGraph: {
      type: "article",
      url: `/token/${address}`,
      siteName: "Day in the Trenches",
      title: `${pageTitle} — Day in the Trenches`,
      description: data.trenchToken.verdictReason,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${pageTitle} on ${data.launchpad.shortName}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${pageTitle} — Day in the Trenches`,
      description: data.trenchToken.verdictReason,
      images: [ogImage],
    },
  };
}

export default async function TokenDetailPage({ params }: Props) {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) notFound();
  const { token, trenchToken: intel, launchpad, cloneSiblings } = data;
  const symbol = formatSymbol(intel.symbol);
  const security = token.securityAndHolders;
  const authority = (status: "yes" | "no" | null | undefined) =>
    status === "yes" ? "Enabled" : status === "no" ? "Revoked" : "—";
  const graduation = security?.graduationPct;
  const bonding =
    security?.graduationCompleted !== true &&
    graduation != null &&
    graduation < 100;
  const panel =
    "min-w-0 rounded-2xl border border-slate-700/70 bg-[#0b111b] p-4 sm:p-5";

  return (
    <>
      <SiteHeader solPriceUsd={data.solPriceUsd} asOfIso={data.asOfIso} />
      <main className="mx-auto max-w-[1400px] space-y-5 px-4 pt-5 pb-8 sm:px-6 lg:px-8">
        <TokenTradersArena
          key={token.tokenAddress}
          token={token}
          launchpad={launchpad.shortName}
          verdict={intel.verdict}
          bonding={bonding}
          topTraders={data.topTraders ?? []}
          dailyOhlcv={data.dailyOhlcv}
          hourlyOhlcv={data.hourlyOhlcv}
          initialTrades={data.liveTrades}
        />

        <section className={panel} aria-label="Token intel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Token Intel
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                <span className="font-semibold text-amber-200">
                  {labels[intel.verdict]}
                </span>
                {intel.tooNewToCall && " · Provisional"} · {intel.verdictReason}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs text-slate-300">
              <Link
                className="hover:text-emerald-300"
                href={`/launchpad/${launchpad.slug}`}
              >
                {launchpad.shortName}
              </Link>
              <a
                className="inline-flex items-center gap-1 hover:text-emerald-300"
                href={`https://solscan.io/token/${address}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Solscan <ExternalLink size={11} />
              </a>
              <a
                className="inline-flex items-center gap-1 hover:text-emerald-300"
                href={`https://www.geckoterminal.com/solana/pools/${intel.poolAddress}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                GeckoTerminal <ExternalLink size={11} />
              </a>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 sm:grid-cols-4">
            {[
              ["Score", formatScore(intel.score)],
              ["Peak valuation", formatUsd(intel.peakValuationUsd)],
              ["Holders", formatCount(intel.holdersCount)],
              ["Contract", shortAddress(address, 7, 6)],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd
                  title={label === "Contract" ? address : undefined}
                  className="mt-1 break-all font-numeric text-sm text-white"
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {(intel.tooNewToCall || intel.dataWarnings.length > 0) && (
            <details className="mt-4 rounded-lg border border-amber-400/30 bg-amber-950/35 p-3 text-xs text-amber-100">
              <summary className="cursor-pointer">
                <AlertTriangle size={13} className="mr-1 inline" /> Data caveats
              </summary>
              <ul className="mt-2 list-inside list-disc space-y-1">
                {intel.tooNewReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
                {intel.dataWarnings.map(({ kind, message }) => (
                  <li key={kind}>{message}</li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
          <HoldersChart
            points={data.holdersChart ?? []}
            title="30-day Holder Curve"
            symbol={intel.symbol}
          />
          <section className={panel}>
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <ShieldCheck size={18} className="text-emerald-300" /> Security
              Checks
            </h2>
            <dl className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ["Mint authority", authority(security?.mintAuthority)],
                ["Freeze authority", authority(security?.freezeAuthority)],
                ["Top 10 share", formatPct(security?.top10HolderPct)],
                ["Developer share", formatPct(security?.developerHoldingPct)],
                ["Liquidity locked", formatPct(token.lockedLiquidityPct)],
                [
                  "Honeypot flag",
                  security?.isHoneypot == null
                    ? "—"
                    : security.isHoneypot
                      ? "Flagged"
                      : "Clear",
                ],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-[#070a10] p-2.5">
                  <dt className="text-xs text-slate-400">{label}</dt>
                  <dd className="mt-1 font-numeric text-sm text-white">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-slate-800 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>Launchpad Graduation</span>
                <span className="font-numeric text-emerald-300">
                  {security?.graduationCompleted
                    ? "Graduated"
                    : formatPct(graduation)}
                </span>
              </div>
              {graduation != null && Number.isFinite(graduation) && (
                <div
                  role="progressbar"
                  aria-label="Launchpad graduation"
                  aria-valuenow={Math.max(0, Math.min(100, graduation))}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-lime-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, graduation))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          </section>
          {cloneSiblings.length > 0 && (
            <section className={panel}>
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-amber-200">
                <Layers size={18} /> Clone Swarm Alert
              </h2>
              <p className="my-2 text-sm text-slate-400">
                Other launches sharing {symbol}
              </p>
              <ul className="flex flex-wrap gap-2">
                {cloneSiblings.map((clone) => (
                  <li key={clone.tokenAddress}>
                    <Link
                      className="inline-block rounded-lg border border-amber-400/30 bg-amber-950/30 px-2.5 py-1.5 text-xs text-amber-100 hover:border-amber-300"
                      href={`/token/${clone.tokenAddress}`}
                    >
                      {clone.launchpadName} · {shortAddress(clone.tokenAddress)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div
            className={
              cloneSiblings.length ? "min-w-0" : "min-w-0 lg:col-span-2"
            }
          >
            <ShareCardPreview
              title={`${symbol} Token Autopsy Card`}
              subtitle={`${launchpad.shortName} · ${labels[intel.verdict]}`}
              imagePath={`/api/og/token/${address}`}
              pagePath={`/token/${address}`}
            />
          </div>
        </div>
        <CoinGeckoAttribution variant="inline" />
      </main>
      <SiteFooter />
    </>
  );
}
