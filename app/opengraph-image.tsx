import { ImageResponse } from "next/og";

export const alt = "Third Strike: the made-up sample group's card, showing the day to file by";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** One share image for every page. It shows the made-up sample group, never a real group's status. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#ffffff", display: "flex", padding: 64, gap: 56, color: "#11152b" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 560 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700 }}>
            <div style={{ display: "flex", gap: 4 }}>
              <div style={{ width: 14, height: 34, background: "#ffffff", boxShadow: "inset 0 0 0 3px #11152b" }} />
              <div style={{ width: 14, height: 34, background: "#f6e36a" }} />
              <div style={{ width: 14, height: 34, background: "#f5b6c8" }} />
            </div>
            Third Strike
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ fontSize: 76, fontWeight: 900, lineHeight: 1, letterSpacing: -2 }}>Beat the date.</div>
            <div style={{ fontSize: 30, lineHeight: 1.3, color: "#3d4366" }}>
              The day a Georgia PTA, booster club or youth league files its yearly IRS form by, to keep its tax-exempt status.
            </div>
          </div>
          <div style={{ fontSize: 24, color: "#0034eb", fontWeight: 700 }}>third-strike.amplify.app</div>
        </div>
        <div style={{ position: "relative", display: "flex", width: 460, height: 500 }}>
          <div style={{ position: "absolute", left: 28, top: 28, width: 420, height: 460, background: "#f5b6c8" }} />
          <div style={{ position: "absolute", left: 14, top: 14, width: 420, height: 460, background: "#f6e36a" }} />
          <div style={{ position: "absolute", left: 0, top: 0, width: 420, height: 460, background: "#ffffff", boxShadow: "inset 0 0 0 3px #11152b", padding: 34, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 22, color: "#3d4366" }}>Sample group, made up</div>
            <div style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1 }}>Maple Ridge Band Boosters</div>
            <div style={{ fontSize: 24 }}>Two yearly forms missing in a row</div>
            <div style={{ display: "flex", gap: 8 }}>
              <div style={{ width: 30, height: 30, background: "#11152b" }} />
              <div style={{ width: 30, height: 30, background: "#11152b" }} />
              <div style={{ width: 30, height: 30, background: "rgba(17,21,43,0.12)" }} />
            </div>
            <div style={{ fontSize: 22, marginTop: 18 }}>File by</div>
            <div style={{ fontSize: 46, fontWeight: 900, color: "#8e0a1f" }}>May 17, 2027</div>
            <div style={{ fontSize: 22 }}>About ten minutes, free, online.</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
