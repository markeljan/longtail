import { ImageResponse } from "next/og";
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
    if (cohort !== "latest") {
      return new Response("Cohort not found", { status: 404 });
    }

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
            padding: "52px 60px",
            fontFamily: "sans-serif",
            border: "1px solid #1e2633",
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
                fontSize: "18px",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "#38bdf8",
                fontWeight: 600,
              }}
            >
              Solana Launchpad Survival Index
            </span>
            <span style={{ fontSize: "16px", color: "#64748b" }}>
              Cohort Snapshot
            </span>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div style={{ fontSize: "46px", fontWeight: 700 }}>
              No Launch Cohorts Synced Yet
            </div>
            <div style={{ fontSize: "22px", color: "#94a3b8" }}>
              Run bun run sync to ingest live Solana launchpad cohorts from
              CoinGecko &amp; GeckoTerminal.
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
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
      { width: 1200, height: 630 },
    );
  }

  const { cohort: pt, asOfDate, tier, topLaunchpads } = data;
  const totalOutcome =
    pt.outcomeCounts.thriving +
    pt.outcomeCounts.surviving +
    pt.outcomeCounts.zombie +
    pt.outcomeCounts.dead;

  const outcomeSegments = [
    { key: "Thriving", count: pt.outcomeCounts.thriving, color: "#10b981" },
    { key: "Surviving", count: pt.outcomeCounts.surviving, color: "#38bdf8" },
    { key: "Zombie", count: pt.outcomeCounts.zombie, color: "#f59e0b" },
    { key: "Dead", count: pt.outcomeCounts.dead, color: "#f43f5e" },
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
        {/* Top bar */}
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
              fontSize: "18px",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#38bdf8",
              fontWeight: 600,
            }}
          >
            Solana Launchpad Survival • Cohort Report
          </span>
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              gap: "12px",
              alignItems: "center",
            }}
          >
            <span
              style={{
                fontSize: "15px",
                color: "#94a3b8",
                backgroundColor: "#11151d",
                border: "1px solid #1e2633",
                borderRadius: "6px",
                padding: "6px 12px",
              }}
            >
              {pt.granularity === "week" ? "Weekly Cohort" : "Daily Cohort"}
            </span>
            <span style={{ fontSize: "16px", color: "#64748b" }}>
              {`As of ${asOfDate} (${tier})`}
            </span>
          </div>
        </div>

        {/* Headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          <div style={{ display: "flex", fontSize: "48px", fontWeight: 700 }}>
            {`Cohort ${pt.cohortKey}`}
          </div>
          <div style={{ display: "flex", fontSize: "21px", color: "#94a3b8" }}>
            {`${fmtCount(pt.tokenCount)} Solana tokens launched • ${outcomeSegments
              .map((s) => `${s.key} ${fmtCount(s.count)}`)
              .join(" • ")}`}
          </div>
        </div>

        {/* Survival + Score cards */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            gap: "18px",
          }}
        >
          {[
            {
              label: "1d Survival",
              value: fmtPct(pt.survival1d.ratePct),
              sub: `n=${pt.survival1d.eligibleCount}`,
              color: "#10b981",
            },
            {
              label: "7d Survival",
              value: fmtPct(pt.survival7d.ratePct),
              sub: `n=${pt.survival7d.eligibleCount}`,
              color: "#38bdf8",
            },
            {
              label: "30d Survival",
              value: fmtPct(pt.survival30d.ratePct),
              sub: `n=${pt.survival30d.eligibleCount}`,
              color: "#a78bfa",
            },
            {
              label: "Median Score",
              value:
                pt.medianScore !== null
                  ? `${pt.medianScore.toFixed(1)}/100`
                  : "—",
              sub: "Composite quality",
              color: "#f1f5f9",
            },
          ].map((c) => (
            <div
              key={c.label}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#11151d",
                border: "1px solid #1e2633",
                borderRadius: "12px",
                padding: "16px 20px",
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
                {c.label}
              </span>
              <span
                style={{
                  fontSize: "34px",
                  fontWeight: 700,
                  color: c.color,
                  marginTop: "6px",
                }}
              >
                {c.value}
              </span>
              <span
                style={{
                  fontSize: "14px",
                  color: "#94a3b8",
                  marginTop: "4px",
                }}
              >
                {c.sub}
              </span>
            </div>
          ))}
        </div>

        {/* Outcome Split Bar + Top Launchpads */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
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
                return (
                  <div
                    key={seg.key}
                    style={{
                      width: `${(seg.count / totalOutcome) * 100}%`,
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

          {topLaunchpads.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                gap: "14px",
              }}
            >
              {topLaunchpads.slice(0, 4).map((lp) => (
                <div
                  key={lp.name}
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    backgroundColor: "#11151d",
                    border: "1px solid #1e2633",
                    borderRadius: "8px",
                    padding: "10px 14px",
                    fontSize: "14px",
                  }}
                >
                  <span style={{ color: "#f1f5f9", fontWeight: 600 }}>
                    {lp.name}
                  </span>
                  <span style={{ color: "#94a3b8" }}>
                    {`${lp.tokenCount} • 7d ${fmtPct(lp.survival7dPct)}`}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Footer attribution */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid #1e2633",
            paddingTop: "16px",
            fontSize: "16px",
            color: "#94a3b8",
          }}
        >
          <span>Data powered by CoinGecko API • GeckoTerminal</span>
          <span style={{ color: "#64748b" }}>launchpad-survival</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
