import { ImageResponse } from "next/og";
import { getLaunchpadOgData } from "@/lib/app-data";
import { isLaunchpadSlug } from "@/lib/contracts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fmtPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  return `${val.toFixed(1)}%`;
}

function fmtCount(val: number): string {
  return new Intl.NumberFormat("en-US").format(val);
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!isLaunchpadSlug(slug)) {
    return new Response("Launchpad not found", { status: 404 });
  }

  const data = await getLaunchpadOgData(slug);
  if (!data) {
    return new Response("Launchpad data not found", { status: 404 });
  }

  const { launchpad, summary, asOfDate, tier } = data;
  const totalOutcome =
    summary.outcomeCounts.thriving +
    summary.outcomeCounts.surviving +
    summary.outcomeCounts.zombie +
    summary.outcomeCounts.dead;

  const outcomeSegments = [
    {
      key: "Thriving",
      count: summary.outcomeCounts.thriving,
      color: "#10b981",
    },
    {
      key: "Surviving",
      count: summary.outcomeCounts.surviving,
      color: "#38bdf8",
    },
    {
      key: "Zombie",
      count: summary.outcomeCounts.zombie,
      color: "#f59e0b",
    },
    {
      key: "Dead",
      count: summary.outcomeCounts.dead,
      color: "#f43f5e",
    },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#090b0f",
          color: "#f1f5f9",
          padding: "48px 56px",
          fontFamily: "sans-serif",
          border: "1px solid #1e2633",
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                width: "14px",
                height: "14px",
                borderRadius: "7px",
                backgroundColor: launchpad.accentColor,
              }}
            />
            <span
              style={{
                fontSize: "18px",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "#94a3b8",
                fontWeight: 600,
              }}
            >
              Solana Launchpad Survival Index
            </span>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <span
              style={{
                fontSize: "16px",
                color: "#94a3b8",
                backgroundColor: "#11151d",
                border: "1px solid #1e2633",
                borderRadius: "6px",
                padding: "6px 12px",
              }}
            >
              {launchpad.venueType === "graduated_amm"
                ? "Graduated AMM"
                : "Bonding Curve"}
            </span>
            <span
              style={{
                fontSize: "16px",
                color: "#64748b",
              }}
            >
              {`As of ${asOfDate}`}
            </span>
          </div>
        </div>

        {/* Title */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div
            style={{
              fontSize: "54px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#f1f5f9",
            }}
          >
            {launchpad.name}
          </div>
          <div
            style={{
              fontSize: "21px",
              color: "#94a3b8",
              lineHeight: 1.4,
            }}
          >
            {launchpad.description}
          </div>
        </div>

        {/* Metrics row */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            gap: "18px",
          }}
        >
          {[
            {
              label: "Tokens Tracked",
              value: fmtCount(summary.totalTokens),
              sub: `Tier: ${tier}`,
              color: "#f1f5f9",
            },
            {
              label: "1-Day Survival",
              value: fmtPct(summary.survival1d.ratePct),
              sub: `n=${summary.survival1d.eligibleCount}`,
              color: "#10b981",
            },
            {
              label: "7-Day Survival",
              value: fmtPct(summary.survival7d.ratePct),
              sub: `n=${summary.survival7d.eligibleCount}`,
              color: "#38bdf8",
            },
            {
              label: "30-Day Survival",
              value: fmtPct(summary.survival30d.ratePct),
              sub: `n=${summary.survival30d.eligibleCount}`,
              color: "#a78bfa",
            },
            {
              label: "Median Score",
              value:
                summary.medianScore !== null
                  ? `${summary.medianScore.toFixed(1)}/100`
                  : "—",
              sub: summary.medianOutcomeClass ?? "No data",
              color: "#f1f5f9",
            },
          ].map((card) => (
            <div
              key={card.label}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#11151d",
                border: "1px solid #1e2633",
                borderRadius: "12px",
                padding: "18px 20px",
              }}
            >
              <span
                style={{
                  fontSize: "13px",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: "#64748b",
                }}
              >
                {card.label}
              </span>
              <span
                style={{
                  fontSize: "34px",
                  fontWeight: 700,
                  color: card.color,
                  marginTop: "8px",
                }}
              >
                {card.value}
              </span>
              <span
                style={{
                  fontSize: "14px",
                  color: "#94a3b8",
                  marginTop: "4px",
                }}
              >
                {card.sub}
              </span>
            </div>
          ))}
        </div>

        {/* Outcome Distribution Bar */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              fontSize: "15px",
              color: "#94a3b8",
            }}
          >
            <span>Outcome Distribution</span>
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                gap: "18px",
              }}
            >
              {outcomeSegments.map((seg) => (
                <span key={seg.key} style={{ color: seg.color }}>
                  {`${seg.key}: ${fmtCount(seg.count)}`}
                </span>
              ))}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              width: "100%",
              height: "14px",
              borderRadius: "7px",
              overflow: "hidden",
              backgroundColor: "#171d28",
              border: "1px solid #1e2633",
            }}
          >
            {totalOutcome > 0 ? (
              outcomeSegments.map((seg) => {
                if (seg.count <= 0) return null;
                const pct = (seg.count / totalOutcome) * 100;
                return (
                  <div
                    key={seg.key}
                    style={{
                      width: `${pct}%`,
                      height: "14px",
                      backgroundColor: seg.color,
                    }}
                  />
                );
              })
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "14px",
                  backgroundColor: "#1e2633",
                }}
              />
            )}
          </div>
        </div>

        {/* Attribution footer */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid #1e2633",
            paddingTop: "18px",
            fontSize: "16px",
            color: "#94a3b8",
          }}
        >
          <span>Data powered by CoinGecko API • GeckoTerminal</span>
          <span style={{ color: "#64748b" }}>launchpad-survival</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}
