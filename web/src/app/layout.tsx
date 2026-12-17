import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FlipList Studio — Flipkart Listing Templates & Seller Hub Sync",
  description:
    "Save Flipkart Seller Hub listing templates once, reuse them by Template ID via Chrome Extension, and manage seller accounts and listed items online.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen bg-[#F6F5F1] text-[#14171F]">{children}</body>
    </html>
  );
}
