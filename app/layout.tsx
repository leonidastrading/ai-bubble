import type { Metadata } from "next";
import { SECTIONS } from "@/lib/sections";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Bubble Monitor",
  description:
    "Daily dashboard of AI bubble stress signals: chips, hyperscalers, neoclouds, private credit, BDCs, GPU rental prices, credit spreads, labor and news.",
  // Feed autodiscovery (<link rel="alternate">) so readers and bots given the page find the per-section feeds.
  alternates: {
    types: {
      // The combined feed first: readers that take the first link get everything.
      "application/rss+xml": [
        { url: "/feed", title: "AI Bubble Monitor: all updates" },
        ...SECTIONS.map((s) => ({ url: `/feed/${s.id}`, title: `AI Bubble Monitor: ${s.label}` })),
      ],
      "application/feed+json": SECTIONS.map((s) => ({ url: `/feed/${s.id}.json`, title: `AI Bubble Monitor: ${s.label} (JSON)` })),
    },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
