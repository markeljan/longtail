import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink, Layers } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { TokenOhlcvChart } from "@/components/TokenOhlcvChart";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { VerdictBadge } from "@/components/TrenchBucketsExplorer";
import {
  formatCount,
  formatPct,
  formatScore,
  formatUsd,
  shortAddress,
} from "@/components/Formatters";
import { getTokenPageData } from "@/lib/app-data";
import type { TokenPageData } from "@/lib/contracts";
import {
  HEADLINE_SURVIVOR_RULES,
  getHeadlineSurvivorBlockers,
} from "@/lib/scoring/trench";

export const revalidate = 21600;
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
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) return { title: "Token not found" };
  const pageTitle = `$${data.trenchToken.symbol} · ${labels[data.trenchToken.verdict]}`;
  const ogImage = `/api/og/launchpad/${data.launchpad.slug}`;
  return {
    title: pageTitle,
    description: data.trenchToken.verdictReason,
    alternates: { canonical: `/token/${address}` },
    openGraph: {
      type: "article",
      url: `/token/${address}`,
      siteName: "Launchpad Survival",
      title: `${pageTitle} — Launchpad Survival`,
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
      title: `${pageTitle} — Launchpad Survival`,
      description: data.trenchToken.verdictReason,
      images: [ogImage],
    },
  };
}

export default async function TokenDetailPage({ params }: Props) {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) notFound();
  const { token, trenchToken: t, launchpad, cloneSiblings } = data;
  return (
    <>
      <SiteHeader
        tokenDirectory={data.tokenDirectory}
        solPriceUsd={data.solPriceUsd}
        asOfIso={data.asOfIso}
      />
      <main className="mx-auto max-w-[1200px] space-y-7 px-4 pt-6 sm:px-6 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap gap-2 text-sm text-text-secondary"
        >
          <Link href="/">Day Replay</Link> /{" "}
          <Link href={`/launchpad/${launchpad.slug}`}>
            {launchpad.shortName}
          </Link>{" "}
          / <span className="break-all">${t.symbol}</span>
        </nav>
        <section className="bg-bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="break-all font-display text-4xl font-bold sm:text-5xl">
              ${t.symbol}
            </h1>
            <VerdictBadge verdict={t.verdict} label={labels[t.verdict]} />
            {t.tooNewToCall && (
              <span className="inline-flex w-fit shrink-0 border border-current px-2 py-0.5 font-numeric text-xs font-semibold tracking-wide text-accent-amber">
                TOO NEW TO CALL
              </span>
            )}
          </div>
          <p className="mt-4 max-w-prose text-lg">{t.verdictReason}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-secondary">
            <span className="min-w-0 break-all font-numeric">{address}</span>
            <a
              href={`https://solscan.io/token/${address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent-amber"
            >
              Solscan <ExternalLink size={12} />
            </a>
            <a
              href={`https://www.geckoterminal.com/solana/pools/${t.poolAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent-amber"
            >
              GeckoTerminal <ExternalLink size={12} />
            </a>
          </div>
        </section>
        <TokenCaveats data={data} />
        {cloneSiblings.length > 0 && (
          <section className="space-y-2">
            <h2 className="flex items-center gap-2 font-display text-2xl">
              <Layers className="size-5 text-accent-amber" />
              Clone Swarm Alert
            </h2>
            <p className="text-sm text-text-secondary">
              Other launches sharing ${t.symbol}
            </p>
            <ul className="flex flex-wrap gap-2">
              {cloneSiblings.map((s) => (
                <li key={s.tokenAddress}>
                  <Link
                    className="inline-flex gap-2 bg-bg-elevated px-3 py-2 text-xs hover:text-accent-amber"
                    href={`/token/${s.tokenAddress}`}
                  >
                    {s.launchpadName} · {shortAddress(s.tokenAddress)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <dl className="grid grid-cols-2 gap-px bg-border-hairline sm:grid-cols-4">
          {[
            ["Liquidity", formatUsd(t.reserveUsd)],
            ["24h Volume", formatUsd(t.volume24hUsd)],
            [
              "FDV / Peak",
              `${formatUsd(token.fdvUsd)} / ${formatUsd(t.peakValuationUsd)}`,
            ],
            [
              "Holders / Score",
              `${formatCount(t.holdersCount)} / ${formatScore(t.score)}${t.tooNewToCall ? " (provisional)" : ""}`,
            ],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 bg-bg-surface p-4">
              <dt className="text-xs text-text-secondary">{label}</dt>
              <dd className="mt-2 break-words font-numeric text-sm">{value}</dd>
            </div>
          ))}
        </dl>
        <TokenOhlcvChart
          dailyOhlcv={data.dailyOhlcv}
          hourlyOhlcv={data.hourlyOhlcv}
          launchPriceUsd={token.outcome.launchPriceUsd}
          peakPriceUsd={token.outcome.peakPriceUsd}
          athDrawdownPct={t.athDrawdownPct}
        />
        <TokenSecurityPanel data={data} />
        <TokenScoreBreakdown data={data} />
        <CoinGeckoAttribution variant="compact" />
      </main>
      <SiteFooter />
    </>
  );
}

function TokenCaveats({ data }: { data: TokenPageData }) {
  const t = data.trenchToken;
  const blockers = getHeadlineSurvivorBlockers(t);
  if (!t.tooNewToCall && t.dataWarnings.length === 0) return null;
  return (
    <section
      aria-label="Data caveats"
      className="space-y-3 border border-accent-amber/60 bg-accent-amber-soft p-4 sm:p-5"
    >
      <h2 className="flex items-center gap-2 font-display text-xl">
        <AlertTriangle className="size-5 shrink-0 text-accent-amber" />
        Read with care
      </h2>
      <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed marker:text-accent-amber">
        {t.tooNewToCall && (
          <li>
            Too new to call: {t.tooNewReasons.join("; ")}. Its score is
            provisional, and it is not eligible to be named top survivor until
            it is at least {HEADLINE_SURVIVOR_RULES.minAgeDays} days old with{" "}
            {HEADLINE_SURVIVOR_RULES.minDailyCandles} daily candles.
          </li>
        )}
        {t.dataWarnings.map((w) => (
          <li key={w.kind}>{w.message}</li>
        ))}
      </ul>
      {t.verdict === "survivor" && blockers.length > 0 && (
        <p className="text-xs text-text-secondary">
          Not ranked as top survivor because: {blockers.join("; ")}. The values
          above are shown exactly as the API returned them.
        </p>
      )}
    </section>
  );
}

function TokenSecurityPanel({ data }: { data: TokenPageData }) {
  const sec = data.token.securityAndHolders;
  const wallets = sec?.topHoldersDetailed;
  const authority = (value: "yes" | "no" | null | undefined) =>
    value === "yes" ? "Enabled" : value === "no" ? "Revoked" : "—";
  return (
    <section className="space-y-4">
      <h2 className="font-display text-3xl">SPL Security &amp; Holders</h2>
      <dl className="grid grid-cols-2 gap-3 border-y border-border-hairline py-3 sm:grid-cols-4">
        {[
          ["Mint authority", authority(sec?.mintAuthority)],
          ["Freeze authority", authority(sec?.freezeAuthority)],
          ["Top 10 wallet share", formatPct(sec?.top10HolderPct)],
          ["Developer share", formatPct(sec?.developerHoldingPct)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="mt-1 text-sm">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="font-display text-xl">Top 40 Solana wallets</h3>
      {wallets?.length ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Top holders"
          className="max-h-72 overflow-auto"
        >
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-bg-elevated text-xs text-text-secondary">
              <tr>
                {["Rank", "Wallet", "Share", "Value"].map((h) => (
                  <th className="p-2" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {wallets.map((w) => (
                <tr key={w.address}>
                  <td className="p-2">{w.rank}</td>
                  <td>
                    <a
                      href={`https://solscan.io/account/${w.address}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-amber"
                    >
                      {w.label || shortAddress(w.address)}
                    </a>
                  </td>
                  <td>{formatPct(w.percentage, { decimals: 2 })}</td>
                  <td>{formatUsd(w.valueUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-text-secondary">
          Wallet-level holdings are unavailable in this snapshot.
        </p>
      )}
    </section>
  );
}

function TokenScoreBreakdown({ data }: { data: TokenPageData }) {
  const { outcome } = data.token;
  return (
    <details className="border-y border-border-strong py-4">
      <summary className="cursor-pointer font-display text-xl">
        0–100 Score Breakdown · {formatScore(outcome.score)}/100
      </summary>
      <p className="my-3 text-sm text-text-secondary">
        {outcome.reweighted
          ? data.formulaSpec.reweightingPolicy
          : "All scoring components observed."}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[670px] text-left text-xs">
          <thead className="bg-bg-elevated">
            <tr>
              {[
                "Component",
                "Observation",
                "Base weight",
                "Effective weight",
                "Score",
                "Points",
              ].map((h) => (
                <th className="p-2" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-hairline">
            {outcome.components.map((c) => (
              <tr key={c.key}>
                {[
                  c.label,
                  c.missingReason || c.rawValueLabel,
                  formatPct(c.baseWeight),
                  formatPct(c.effectiveWeight),
                  formatScore(c.subScore),
                  formatScore(c.weightedContribution),
                ].map((v, i) => (
                  <td className="p-2" key={i}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
