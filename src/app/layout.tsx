import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const description =
  "Paste any Solana wallet address. See what it holds, what it could really be sold for, its red flags and what to fix, in plain English. Read-only, with every number sourced from the CoinGecko API.";

export const metadata: Metadata = {
  title: "Wallet Checkup: a plain-English health check for any Solana wallet",
  description,
  openGraph: { title: "Wallet Checkup", description, type: "website", siteName: "Wallet Checkup" },
  // The preview picture is src/app/opengraph-image.png; X falls back to it for the large card.
  twitter: { card: "summary_large_image", title: "Wallet Checkup", description },
};

// Runs before the page paints, so there's no flash of the wrong theme. Only "light" or "dark" is accepted.
const themeScript = `try{var t=localStorage.getItem("wc-theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}