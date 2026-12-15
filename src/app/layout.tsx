import type { Metadata, Viewport } from "next";
import { DM_Sans } from "next/font/google";
import { headers } from "next/headers";
import { siteUrl } from "@/server/site-url";
import { MODE_BOOT_SCRIPT } from "@/walkthrough/deep-link";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-dm-sans",
  display: "swap",
});

const HOME_TITLE = "Bisaat Club | PS5, Sim Racing, Board Games and a Free Library in Frazer Town, Bangalore";
const DESCRIPTION =
  "Bisaat Club is a place to hang out on Coles Road, Frazer Town. PS5 gaming, sim racing rigs, board games and a free library. Open 11 AM to 11 PM, every day.";

export async function generateMetadata(): Promise<Metadata> {
  const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  return {
    metadataBase: await siteUrl(),
    title: HOME_TITLE,
    description: DESCRIPTION,
    openGraph: {
      type: "website",
      siteName: "Bisaat Club",
      locale: "en_IN",
      title: HOME_TITLE,
      description: DESCRIPTION,
    },
    verification: googleVerification ? { google: googleVerification } : undefined,
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1F2A44",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading request headers opts the tree into dynamic rendering, which is what lets
  // Next apply the per-request CSP nonce (set by src/proxy.ts) to its own scripts.
  // The page reads the same nonce for its JSON-LD <script>.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" data-mode="day" className={dmSans.variable} suppressHydrationWarning>
      <head>
        {/* Sets data-mode before first paint (dark scheme or #...-night), so the sheet never fades from cream */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: MODE_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
