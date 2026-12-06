import { SECTIONS } from "@/lib/sections";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-static";

/** Index of the per-section feeds: JSON here, or OPML at /feed.opml for feed readers. */
export function GET() {
  const origin = siteOrigin();
  return Response.json({
    title: "AI Bubble Monitor feeds",
    description:
      "One feed per dashboard section: a daily snapshot item with the section's current numbers, plus dated items for events (deals, SPV events, CDS readings, filings, user figures, news). RSS 2.0 at rss, JSON Feed 1.1 at json.",
    opml: `${origin}/feed.opml`,
    feeds: SECTIONS.map((s) => ({ id: s.id, title: s.label, page: `${origin}/#${s.id}`, rss: `${origin}/feed/${s.id}`, json: `${origin}/feed/${s.id}.json` })),
  });
}
