import { SECTIONS } from "@/lib/sections";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-static";

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** All section feeds as one OPML file, for importing into a feed reader in one go. */
export function GET() {
  const origin = siteOrigin();
  const outlines = SECTIONS.map((s) => `      <outline type="rss" text="${xml(s.label)}" title="${xml(s.label)}" xmlUrl="${origin}/feed/${s.id}" htmlUrl="${origin}/#${s.id}" />`).join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>AI Bubble Monitor feeds</title></head>
  <body>
    <outline text="AI Bubble Monitor">
      <outline type="rss" text="All updates" title="All updates" xmlUrl="${origin}/feed" htmlUrl="${origin}/" />
${outlines}
    </outline>
  </body>
</opml>
`,
    { headers: { "content-type": "text/x-opml; charset=utf-8" } },
  );
}
