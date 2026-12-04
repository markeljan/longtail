import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "180px",
          height: "180px",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#0d100d",
          border: "6px solid #3b4635",
          position: "relative",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "20px",
            backgroundColor: "#e8a828",
            display: "flex",
          }}
        />
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            padding: "20px 22px 22px 22px",
            background:
              "linear-gradient(180deg, #251a14 0%, #141913 62%, #0d100d 100%)",
          }}
        >
          {/* Left Safe Gate + Emerald Beacon */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <div
              style={{
                width: "18px",
                height: "18px",
                borderRadius: "999px",
                backgroundColor: "#22c55e",
                boxShadow: "0 0 18px rgba(34, 197, 94, 0.75)",
              }}
            />
            <div
              style={{
                width: "42px",
                height: "72px",
                border: "5px solid #5b6651",
                borderBottom: "6px solid #e8a828",
                backgroundColor: "rgba(34, 197, 94, 0.14)",
                display: "flex",
              }}
            />
          </div>

          {/* Right Verdict Signal Bars */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: "10px",
            }}
          >
            <div
              style={{
                width: "18px",
                height: "60px",
                backgroundColor: "#ef4444",
              }}
            />
            <div
              style={{
                width: "18px",
                height: "42px",
                backgroundColor: "#e8a828",
              }}
            />
            <div
              style={{
                width: "18px",
                height: "82px",
                backgroundColor: "#22c55e",
              }}
            />
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
