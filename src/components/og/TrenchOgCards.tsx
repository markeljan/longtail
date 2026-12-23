import fs from "node:fs";
import path from "node:path";
import type {
  MarketWrappedData,
  OhlcvCandle,
  TokenPageData,
  TraderBoardSnapshot,
  TrenchMapNode,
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
    "public, max-age=300, s-maxage=604800, stale-while-revalidate=86400",
  "CDN-Cache-Control": "public, s-maxage=604800, stale-while-revalidate=86400",
};

let cachedBackdropUri: string | null | undefined;

function getOgBackdropDataUri(): string | null {
  if (cachedBackdropUri !== undefined) return cachedBackdropUri;
  try {
    const filePath = path.join(
      process.cwd(),
      "public",
      "art",
      "trench-og-1200x630.jpg",
    );
    const bytes = fs.readFileSync(filePath);
    cachedBackdropUri = `data:image/jpeg;base64,${bytes.toString("base64")}`;
  } catch {
    cachedBackdropUri = null;
  }
  return cachedBackdropUri;
}

const RANK_TITLES: Record<string, { title: string; color: string }> = {
  S: { title: "FIELD MARSHAL", color: "#4ade80" },
  A: { title: "TRENCH VETERAN", color: "#22c55e" },
  B: { title: "FRONTLINE SCOUT", color: "#38bdf8" },
  C: { title: "SHELLSHOCKED", color: "#fbbf24" },
  D: { title: "CANNON FODDER", color: "#f87171" },
  KIA: { title: "KIA IN TRENCHES", color: "#ef4444" },
};

function getTerrainZone(mcapUsd: number | null): {
  label: string;
  color: string;
} {
  const m = mcapUsd ?? 0;
  if (m >= 1_000_000) return { label: "HIGH GROUND", color: "#4ade80" };
  if (m >= 100_000) return { label: "NO MAN'S LAND", color: "#38bdf8" };
  if (m >= 10_000) return { label: "BONDING TRENCH", color: "#fbbf24" };
  return { label: "THE MUD PIT", color: "#f87171" };
}

function TrenchOgFrame({
  badge,
  badgeColor = "#4ade80",
  dateLabel,
  children,
}: {
  badge: string;
  badgeColor?: string;
  dateLabel: string;
  children: React.ReactNode;
}) {
  const backdropUri = getOgBackdropDataUri();

  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: 1200,
        height: 630,
        background: "#06080d",
        color: "#f1f5f9",
        fontFamily: "sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Bespoke Trench Warfare Art Backdrop */}
      {backdropUri ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={backdropUri}
          width={1200}
          height={630}
          alt=""
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            objectFit: "cover",
          }}
        />
      ) : null}

      {/* Tactical Obsidian Gradient Veil for Razor-Sharp Legibility */}
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: 1200,
          height: 630,
          background:
            "linear-gradient(95deg, rgba(6,8,13,0.93) 0%, rgba(6,8,13,0.80) 52%, rgba(6,8,13,0.44) 100%)",
        }}
      />

      {/* Top Signal Accent Bar */}
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: 1200,
          height: 5,
          background: `linear-gradient(90deg, ${badgeColor} 0%, rgba(34,197,94,0.15) 75%, transparent 100%)`,
        }}
      />

      {/* Main Layout Container */}
      <div
        style={{
          display: "flex",
          position: "relative",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "32px 46px 28px 46px",
        }}
      >
        {/* Top Command Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid rgba(148,163,184,0.18)",
            paddingBottom: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                display: "flex",
                width: 12,
                height: 12,
                borderRadius: 999,
                background: badgeColor,
              }}
            />
            <span
              style={{
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: 1.4,
                color: "#f8fafc",
              }}
            >
              DAY IN THE TRENCHES
            </span>
            <span
              style={{
                background: "rgba(15, 23, 36, 0.85)",
                border: `1px solid ${badgeColor}`,
                borderRadius: 999,
                color: badgeColor,
                padding: "4px 14px",
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: 1,
              }}
            >
              {badge}
            </span>
          </div>
          <span
            style={{
              fontSize: 16,
              color: "#94a3b8",
              letterSpacing: 0.6,
            }}
          >
            {dateLabel}
          </span>
        </div>

        {/* Center Visual Stage */}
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

        {/* Footer + Mandatory CoinGecko Attribution */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: 12,
            borderTop: "1px solid rgba(148,163,184,0.18)",
            fontSize: 16,
            color: "#94a3b8",
          }}
        >
          <span style={{ color: "#cbd5e1", fontWeight: 600 }}>
            dayinthetrenches.xyz · Solana Trench Visualizer
          </span>
          <span style={{ color: "#86efac", fontWeight: 600 }}>
            Data powered by CoinGecko API &amp; GeckoTerminal
          </span>
        </div>
      </div>
    </div>
  );
}

function MiniTopographyRadar({
  nodes,
  width = 370,
  height = 230,
}: {
  nodes: readonly TrenchMapNode[];
  width?: number;
  height?: number;
}) {
  const sample = nodes.slice(0, 48);
  const logMin = Math.log10(2_000);
  const logMax = Math.log10(20_000_000);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width,
        background: "rgba(10, 14, 22, 0.82)",
        border: "1px solid rgba(148,163,184,0.2)",
        borderRadius: 14,
        padding: "12px 14px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 12,
          color: "#94a3b8",
          marginBottom: 6,
          letterSpacing: 0.8,
        }}
      >
        <span>TRENCH TOPOGRAPHY RADAR</span>
        <span style={{ color: "#4ade80" }}>{sample.length} NODES</span>
      </div>
      <svg width={width - 28} height={height - 42} viewBox="0 0 342 188">
        {/* Elevation contour lines */}
        <line x1="0" y1="34" x2="342" y2="34" stroke="#22c55e" strokeOpacity="0.24" strokeDasharray="4 5" />
        <line x1="0" y1="86" x2="342" y2="86" stroke="#38bdf8" strokeOpacity="0.22" strokeDasharray="4 5" />
        <line x1="0" y1="136" x2="342" y2="136" stroke="#fbbf24" strokeOpacity="0.22" strokeDasharray="4 5" />
        <line x1="0" y1="176" x2="342" y2="176" stroke="#ef4444" strokeOpacity="0.24" strokeDasharray="4 5" />
        {sample.map((node, i) => {
          const val = Math.max(2_000, node.effectiveMcapUsd || 2_000);
          const normY = Math.max(
            0,
            Math.min(1, (Math.log10(val) - logMin) / (logMax - logMin)),
          );
          const cy = Math.round(174 - normY * 158);
          const cx = Math.round(16 + ((i * 53 + 19) % 310));
          const r = Math.max(
            4,
            Math.min(11, 3 + Math.log10(Math.max(100, node.volume24hUsd)) * 1.15),
          );
          const col =
            node.verdict === "survivor"
              ? "#4ade80"
              : node.verdict === "rug"
                ? "#f87171"
                : node.verdict === "copycat"
                  ? "#fbbf24"
                  : "#94a3b8";
          return (
            <circle
              key={node.tokenAddress}
              cx={cx}
              cy={cy}
              r={r}
              fill={col}
              fillOpacity={node.verdict === "survivor" ? 0.85 : 0.62}
              stroke="#06080d"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>
    </div>
  );
}

function MiniSparkline({
  values,
  color,
  width = 360,
  height = 140,
  label,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
  label: string;
}) {
  const innerW = width - 28;
  const innerH = height - 42;
  const pts = values.length >= 2 ? values : [0, 0];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;

  const coords = pts.map((v, i) => {
    const x = (i / Math.max(1, pts.length - 1)) * (innerW - 12) + 6;
    const y = innerH - 8 - ((v - min) / span) * (innerH - 18);
    return { x, y };
  });

  const lineD = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${innerH} L ${coords[0].x.toFixed(1)} ${innerH} Z`;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width,
        background: "rgba(10, 14, 22, 0.82)",
        border: "1px solid rgba(148,163,184,0.2)",
        borderRadius: 14,
        padding: "12px 14px",
      }}
    >
      <span
        style={{
          fontSize: 12,
          color: "#94a3b8",
          marginBottom: 6,
          letterSpacing: 0.8,
        }}
      >
        {label}
      </span>
      <svg width={innerW} height={innerH} viewBox={`0 0 ${innerW} ${innerH}`}>
        <line
          x1="0"
          y1={innerH / 2}
          x2={innerW}
          y2={innerH / 2}
          stroke="#334155"
          strokeOpacity="0.45"
          strokeDasharray="4 4"
        />
        <path d={areaD} fill={color} fillOpacity="0.18" />
        <path
          d={lineD}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          r="5"
          fill="#f8fafc"
          stroke={color}
          strokeWidth="2.5"
        />
      </svg>
    </div>
  );
}

export function MarketWrappedOgCard({ data }: { data: MarketWrappedData }) {
  const summary =
    data.periodTokenCount > 0 ? data.periodSummary : data.allTimeSummary;
  const counts = summary.counts;
  const total = Math.max(1, summary.totalTokens);
  const solReturn =
    data.period === "daily"
      ? data.solChart?.returnPct24h
      : data.period === "weekly"
        ? data.solChart?.returnPct7d
        : data.solChart?.returnPct30d;

  const badgeLabel = data.selectedDay
    ? `DAY DISPATCH · ${data.selectedDay}`
    : "DAILY TRENCH VISUALIZER";

  const stats = [
    ["SURVIVORS", counts.survivor, "#4ade80"],
    ["RUGS", counts.rug, "#f87171"],
    ["COPYCATS", counts.copycat, "#fbbf24"],
    ["DEAD / ZOMBIE", counts.dead + counts.zombie, "#94a3b8"],
  ] as const;

  const headline = summary.totalTokens
    ? `${summary.casualtyRatePct}% of ${formatCount(summary.totalTokens)} Solana launches fell`
    : "Awaiting synced Solana launches";
  const cleanWindowLabel = data.periodWindowLabel.replace(
    /^([^·]+)\s*·\s*\1:\s*/i,
    "$1 · ",
  );

  return (
    <TrenchOgFrame
      badge={badgeLabel}
      badgeColor="#4ade80"
      dateLabel={`${data.selectedDay ?? data.asOfIso?.slice(0, 10) ?? "SOLANA"} · ${formatCount(data.allTrackedTokenCount)} TRACKED`}
    >
      <div style={{ display: "flex", gap: 24, alignItems: "stretch" }}>
        {/* Left Hero Column */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span
              style={{
                fontSize: 42,
                lineHeight: 1.08,
                fontWeight: 800,
                color: "#f8fafc",
              }}
            >
              {headline.length > 68 ? `${headline.slice(0, 67)}…` : headline}
            </span>
            <span style={{ fontSize: 18, color: "#94a3b8" }}>
              {cleanWindowLabel}
            </span>
          </div>

          {/* Stacked Battlefield Casualty Meter */}
          <div
            style={{
              display: "flex",
              width: "100%",
              height: 12,
              borderRadius: 999,
              overflow: "hidden",
              background: "#111827",
            }}
          >
            <div
              style={{
                display: "flex",
                width: `${(counts.survivor / total) * 100}%`,
                background: "#22c55e",
              }}
            />
            <div
              style={{
                display: "flex",
                width: `${(counts.copycat / total) * 100}%`,
                background: "#fbbf24",
              }}
            />
            <div
              style={{
                display: "flex",
                width: `${(counts.rug / total) * 100}%`,
                background: "#ef4444",
              }}
            />
            <div
              style={{
                display: "flex",
                flex: 1,
                background: "#475569",
              }}
            />
          </div>

          {/* 4 Glass KPI Tiles */}
          <div style={{ display: "flex", gap: 10 }}>
            {stats.map(([label, val, color]) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  background: "rgba(13, 18, 28, 0.84)",
                  border: "1px solid rgba(148,163,184,0.18)",
                  borderRadius: 12,
                  padding: "12px 14px",
                }}
              >
                <span style={{ fontSize: 34, fontWeight: 800, color }}>
                  {val}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    color: "#94a3b8",
                    marginTop: 2,
                    letterSpacing: 0.6,
                  }}
                >
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Topographic Radar */}
        {data.trenchMapTokens && data.trenchMapTokens.length > 0 ? (
          <MiniTopographyRadar nodes={data.trenchMapTokens} />
        ) : null}
      </div>

      {/* Bottom Intel Strip */}
      <div style={{ display: "flex", gap: 12 }}>
        {[
          {
            label: "HIGH GROUND SURVIVOR",
            val: summary.topSurvivor
              ? formatSymbol(summary.topSurvivor.symbol)
              : "None qualifies",
            color: "#4ade80",
          },
          {
            label: "BIGGEST CRATER",
            val: summary.biggestRug
              ? formatSymbol(summary.biggestRug.symbol)
              : "—",
            color: "#f87171",
          },
          {
            label: "SOL 24H BENCHMARK",
            val:
              solReturn !== null && solReturn !== undefined
                ? formatPct(solReturn, { signed: true })
                : formatUsd(data.solPriceUsd, { compact: false }),
            color: "#fbbf24",
          },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "rgba(10, 14, 22, 0.80)",
              border: "1px solid rgba(148,163,184,0.16)",
              borderRadius: 12,
              padding: "10px 16px",
            }}
          >
            <span style={{ fontSize: 12, color: "#94a3b8", letterSpacing: 0.7 }}>
              {item.label}
            </span>
            <span
              style={{
                fontSize: 22,
                fontWeight: 800,
                color: item.color,
                marginTop: 2,
              }}
            >
              {item.val}
            </span>
          </div>
        ))}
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
        badgeColor="#fbbf24"
        dateLabel={shortAddress(walletAddress, 6, 5)}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <span style={{ fontSize: 20, color: "#fbbf24", fontWeight: 700 }}>
            SOLANA TRENCH JOURNEY DOSSIER
          </span>
          <span style={{ fontSize: 48, fontWeight: 800 }}>
            {shortAddress(walletAddress, 8, 6)}
          </span>
          <span style={{ fontSize: 20, color: "#94a3b8" }}>
            Live CoinGecko Analyst telemetry pending for this wallet snapshot.
          </span>
        </div>
        <div
          style={{
            display: "flex",
            background: "rgba(13, 18, 28, 0.84)",
            border: "1px solid rgba(148,163,184,0.2)",
            borderRadius: 12,
            padding: "16px 22px",
            fontSize: 19,
            color: "#e2e8f0",
          }}
        >
          Visualize chronological PnL elevation, trade markers &amp; SPL bags at
          dayinthetrenches.xyz
        </div>
      </TrenchOgFrame>
    );
  }

  const { archetype, periodStats, allTimePnl } = data;
  const rankMeta = RANK_TITLES[archetype.grade] ?? {
    title: "SOLDIER",
    color: "#38bdf8",
  };
  const pnlPositive = periodStats.matchedPnlUsd >= 0;

  // Build real cumulative PnL elevation curve from chronological token summaries
  const sortedTokens = [...periodStats.tokenSummaries].sort(
    (a, b) => Date.parse(a.lastTradeAt) - Date.parse(b.lastTradeAt),
  );
  let running = 0;
  const curveValues: number[] = [0];
  for (const t of sortedTokens) {
    running += t.matchedPnlUsd;
    curveValues.push(running);
  }
  if (curveValues.length < 3 && allTimePnl.topTokens.length > 0) {
    let acc = 0;
    for (const tk of allTimePnl.topTokens.slice(0, 8)) {
      acc += tk.realizedPnlUsd ?? 0;
      curveValues.push(acc);
    }
  }

  return (
    <TrenchOgFrame
      badge={data.selectedDay ? `DAY JOURNEY · ${data.selectedDay}` : "DAILY TRENCH JOURNEY"}
      badgeColor={rankMeta.color}
      dateLabel={data.selectedDay ?? data.asOfIso.slice(0, 10)}
    >
      {/* Top Identity & Rank Medal */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
        }}
      >
        <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 20, color: rankMeta.color, fontWeight: 700 }}>
              {data.x4o2Identity
                ? `@${data.x4o2Identity.handle}`
                : shortAddress(walletAddress, 6, 5)}
            </span>
            {data.x4o2Identity ? (
              <span
                style={{
                  fontSize: 13,
                  color: "#cbd5e1",
                  background: "rgba(30,41,59,0.85)",
                  border: "1px solid rgba(148,163,184,0.25)",
                  borderRadius: 999,
                  padding: "3px 10px",
                  fontWeight: 700,
                }}
              >
                {data.x4o2Identity.source.toUpperCase()}
                {data.x4o2Identity.rank ? ` #${data.x4o2Identity.rank}` : ""}
              </span>
            ) : null}
          </div>
          <span style={{ fontSize: 44, fontWeight: 800, lineHeight: 1.05 }}>
            {archetype.callsign}
          </span>
          <span style={{ fontSize: 18, color: "#94a3b8" }}>
            {archetype.tagline.length > 68
              ? `${archetype.tagline.slice(0, 67)}…`
              : archetype.tagline}
          </span>
        </div>

        {/* Rank Dog-Tag Medal */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(13, 18, 28, 0.88)",
            border: `2px solid ${rankMeta.color}`,
            borderRadius: 16,
            padding: "12px 26px",
          }}
        >
          <span style={{ fontSize: 12, color: "#94a3b8", letterSpacing: 1 }}>
            {rankMeta.title}
          </span>
          <span
            style={{
              fontSize: 52,
              fontWeight: 800,
              color: rankMeta.color,
              lineHeight: 1.05,
            }}
          >
            {archetype.grade}
          </span>
        </div>
      </div>

      {/* Middle KPIs + Elevation Trail Curve */}
      <div style={{ display: "flex", gap: 16, alignItems: "stretch" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            gap: 10,
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", gap: 10 }}>
            {[
              {
                label: "ALL-TIME REALIZED",
                value: formatSignedUsd(allTimePnl.totalRealizedPnlUsd),
                color:
                  (allTimePnl.totalRealizedPnlUsd ?? 0) >= 0
                    ? "#4ade80"
                    : "#f87171",
              },
              {
                label: "DAY MATCHED PNL",
                value: formatSignedUsd(periodStats.matchedPnlUsd),
                color: pnlPositive ? "#4ade80" : "#f87171",
              },
            ].map((card) => (
              <div
                key={card.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  background: "rgba(13, 18, 28, 0.84)",
                  border: "1px solid rgba(148,163,184,0.18)",
                  borderRadius: 12,
                  padding: "12px 16px",
                }}
              >
                <span style={{ fontSize: 32, fontWeight: 800, color: card.color }}>
                  {card.value}
                </span>
                <span style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>
                  {card.label}
                </span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            {[
              {
                label: "WIN RATE",
                value: formatPct(periodStats.winRatePct),
                color: "#f8fafc",
              },
              {
                label: "TRADES",
                value: formatCount(periodStats.tradeCount),
                color: "#f8fafc",
              },
              {
                label: "BEST HIT",
                value: periodStats.bestTrade
                  ? formatSymbol(periodStats.bestTrade.symbol)
                  : "—",
                color: "#4ade80",
              },
              {
                label: "WORST CRATER",
                value: periodStats.worstTrade
                  ? formatSymbol(periodStats.worstTrade.symbol)
                  : "—",
                color: "#f87171",
              },
            ].map((card) => (
              <div
                key={card.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  background: "rgba(10, 14, 22, 0.80)",
                  border: "1px solid rgba(148,163,184,0.16)",
                  borderRadius: 12,
                  padding: "10px 12px",
                }}
              >
                <span style={{ fontSize: 22, fontWeight: 800, color: card.color }}>
                  {card.value}
                </span>
                <span style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>
                  {card.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <MiniSparkline
          values={curveValues}
          color={pnlPositive ? "#4ade80" : "#f87171"}
          width={340}
          height={165}
          label="PNL ELEVATION TRAIL"
        />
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
        badge={`${period.toUpperCase()} COMMAND BOARD`}
        badgeColor="#4ade80"
        dateLabel="SOLANA"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span style={{ fontSize: 48, fontWeight: 800 }}>
            BEST &amp; WORST SOLANA TRENCH TRADERS
          </span>
          <span style={{ fontSize: 20, color: "#94a3b8" }}>
            Awaiting synced CoinGecko /top_traders snapshot.
          </span>
        </div>
      </TrenchOgFrame>
    );
  }

  return (
    <TrenchOgFrame
      badge={board.selectedDay ? `COMMAND BOARD · ${board.selectedDay}` : "DAILY COMMAND BOARD"}
      badgeColor="#4ade80"
      dateLabel={`${board.seedTokenCount} SECTORS · ${board.candidateWalletCount} WALLETS`}
    >
      <div style={{ display: "flex", fontSize: 38, fontWeight: 800 }}>
        TRENCH COMMANDERS VS CASUALTIES
      </div>

      <div style={{ display: "flex", gap: 18 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            background: "rgba(13, 18, 28, 0.86)",
            border: "1px solid rgba(74,222,128,0.28)",
            borderRadius: 14,
            padding: "16px 20px",
            gap: 10,
          }}
        >
          <span
            style={{
              fontSize: 15,
              fontWeight: 800,
              color: "#4ade80",
              letterSpacing: 1,
            }}
          >
            TOP COMMANDERS
          </span>
          {board.winners.slice(0, 4).map((w) => (
            <div
              key={w.walletAddress}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 19,
                borderBottom: "1px solid rgba(148,163,184,0.14)",
                paddingBottom: 7,
              }}
            >
              <span style={{ color: "#e2e8f0" }}>
                #{w.rank}{" "}
                {w.x4o2Identity
                  ? `@${w.x4o2Identity.handle}`
                  : shortAddress(w.walletAddress)}{" "}
                · {formatSymbol(w.bestTokenSymbol)}
              </span>
              <span style={{ color: "#4ade80", fontWeight: 800 }}>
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
            background: "rgba(13, 18, 28, 0.86)",
            border: "1px solid rgba(248,113,113,0.28)",
            borderRadius: 14,
            padding: "16px 20px",
            gap: 10,
          }}
        >
          <span
            style={{
              fontSize: 15,
              fontWeight: 800,
              color: "#f87171",
              letterSpacing: 1,
            }}
          >
            HEAVIEST CASUALTIES
          </span>
          {board.losers.slice(0, 4).map((l) => (
            <div
              key={l.walletAddress}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 19,
                borderBottom: "1px solid rgba(148,163,184,0.14)",
                paddingBottom: 7,
              }}
            >
              <span style={{ color: "#e2e8f0" }}>
                #{l.rank}{" "}
                {l.x4o2Identity
                  ? `@${l.x4o2Identity.handle}`
                  : shortAddress(l.walletAddress)}{" "}
                · {formatSymbol(l.worstTokenSymbol ?? l.bestTokenSymbol)}
              </span>
              <span style={{ color: "#f87171", fontWeight: 800 }}>
                {formatSignedUsd(l.unrealizedPnlUsd ?? l.realizedPnlUsd)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", fontSize: 16, color: "#94a3b8" }}>
        {board.filteredBotCount} suspected bots filtered · {board.insiderCount}{" "}
        zero-buy insiders flagged · Pump.fun &amp; FOMO identities via x4o2
      </div>
    </TrenchOgFrame>
  );
}

export function TokenAutopsyOgCard({ data }: { data: TokenPageData }) {
  const { token, trenchToken: t, launchpad, dailyOhlcv, hourlyOhlcv } = data;
  const verdictColor =
    t.verdict === "survivor"
      ? "#4ade80"
      : t.verdict === "rug"
        ? "#f87171"
        : t.verdict === "copycat"
          ? "#fbbf24"
          : "#94a3b8";

  const zone = getTerrainZone(token.marketCapUsd ?? token.fdvUsd);
  const hasSpread = (list: OhlcvCandle[]) => {
    if (list.length < 4) return false;
    const vals = list.map((c) => c.close);
    return Math.max(...vals) > Math.min(...vals);
  };
  const candles: OhlcvCandle[] = hasSpread(hourlyOhlcv.slice(-40))
    ? hourlyOhlcv.slice(-40)
    : hasSpread(dailyOhlcv.slice(-40))
      ? dailyOhlcv.slice(-40)
      : hourlyOhlcv.length >= dailyOhlcv.length
        ? hourlyOhlcv.slice(-40)
        : dailyOhlcv.slice(-40);
  const closes = candles.map((c) => c.close);
  const topTrader = data.topTraders?.[0] ?? null;

  return (
    <TrenchOgFrame
      badge={`${launchpad.shortName.toUpperCase()} · ${zone.label}`}
      badgeColor={verdictColor}
      dateLabel={shortAddress(token.tokenAddress, 6, 5)}
    >
      <div style={{ display: "flex", gap: 22, alignItems: "stretch" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ fontSize: 54, fontWeight: 800 }}>
              {formatSymbol(t.symbol)}
            </span>
            <span
              style={{
                border: `2px solid ${verdictColor}`,
                background: "rgba(13, 18, 28, 0.85)",
                borderRadius: 10,
                padding: "6px 14px",
                fontSize: 18,
                fontWeight: 800,
                color: verdictColor,
              }}
            >
              {t.verdictLabel.toUpperCase()} · {formatScore(t.score)}/100
            </span>
          </div>

          <span style={{ fontSize: 19, color: "#cbd5e1", lineHeight: 1.3 }}>
            {t.verdictReason.length > 96
              ? `${t.verdictReason.slice(0, 95)}…`
              : t.verdictReason}
          </span>

          {topTrader ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                background: "rgba(13, 18, 28, 0.84)",
                border: "1px solid rgba(74,222,128,0.28)",
                borderRadius: 10,
                padding: "8px 14px",
                fontSize: 16,
              }}
            >
              <span style={{ color: "#94a3b8" }}>TOP LIVE TRADER</span>
              <span style={{ color: "#f8fafc", fontWeight: 700 }}>
                {topTrader.x4o2Identity
                  ? `@${topTrader.x4o2Identity.handle}`
                  : shortAddress(topTrader.address)}
              </span>
              <span style={{ color: "#4ade80", fontWeight: 800 }}>
                {formatSignedUsd(topTrader.realizedPnlUsd)}
              </span>
            </div>
          ) : null}
        </div>

        <MiniSparkline
          values={closes}
          color={verdictColor}
          width={350}
          height={185}
          label="COINGECKO OHLCV PRICE TERRAIN"
        />
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        {[
          ["FDV / MCAP", formatUsd(token.marketCapUsd ?? token.fdvUsd), "#f8fafc"],
          ["LIQUIDITY", formatUsd(t.reserveUsd), "#f8fafc"],
          ["24H VOLUME", formatUsd(t.volume24hUsd), "#f8fafc"],
          [
            "ATH DRAWDOWN",
            formatPct(t.athDrawdownPct),
            (t.athDrawdownPct ?? 0) <= -60 ? "#f87171" : "#fbbf24",
          ],
          ["HOLDERS", formatCount(t.holdersCount), "#4ade80"],
        ].map(([label, val, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "rgba(13, 18, 28, 0.84)",
              border: "1px solid rgba(148,163,184,0.18)",
              borderRadius: 12,
              padding: "12px 14px",
            }}
          >
            <span style={{ fontSize: 26, fontWeight: 800, color }}>{val}</span>
            <span style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>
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
    ["SURVIVORS", counts?.survivor, "#4ade80"],
    ["RUGS", counts?.rug, "#f87171"],
    ["COPYCATS", counts?.copycat, "#fbbf24"],
    ["DEAD & ZOMBIE", counts && counts.dead + counts.zombie, "#94a3b8"],
  ] as const;

  return (
    <TrenchOgFrame
      badge={launchpad ? `${launchpad.toUpperCase()} SECTOR` : "COHORT DISPATCH"}
      badgeColor="#4ade80"
      dateLabel={`${date ?? "—"} · SOLANA`}
    >
      <div
        style={{
          display: "flex",
          fontSize: 48,
          lineHeight: 1.06,
          fontWeight: 800,
        }}
      >
        {headline}
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        {stats.map(([label, value, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "rgba(13, 18, 28, 0.84)",
              border: "1px solid rgba(148,163,184,0.18)",
              borderRadius: 12,
              padding: "16px 20px",
            }}
          >
            <span style={{ fontSize: 46, fontWeight: 800, color }}>
              {value ?? "—"}
            </span>
            <span style={{ fontSize: 14, color: "#94a3b8", marginTop: 2 }}>
              {label}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 16 }}>
        {[
          [
            "HIGH GROUND SURVIVOR",
            summary?.topSurvivor
              ? formatSymbol(summary.topSurvivor.symbol)
              : "—",
            "#4ade80",
          ],
          [
            "BIGGEST CRATER",
            summary?.biggestRug ? formatSymbol(summary.biggestRug.symbol) : "—",
            "#f87171",
          ],
          [
            "CLONE SWARM",
            summary?.biggestSwarm
              ? `${formatSymbol(summary.biggestSwarm.displaySymbol)} × ${summary.biggestSwarm.count}`
              : "—",
            "#fbbf24",
          ],
        ].map(([label, val, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flex: 1,
              flexDirection: "column",
              background: "rgba(10, 14, 22, 0.80)",
              border: "1px solid rgba(148,163,184,0.16)",
              borderRadius: 12,
              padding: "10px 16px",
            }}
          >
            <span style={{ fontSize: 12, color: "#94a3b8" }}>{label}</span>
            <span style={{ fontSize: 22, fontWeight: 800, color, marginTop: 2 }}>
              {val}
            </span>
          </div>
        ))}
      </div>
    </TrenchOgFrame>
  );
}
