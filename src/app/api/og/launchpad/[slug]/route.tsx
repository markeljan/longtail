import { ImageResponse } from "next/og";
import { getSectorStatusStamp } from "@/components/Formatters";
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

function fmtUsd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

function fmtDays(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (val < 1) return `${Math.max(1, Math.round(val * 24))}h`;
  return `${val.toFixed(1)}d`;
}

const STAMP_COLORS: Record<
  "thriving" | "surviving" | "zombie" | "dead" | "muted",
  { border: string; bg: string; text: string }
> = {
  thriving: { border: "#4aba6a", bg: "#16261a", text: "#4aba6a" },
  surviving: { border: "#4a90b8", bg: "#152129", text: "#4a90b8" },
  zombie: { border: "#d98a22", bg: "#261d11", text: "#d98a22" },
  dead: { border: "#d13b30", bg: "#291413", text: "#d13b30" },
  muted: { border: "#828d79", bg: "#171c15", text: "#828d79" },
};

const HAZARD_BLOCKS = Array.from({ length: 24 }, (_, idx) => idx);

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
  const stamp = getSectorStatusStamp(summary);
  const stampStyle = STAMP_COLORS[stamp.tone];

  const totalOutcome =
    summary.outcomeCounts.thriving +
    summary.outcomeCounts.surviving +
    summary.outcomeCounts.zombie +
    summary.outcomeCounts.dead;

  const outcomeSegments = [
    {
      key: "Thriving",
      count: summary.outcomeCounts.thriving,
      color: "#4aba6a",
    },
    {
      key: "Surviving",
      count: summary.outcomeCounts.surviving,
      color: "#4a90b8",
    },
    {
      key: "Zombie",
      count: summary.outcomeCounts.zombie,
      color: "#d98a22",
    },
    {
      key: "Dead",
      count: summary.outcomeCounts.dead,
      color: "#d13b30",
    },
  ];

  const metricCells = [
    {
      label: "1D SURVIVAL",
      value: fmtPct(summary.survival1d.ratePct),
      sub:
        summary.survival1d.eligibleCount > 0
          ? `n=${fmtCount(summary.survival1d.eligibleCount)} eligible`
          : "Sample too young",
      color: "#4aba6a",
    },
    {
      label: "7D SURVIVAL",
      value: fmtPct(summary.survival7d.ratePct),
      sub:
        summary.survival7d.eligibleCount > 0
          ? `n=${fmtCount(summary.survival7d.eligibleCount)} eligible`
          : "Sample too young",
      color: "#4a90b8",
    },
    {
      label: "30D SURVIVAL",
      value: fmtPct(summary.survival30d.ratePct),
      sub:
        summary.survival30d.eligibleCount > 0
          ? `n=${fmtCount(summary.survival30d.eligibleCount)} eligible`
          : "Sample too young",
      color: "#ece8dc",
    },
    {
      label: "MEDIAN SCORE",
      value:
        summary.medianScore !== null
          ? `${summary.medianScore.toFixed(1)} / 100`
          : "—",
      sub: summary.medianOutcomeClass
        ? `CLASS: ${summary.medianOutcomeClass.toUpperCase()}`
        : "NO SCORED POOLS",
      color: "#e8a828",
    },
  ];

  const venueLabel =
    launchpad.venueType === "graduated_amm"
      ? "GRADUATED AMM"
      : "BONDING CURVE";

  const poolSubtitle = launchpad.mintSuffix
    ? `${fmtCount(summary.totalTokens)} Solana pools indexed · *${launchpad.mintSuffix} mints`
    : `${fmtCount(summary.totalTokens)} Solana pools indexed`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#111410",
          color: "#ece8dc",
          fontFamily: "sans-serif",
          border: "1px solid #333c2e",
        }}
      >
        {/* Top 10px hazard-block stripe */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            width: "1200px",
            height: "10px",
          }}
        >
          {HAZARD_BLOCKS.map((idx) => (
            <div
              key={idx}
              style={{
                display: "flex",
                width: "50px",
                height: "10px",
                backgroundColor: idx % 2 === 0 ? "#e8a828" : "#141712",
              }}
            />
          ))}
        </div>

        {/* Header band */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            backgroundColor: "#181d15",
            borderBottom: "1px solid #3b4635",
            padding: "14px 48px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: "14px",
            }}
          >
            <div
              style={{
                display: "flex",
                backgroundColor: "#e8a828",
                color: "#111410",
                padding: "5px 12px",
                fontSize: "14px",
                fontWeight: 700,
                letterSpacing: "0.1em",
              }}
            >
              QUARANTINE COMMAND
            </div>
            <span
              style={{
                fontSize: "16px",
                fontWeight: 700,
                letterSpacing: "0.09em",
                color: "#ece8dc",
              }}
            >
              LAUNCHPAD SURVIVAL
            </span>
          </div>

          <span
            style={{
              fontSize: "14px",
              color: "#a7b19e",
              letterSpacing: "0.04em",
            }}
          >
            {`As of ${asOfDate} · ${tier.toUpperCase()}`}
          </span>
        </div>

        {/* Main tactical body */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "26px 48px",
          }}
        >
          {/* Identity + Status Stamp */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "24px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                maxWidth: "820px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: "44px",
                  fontWeight: 700,
                  lineHeight: 1.05,
                  letterSpacing: "-0.01em",
                  color: "#ece8dc",
                }}
              >
                {launchpad.name.toUpperCase()}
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
                    backgroundColor: "#1f261c",
                    border: "1px solid #3b4635",
                    padding: "4px 10px",
                    fontSize: "13px",
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    color: "#e8a828",
                  }}
                >
                  {venueLabel}
                </span>
                <span
                  style={{
                    fontSize: "16px",
                    color: "#a7b19e",
                  }}
                >
                  {poolSubtitle}
                </span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: "6px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  border: `2px solid ${stampStyle.border}`,
                  backgroundColor: stampStyle.bg,
                  color: stampStyle.text,
                  padding: "8px 18px",
                  fontSize: "24px",
                  fontWeight: 700,
                  letterSpacing: "0.1em",
                }}
              >
                {stamp.label}
              </div>
              <span
                style={{
                  fontSize: "12px",
                  letterSpacing: "0.08em",
                  color: "#828d79",
                }}
              >
                SECTOR STATUS
              </span>
            </div>
          </div>

          {/* 4 Tabular Survival Metrics */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              border: "1px solid #3b4635",
              backgroundColor: "#171c15",
            }}
          >
            {metricCells.map((cell, idx) => (
              <div
                key={cell.label}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  padding: "16px 20px",
                  borderRight: idx < 3 ? "1px solid #2a3326" : "none",
                }}
              >
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    letterSpacing: "0.1em",
                    color: "#828d79",
                  }}
                >
                  {cell.label}
                </span>
                <span
                  style={{
                    fontSize: "34px",
                    fontWeight: 700,
                    color: cell.color,
                    marginTop: "6px",
                  }}
                >
                  {cell.value}
                </span>
                <span
                  style={{
                    fontSize: "13px",
                    color: "#a7b19e",
                    marginTop: "4px",
                  }}
                >
                  {cell.sub}
                </span>
              </div>
            ))}
          </div>

          {/* Barricade Integrity Bar + Milestone/Liquidity Readout */}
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
                alignItems: "center",
              }}
            >
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  letterSpacing: "0.1em",
                  color: "#a7b19e",
                }}
              >
                BARRICADE INTEGRITY
              </span>
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  gap: "18px",
                  fontSize: "14px",
                }}
              >
                {outcomeSegments.map((seg) => {
                  const pctText =
                    totalOutcome > 0
                      ? `${((seg.count / totalOutcome) * 100).toFixed(1)}%`
                      : "—";
                  return (
                    <div
                      key={seg.key}
                      style={{
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          width: "10px",
                          height: "10px",
                          backgroundColor: seg.color,
                        }}
                      />
                      <span style={{ color: seg.color, fontWeight: 600 }}>
                        {`${seg.key} ${fmtCount(seg.count)} (${pctText})`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "row",
                width: "100%",
                height: "24px",
                padding: "3px",
                gap: "3px",
                backgroundColor: "#0d100c",
                border: "1px solid #3b4635",
              }}
            >
              {totalOutcome > 0 ? (
                outcomeSegments.map((seg) => {
                  if (seg.count <= 0) return null;
                  return (
                    <div
                      key={seg.key}
                      style={{
                        display: "flex",
                        flex: seg.count,
                        height: "16px",
                        backgroundColor: seg.color,
                      }}
                    />
                  );
                })
              ) : (
                <div
                  style={{
                    display: "flex",
                    width: "100%",
                    height: "16px",
                    backgroundColor: "#2a3326",
                  }}
                />
              )}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                backgroundColor: "#0d100c",
                border: "1px solid #2a3326",
                padding: "9px 16px",
                fontSize: "13px",
                color: "#a7b19e",
              }}
            >
              <span>
                {`MEDIAN POOL LIQ ${fmtUsd(summary.medianReserveUsd)} · MEDIAN 24H VOL ${fmtUsd(summary.medianVolume24hUsd)}`}
              </span>
              <span>
                {`$100K+ ${fmtPct(summary.milestoneShare100kPct)} · $1M+ ${fmtPct(summary.milestoneShare1mPct)} · MED DEATH AGE ${fmtDays(summary.medianDaysToDeath)}`}
              </span>
            </div>
          </div>
        </div>

        {/* Footer attribution */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            backgroundColor: "#0d100c",
            borderTop: "1px solid #3b4635",
            padding: "14px 48px",
            fontSize: "14px",
          }}
        >
          <span style={{ color: "#ece8dc" }}>
            Powered by CoinGecko API · On-chain data by GeckoTerminal
          </span>
          <span style={{ color: "#e8a828", fontWeight: 700 }}>
            {`solana · ${fmtCount(summary.totalTokens)} tokens tracked`}
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}
