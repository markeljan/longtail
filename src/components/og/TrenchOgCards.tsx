import type {
  MarketWrappedData,
  TokenPageData,
  TraderBoardSnapshot,
  WalletWrappedData,
  WrappedPeriod,
} from "@/lib/contracts";
import type { TrenchDaySummary } from "@/lib/scoring/trench";
import {
  formatCount,
  formatPct,
  formatScore,
  formatSignedUsd,
  formatSymbol,
  formatUsd,
  shortAddress,
} from "../Formatters";

export const OG_CACHE_HEADERS: Record<string, string> = {
  "Cache-Control":
    "public, max-age=300, s-maxage=21600, stale-while-revalidate=86400",
  "CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
};

function TrenchOgFrame({
  badge,
  dateLabel,
  children,
}: {
  badge: string;
  dateLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "36px 46px",
        background: "#111410",
        color: "#ece8dc",
        fontFamily: "sans-serif",
        borderTop: "8px solid #e8a828",
      }}
    >
      {/* Top Header Strip */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid #2a3326",
          paddingBottom: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: 1,
              color: "#ece8dc",
            }}
          >
            DAY IN THE TRENCHES
          </span>
          <span
            style={{
              background: "#2a2414",
              border: "1px solid #e8a828",
              color: "#e8a828",
              padding: "4px 12px",
              fontSize: 16,
              fontWeight: 700,
            }}
          >
            {badge}
          </span>
        </div>
        <span style={{ fontSize: 18, color: "#a7b19e" }}>{dateLabel}</span>
      </div>

      {/* Main Content */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          justifyContent: "space-between",
          paddingTop: 18,
          paddingBottom: 18,
        }}
      >
        {children}
      </div>

      {/* Mandatory Attribution & Domain Footer */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: 14,
          borderTop: "1px solid #3b4635",
          fontSize: 18,
          color: "#a7b19e",
        }}
      >
        <span>dayinthetrenches.xyz · Solana Trench Telemetry</span>
        <span>Data powered by CoinGecko API &amp; GeckoTerminal</span>
      </div>
    </div>
  );
}

export function MarketWrappedOgCard({ data }: { data: MarketWrappedData }) {
  const summary =
    data.periodTokenCount > 0 ? data.periodSummary : data.allTimeSummary;
  const counts = summary.counts;
  const solReturn =
    data.period === "daily"
      ? data.solChart?.returnPct24h
      : data.period === "weekly"
        ? data.solChart?.returnPct7d
        : data.solChart?.returnPct30d;

  const stats = [
    ["RUGS", counts.rug, "#e0483e"],
    ["COPYCATS", counts.copycat, "#e8a828"],
    ["DEAD & ZOMBIE", counts.dead + counts.zombie, "#a7b19e"],
    ["SURVIVORS", counts.survivor, "#4aba6a"],
  ] as const;

  const headline = summary.totalTokens
    ? summary.headline
    : "Awaiting synced Solana launches";

  return (
    <TrenchOgFrame
      badge={`${data.period.toUpperCase()} WRAPPED`}
      dateLabel={`${data.asOfIso?.slice(0, 10) ?? "SOLANA"} · ${formatCount(data.allTrackedTokenCount)} TRACKED`}
    >
      <div
        style={{
          display: "flex",
          fontSize: 48,
          lineHeight: 1.08,
          fontWeight: 700,
          textTransform: "uppercase",
        }}
      >
        {headline.length > 74 ? `${headline.slice(0, 73)}…` : headline}
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        {stats.map(([label, val, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "#171c15",
              border: "1px solid #2a3326",
              padding: "16px 20px",
            }}
          >
            <span style={{ fontSize: 46, fontWeight: 700, color }}>
              {val}
            </span>
            <span style={{ fontSize: 16, color: "#a7b19e", marginTop: 4 }}>
              {label}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 20 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "#0d100c",
            border: "1px solid #2a3326",
            padding: "12px 16px",
          }}
        >
          <span style={{ fontSize: 15, color: "#828d79" }}>HERO SURVIVOR</span>
          <span style={{ fontSize: 24, fontWeight: 700, color: "#4aba6a" }}>
            {summary.topSurvivor
              ? formatSymbol(summary.topSurvivor.symbol)
              : "None qualifies"}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "#0d100c",
            border: "1px solid #2a3326",
            padding: "12px 16px",
          }}
        >
          <span style={{ fontSize: 15, color: "#828d79" }}>BIGGEST RUG</span>
          <span style={{ fontSize: 24, fontWeight: 700, color: "#e0483e" }}>
            {summary.biggestRug ? formatSymbol(summary.biggestRug.symbol) : "—"}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "#0d100c",
            border: "1px solid #2a3326",
            padding: "12px 16px",
          }}
        >
          <span style={{ fontSize: 15, color: "#828d79" }}>
            SOL {data.period.toUpperCase()}
          </span>
          <span style={{ fontSize: 24, fontWeight: 700, color: "#e8a828" }}>
            {solReturn !== null && solReturn !== undefined
              ? formatPct(solReturn, { signed: true })
              : formatUsd(data.solPriceUsd, { compact: false })}
          </span>
        </div>
      </div>
    </TrenchOgFrame>
  );
}

export function WalletWrappedOgCard({
  walletAddress,
  period,
  data,
}: {
  walletAddress: string;
  period: WrappedPeriod;
  data: WalletWrappedData | null;
}) {
  if (!data || !data.analystKeyAvailable) {
    return (
      <TrenchOgFrame
        badge={`WALLET ${period.toUpperCase()} DOSSIER`}
        dateLabel={shortAddress(walletAddress, 6, 5)}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <span style={{ fontSize: 22, color: "#e8a828", fontWeight: 700 }}>
            SOLANA TRENCH WRAPPED DOSSIER
          </span>
          <span style={{ fontSize: 48, fontWeight: 700 }}>
            {shortAddress(walletAddress, 8, 6)}
          </span>
          <span style={{ fontSize: 22, color: "#a7b19e" }}>
            Live CoinGecko Analyst telemetry pending for this wallet snapshot.
          </span>
        </div>
        <div
          style={{
            display: "flex",
            background: "#171c15",
            border: "1px solid #2a3326",
            padding: "16px 22px",
            fontSize: 20,
            color: "#ece8dc",
          }}
        >
          Inspect live matched PnL, trade receipts &amp; SPL bags at
          dayinthetrenches.xyz
        </div>
      </TrenchOgFrame>
    );
  }

  const { archetype, periodStats, allTimePnl } = data;
  const pnlPositive = periodStats.matchedPnlUsd >= 0;

  return (
    <TrenchOgFrame
      badge={`${period.toUpperCase()} WALLET WRAPPED`}
      dateLabel={data.asOfIso.slice(0, 10)}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 20, color: "#e8a828", fontWeight: 700 }}>
            {data.x4o2Identity
              ? `@${data.x4o2Identity.handle} · `
              : ""}
            {shortAddress(walletAddress, 6, 5)}
          </span>
          <span style={{ fontSize: 48, fontWeight: 700, lineHeight: 1.05 }}>
            {archetype.callsign}
          </span>
          <span style={{ fontSize: 20, color: "#a7b19e" }}>
            {archetype.tagline.length > 70
              ? `${archetype.tagline.slice(0, 69)}…`
              : archetype.tagline}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#1f261c",
            border: "2px solid #e8a828",
            padding: "16px 28px",
          }}
        >
          <span style={{ fontSize: 16, color: "#a7b19e" }}>GRADE</span>
          <span style={{ fontSize: 56, fontWeight: 700, color: "#e8a828" }}>
            {archetype.grade}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        {[
          {
            label: "MATCHED PNL",
            value: formatSignedUsd(periodStats.matchedPnlUsd),
            color: pnlPositive ? "#4aba6a" : "#e0483e",
          },
          {
            label: "WIN RATE",
            value: formatPct(periodStats.winRatePct),
            color: "#ece8dc",
          },
          {
            label: "TRADES",
            value: formatCount(periodStats.tradeCount),
            color: "#ece8dc",
          },
          {
            label: "ALL-TIME PNL",
            value: formatSignedUsd(allTimePnl.totalRealizedPnlUsd),
            color:
              (allTimePnl.totalRealizedPnlUsd ?? 0) >= 0
                ? "#4aba6a"
                : "#e0483e",
          },
        ].map((card) => (
          <div
            key={card.label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "#171c15",
              border: "1px solid #2a3326",
              padding: "14px 18px",
            }}
          >
            <span style={{ fontSize: 38, fontWeight: 700, color: card.color }}>
              {card.value}
            </span>
            <span style={{ fontSize: 15, color: "#a7b19e", marginTop: 4 }}>
              {card.label}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 16 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "#0d100c",
            border: "1px solid #2a3326",
            padding: "12px 16px",
          }}
        >
          <span style={{ fontSize: 15, color: "#828d79" }}>BEST RECEIPT</span>
          <span style={{ fontSize: 22, fontWeight: 700, color: "#4aba6a" }}>
            {periodStats.bestTrade
              ? `${formatSymbol(periodStats.bestTrade.symbol)} (${formatSignedUsd(periodStats.bestTrade.matchedPnlUsd)})`
              : "—"}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "#0d100c",
            border: "1px solid #2a3326",
            padding: "12px 16px",
          }}
        >
          <span style={{ fontSize: 15, color: "#828d79" }}>WORST WRECK</span>
          <span style={{ fontSize: 22, fontWeight: 700, color: "#e0483e" }}>
            {periodStats.worstTrade
              ? `${formatSymbol(periodStats.worstTrade.symbol)} (${formatSignedUsd(periodStats.worstTrade.matchedPnlUsd)})`
              : "—"}
          </span>
        </div>
      </div>
    </TrenchOgFrame>
  );
}

export function TraderBoardOgCard({
  period,
  board,
}: {
  period: WrappedPeriod;
  board: TraderBoardSnapshot | null;
}) {
  if (!board) {
    return (
      <TrenchOgFrame
        badge={`${period.toUpperCase()} TRADER BOARD`}
        dateLabel="SOLANA"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span style={{ fontSize: 52, fontWeight: 700 }}>
            BEST &amp; WORST SOLANA TRENCH TRADERS
          </span>
          <span style={{ fontSize: 22, color: "#a7b19e" }}>
            Awaiting synced CoinGecko /top_traders snapshot.
          </span>
        </div>
      </TrenchOgFrame>
    );
  }

  return (
    <TrenchOgFrame
      badge={`${period.toUpperCase()} TRADER BOARD`}
      dateLabel={`${board.seedTokenCount} SEED TOKENS · ${board.candidateWalletCount} WALLETS`}
    >
      <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>
        BEST &amp; WORST TRENCH TRADERS
      </div>

      <div style={{ display: "flex", gap: 16 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "#171c15",
            border: "1px solid #2a3326",
            padding: "16px 20px",
            gap: 10,
          }}
        >
          <span style={{ fontSize: 18, fontWeight: 700, color: "#4aba6a" }}>
            TOP LEGENDS
          </span>
          {board.winners.slice(0, 3).map((w) => (
            <div
              key={w.walletAddress}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 20,
                borderBottom: "1px solid #2a3326",
                paddingBottom: 6,
              }}
            >
              <span>
                #{w.rank}{" "}
                {w.x4o2Identity
                  ? `@${w.x4o2Identity.handle}`
                  : shortAddress(w.walletAddress)}{" "}
                ({formatSymbol(w.bestTokenSymbol)})
              </span>
              <span style={{ color: "#4aba6a", fontWeight: 700 }}>
                {formatSignedUsd(w.realizedPnlUsd)}
              </span>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "#171c15",
            border: "1px solid #2a3326",
            padding: "16px 20px",
            gap: 10,
          }}
        >
          <span style={{ fontSize: 18, fontWeight: 700, color: "#e0483e" }}>
            WORST CASUALTIES
          </span>
          {board.losers.slice(0, 3).map((l) => (
            <div
              key={l.walletAddress}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 20,
                borderBottom: "1px solid #2a3326",
                paddingBottom: 6,
              }}
            >
              <span>
                #{l.rank}{" "}
                {l.x4o2Identity
                  ? `@${l.x4o2Identity.handle}`
                  : shortAddress(l.walletAddress)}{" "}
                ({formatSymbol(l.worstTokenSymbol ?? l.bestTokenSymbol)})
              </span>
              <span style={{ color: "#e0483e", fontWeight: 700 }}>
                {formatSignedUsd(l.realizedPnlUsd)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", fontSize: 18, color: "#a7b19e" }}>
        {board.filteredBotCount} suspected bots filtered · {board.insiderCount}{" "}
        zero-buy insiders flagged
      </div>
    </TrenchOgFrame>
  );
}

export function TokenAutopsyOgCard({ data }: { data: TokenPageData }) {
  const { token, trenchToken: t, launchpad } = data;
  const verdictColor =
    t.verdict === "survivor"
      ? "#4aba6a"
      : t.verdict === "rug"
        ? "#e0483e"
        : t.verdict === "copycat"
          ? "#e8a828"
          : "#a7b19e";

  return (
    <TrenchOgFrame
      badge={launchpad.shortName.toUpperCase()}
      dateLabel={shortAddress(token.tokenAddress, 6, 5)}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 18,
        }}
      >
        <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 56, fontWeight: 700 }}>
            {formatSymbol(t.symbol)}
          </span>
          <span style={{ fontSize: 22, color: "#a7b19e" }}>
            {t.verdictReason.length > 90
              ? `${t.verdictReason.slice(0, 89)}…`
              : t.verdictReason}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            border: `2px solid ${verdictColor}`,
            background: "#171c15",
            padding: "14px 24px",
          }}
        >
          <span style={{ fontSize: 24, fontWeight: 700, color: verdictColor }}>
            {t.verdictLabel.toUpperCase()}
          </span>
          <span style={{ fontSize: 18, color: "#ece8dc", marginTop: 4 }}>
            SCORE {formatScore(t.score)}/100
          </span>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        {[
          ["LIQUIDITY", formatUsd(t.reserveUsd), "#ece8dc"],
          ["24H VOLUME", formatUsd(t.volume24hUsd), "#ece8dc"],
          ["FDV", formatUsd(token.fdvUsd), "#ece8dc"],
          [
            "ATH DRAWDOWN",
            formatPct(t.athDrawdownPct),
            (t.athDrawdownPct ?? 0) <= -60 ? "#e0483e" : "#e8a828",
          ],
          ["HOLDERS", formatCount(t.holdersCount), "#4aba6a"],
        ].map(([label, val, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "#171c15",
              border: "1px solid #2a3326",
              padding: "14px 16px",
            }}
          >
            <span style={{ fontSize: 30, fontWeight: 700, color }}>{val}</span>
            <span style={{ fontSize: 14, color: "#a7b19e", marginTop: 4 }}>
              {label}
            </span>
          </div>
        ))}
      </div>
    </TrenchOgFrame>
  );
}

export function TrenchCohortOgCard({
  summary,
  launchpad,
  date,
}: {
  summary?: TrenchDaySummary;
  launchpad?: string;
  date?: string;
}) {
  const headline = !summary?.totalTokens
    ? "Awaiting synced launches"
    : launchpad
      ? `${launchpad} · ${summary.survivalRatePct}% of ${summary.totalTokens} tracked survived`
      : `${summary.casualtyRatePct}% of ${summary.totalTokens} tracked launches fell`;
  const counts = summary?.counts;
  const stats = [
    ["RUGS", counts?.rug, "#e0483e"],
    ["COPYCATS", counts?.copycat, "#e8a828"],
    ["DEAD & ZOMBIE", counts && counts.dead + counts.zombie, "#a7b19e"],
    ["SURVIVORS", counts?.survivor, "#4aba6a"],
  ] as const;

  return (
    <TrenchOgFrame
      badge={launchpad ? launchpad.toUpperCase() : "COHORT DISPATCH"}
      dateLabel={`${date ?? "—"} · SOLANA`}
    >
      <div
        style={{
          display: "flex",
          fontSize: 52,
          lineHeight: 1.05,
          fontWeight: 700,
          textTransform: "uppercase",
        }}
      >
        {headline}
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        {stats.map(([label, value, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "#1f261c",
              padding: "16px 20px",
            }}
          >
            <span style={{ fontSize: 50, fontWeight: 700, color }}>
              {value ?? "—"}
            </span>
            <span style={{ fontSize: 18, color: "#a7b19e" }}>{label}</span>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 24 }}>
        {[
          [
            "Top Survivor",
            summary?.topSurvivor
              ? formatSymbol(summary.topSurvivor.symbol)
              : "—",
          ],
          [
            "Biggest Rug",
            summary?.biggestRug ? formatSymbol(summary.biggestRug.symbol) : "—",
          ],
          [
            "Clone Swarm",
            summary?.biggestSwarm
              ? `${formatSymbol(summary.biggestSwarm.displaySymbol)} × ${summary.biggestSwarm.count}`
              : "—",
          ],
        ].map(([label, val]) => (
          <div
            key={label}
            style={{ display: "flex", flex: 1, flexDirection: "column" }}
          >
            <span style={{ fontSize: 16, color: "#a7b19e" }}>{label}</span>
            <span style={{ fontSize: 24, fontWeight: 700 }}>{val}</span>
          </div>
        ))}
      </div>
    </TrenchOgFrame>
  );
}
