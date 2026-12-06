import { getDashboardData } from "@/lib/data";
import { buildAllFeed, buildFeed, toJsonFeed, toRss } from "@/lib/feeds";
import { siteOrigin } from "@/lib/site";

// Built on first request and cached like the page; the daily refresh clears it (see /api/refresh).
export const dynamic = "force-static";
export const revalidate = 86400;

/** RSS 2.0 for /feed/<section> (or /feed/<section>.json for JSON Feed 1.1). */
export async function GET(_req: Request, { params }: { params: Promise<{ section: string }> }) {
  const { section: raw } = await params;
  const json = raw.endsWith(".json");
  const id = raw.replace(/\.(json|xml|rss)$/, "");
  const origin = siteOrigin();
  // "all" is the combined feed (also at /feed), here so it has a JSON version at /feed/all.json.
  const feed = id === "all" ? buildAllFeed(await getDashboardData(), origin) : buildFeed(id, await getDashboardData(), origin);
  if (!feed) return new Response("Unknown section. See /feeds.json for the list.\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const self = `${origin}/feed/${id}${json ? ".json" : ""}`;
  return json
    ? Response.json(toJsonFeed(feed, self), { headers: { "content-type": "application/feed+json; charset=utf-8" } })
    : new Response(toRss(feed, self), { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
