import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

const [font, logo] = await Promise.all([
  readFile(join(process.cwd(), "assets/fonts/DMSans-Bold.ttf")),
  readFile(join(process.cwd(), "public/brand/og-logo.png")),
]);
const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

/** The shared Open Graph card: logo, an amber line, and a large headline. */
export function ogImage(line: string, headline: string, headlineSize = 104): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#1F2A44",
          padding: "70px 80px",
          fontFamily: "DM Sans",
          fontWeight: 700,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} width={640} height={203} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 44, color: "#E3A33B" }}>{line}</div>
          <div style={{ fontSize: headlineSize, color: "#F3EBDD", letterSpacing: -3, marginTop: 8 }}>{headline}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "DM Sans", data: font, style: "normal", weight: 700 }] },
  );
}
