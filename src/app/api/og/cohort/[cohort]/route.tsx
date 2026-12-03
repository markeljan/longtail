import { ImageResponse } from "next/og";
import { getSectorStatusStamp } from "@/components/Formatters";
import { getCohortOgData } from "@/lib/app-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fmtPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  return `${val.toFixed(1)}%`;
}

function fmtCount(val: number): string {
  return new Intl.NumberFormat("en-US").format(val);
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

function renderEmptyCohortPng(cohortParam: string) {
  const headline =
    cohortParam === "latest"
      ? "AWAITING INITIAL COHORT SYNC"
      : `COHORT ${cohortParam} — NO POOLS INDEXED`;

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
              COHORT WAVE REPORT
            </span>
          </div>

          <span style={{ fontSize: "14px", color: "#a7b19e" }}>
            {`Requested: ${cohortParam}`}
          </span>
        </div>

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: "18px",
            padding: "40px 48px",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: "42px",
              fontWeight: 700,
              color: "#ece8dc",
            }}
          >
            {headline}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "20px",
              color: "#a7b19e",
              lineHeight: 1.45,
            }}
          >
            Run bun run sync to ingest live Solana launchpad cohorts from
            CoinGecko &amp; GeckoTerminal into local SQLite.
          </div>
          <div
            style={{
              display: "flex",
              border: "1px solid #3b4635",
              backgroundColor: "#171c15",
              padding: "14px 20px",
              fontSize: "15px",
              color: "#e8a828",
              fontWeight: 600,
            }}
          >
            Zero fabricated baselines · All survival metrics remain — until
            verified API snapshots exist.
          </div>
        </div>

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
          <span style={{ color: "#828d79" }}>solana · 0 tokens in wave</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ cohort: string }> },
) {
  const { cohort } = await context.params;
  const isValidKey =
    cohort === "latest" || /^\d{4}-\d{2}-\d{2}$/.test(cohort);
  if (!isValidKey) {
    return new Response("Invalid cohort key", { status: 400 });
  }

  const data = await getCohortOgData(cohort);
  if (!data) {
    return renderEmptyCohortPng(cohort);
  }

  const { cohort: pt, asOfDate, tier, topLaunchpads } = data;
  const stamp = getSectorStatusStamp({
    totalTokens: pt.tokenCount,
    medianScore: pt.medianScore,
    outcomeCounts: pt.outcomeCounts,
  });
  const stampStyle = STAMP_COLORS[stamp.tone];

  const totalOutcome =
    pt.outcomeCounts.thriving +
    pt.outcomeCounts.surviving +
    pt.outcomeCounts.zombie +
    pt.outcomeCounts.dead;

  const outcomeSegments = [
    { key: "Thriving", count: pt.outcomeCounts.thriving, color: "#4aba6a" },
    { key: "Surviving", count: pt.outcomeCounts.surviving, color: "#4a90b8" },
    { key: "Zombie", count: pt.outcomeCounts.zombie, color: "#d98a22" },
    { key: "Dead", count: pt.outcomeCounts.dead, color: "#d13b30" },
  ];

  const metricCells = [
    {
      label: "1D SURVIVAL",
      value: fmtPct(pt.survival1d.ratePct),
      sub:
        pt.survival1d.eligibleCount > 0
          ? `n=${fmtCount(pt.survival1d.eligibleCount)} eligible`
          : "Sample too young",
      color: "#4aba6a",
    },
    {
      label: "7D SURVIVAL",
      value: fmtPct(pt.survival7d.ratePct),
      sub:
        pt.survival7d.eligibleCount > 0
          ? `n=${fmtCount(pt.survival7d.eligibleCount)} eligible`
          : "Sample too young",
      color: "#4a90b8",
    },
    {
      label: "30D SURVIVAL",
      value: fmtPct(pt.survival30d.ratePct),
      sub:
        pt.survival30d.eligibleCount > 0
          ? `n=${fmtCount(pt.survival30d.eligibleCount)} eligible`
          : "Sample too young",
      color: "#ece8dc",
    },
    {
      label: "MEDIAN SCORE",
      value:
        pt.medianScore !== null ? `${pt.medianScore.toFixed(1)} / 100` : "—",
      sub: "Composite quality",
      color: "#e8a828",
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
              COHORT WAVE REPORT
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
            padding: "24px 48px",
          }}
        >
          {/* Cohort Title + Status Stamp */}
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
                gap: "8px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: "46px",
                  fontWeight: 700,
                  lineHeight: 1.05,
                  letterSpacing: "-0.01em",
                  color: "#ece8dc",
                }}
              >
                {`Cohort ${pt.cohortKey}`}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: "16px",
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  color: "#e8a828",
                }}
              >
                {`${pt.granularity.toUpperCase()} LAUNCH WAVE · ${fmtCount(pt.tokenCount)} SOLANA TOKENS`}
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
                WAVE STATUS
              </span>
            </div>
          </div>

          {/* 4 Tabular Metrics */}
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

          {/* Segmented Barricade Integrity Bar + Top Sectors */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "12px",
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
                height: "22px",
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
                        height: "14px",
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
                    height: "14px",
                    backgroundColor: "#2a3326",
                  }}
                />
              )}
            </div>

            {topLaunchpads.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  border: "1px solid #2a3326",
                  backgroundColor: "#0d100c",
                }}
              >
                {topLaunchpads.slice(0, 4).map((lp, idx, arr) => (
                  <div
                    key={lp.name}
                    style={{
                      flex: 1,
                      display: "flex",
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "10px 14px",
                      fontSize: "13px",
                      borderRight:
                        idx < arr.length - 1 ? "1px solid #2a3326" : "none",
                    }}
                  >
                    <span style={{ color: "#ece8dc", fontWeight: 700 }}>
                      {lp.name}
                    </span>
                    <span style={{ color: "#a7b19e" }}>
                      {`${fmtCount(lp.tokenCount)} · 7d ${fmtPct(lp.survival7dPct)} · ${lp.medianScore !== null ? lp.medianScore.toFixed(1) : "—"}`}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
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
            {`solana · ${fmtCount(pt.tokenCount)} tokens in wave`}
          </span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
