import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The three carbon copies: white, canary, pink, on carbon blue. */
export default function AppleIcon() {
  const bar = (background: string) => <div style={{ width: 34, height: 100, background }} />;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#0034eb", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
        {bar("#ffffff")}
        {bar("#f6e36a")}
        {bar("#f5b6c8")}
      </div>
    ),
    size,
  );
}
