import { getDashboardData } from "@/lib/data";
import { buildAllFeed, toRss } from "@/lib/feeds";
import { siteOrigin } from "@/lib/site";

// Built on first request and cached like the page; the daily refresh clears it (see /api/refresh).
export const dynamic = "force-static";
export const revalidate = 86400;

/** All sections' updates in one RSS feed. The list of per-section feeds is at /feeds.json. */
export async function GET() {
  const origin = siteOrigin();
  const feed = buildAllFeed(await getDashboardData(), origin);
  return new Response(toRss(feed, `${origin}/feed`), { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
