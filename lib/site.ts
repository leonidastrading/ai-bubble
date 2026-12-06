/**
 * Public base URL for links in feeds. Static routes can't read the request, so this comes from SITE_URL if set,
 * else Vercel's production domain, else localhost.
 */
export function siteOrigin(): string {
  const raw = process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  return raw.replace(/\/$/, "");
}
