import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Montserrat, Latin, one variable file for every weight we use. Served from
// the app rather than fetched from Google at build time.
const montserrat = localFont({
  src: [{ path: "../public/fonts/Montserrat-Variable-latin.woff2", weight: "400 800", style: "normal" }],
  variable: "--font-montserrat",
  display: "swap",
});

const noe = localFont({
  src: [{ path: "../public/fonts/NoeDisplay-Bold.woff2", weight: "700", style: "normal" }],
  variable: "--font-noe",
  display: "swap",
});

/** Blast's pages are invitations and an admin tool, never for search engines. */
export const metadata: Metadata = {
  title: "Dayworker",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbed23",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${montserrat.variable} ${noe.variable}`}>
      <body>{children}</body>
    </html>
  );
}
