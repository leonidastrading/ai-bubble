import { FRED_SERIES, TICKER_GROUPS } from "./config";
import { creditStress, impliedDefault5y } from "./credit-stress";
import type { DashboardData } from "./data";
import { SECTIONS } from "./sections";
import usersData from "@/data/ai-users.json";
import anthropicData from "@/data/anthropic.json";
import dealsData from "@/data/ai-deals.json";
import softwareData from "@/data/bdc-software.json";

/**
 * A feed per page section, for bots: one snapshot item a day with the section's current numbers, plus dated
 * items for the things that happen in it (deals, SPV events, CDS readings, filings, user figures, news...).
 */

export type FeedItem = { id: string; title: string; url: string; date: string; text: string };
export type Feed = { id: string; title: string; description: string; url: string; updated: string; items: FeedItem[] };

const MAX_ITEMS = 100;

const num = (v: number | null | undefined, digits = 1) => (v == null || !Number.isFinite(v) ? "n/a" : v.toLocaleString("en-US", { maximumFractionDigits: digits }));
const pct = (v: number | null | undefined, digits = 1) => (v == null || !Number.isFinite(v) ? "n/a" : `${v >= 0 ? "+" : ""}${v.toFixed(digits)}%`);
/** $ millions, sign before the dollar sign: −$567M. */
const usdM = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "n/a" : `${v < 0 ? "−" : ""}$${num(Math.abs(v), 0)}M`);
const times = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "n/a" : `${num(v, 2)}x`);
const iso = (date: string) => (date.length === 10 ? `${date}T12:00:00.000Z` : new Date(date).toISOString());

/** A FRED value with its unit: "$" units ($B, $M, $/kWh) prefix the number, others follow it. */
function withUnit(v: number | null | undefined, unit: string): string {
  if (v == null || !Number.isFinite(v)) return "n/a";
  if (unit.startsWith("$")) return `${v < 0 ? "−" : ""}$${num(Math.abs(v), 3)}${unit.slice(1)}`;
  return `${num(v, 3)}${unit ? ` ${unit}` : ""}`;
}

function fredLines(d: DashboardData, groups: string[]): string[] {
  return FRED_SERIES.filter((s) => groups.includes(s.group) && !s.hidden).flatMap((s) => {
    const f = d.fred[s.id];
    return f ? [`${s.title}: ${withUnit(f.last, s.unit)} (${f.lastDate}); change vs a year earlier ${withUnit(f.changeYoY, s.unit)} [FRED ${s.id}]`] : [];
  });
}

/** Section-specific current numbers, one fact per line. */
function snapshotLines(id: string, d: DashboardData): string[] {
  const group = TICKER_GROUPS.find((g) => g.id === id);
  if (group)
    return group.tickers.map((t) => {
      const q = d.quotes[t.symbol];
      return q ? `${t.symbol} (${t.name}): ${num(q.last, 2)}; 1d ${pct(q.chg1d)}, 1m ${pct(q.chg1m)}, YTD ${pct(q.chgYtd)}, ${pct(q.drawdown)} vs 52-week high` : `${t.symbol} (${t.name}): price unavailable`;
    });

  switch (id) {
    case "signals":
      return [`Composite bubble stress: ${num(d.score, 0)}/100 (0 calm, 100 crisis)`, ...d.signals.map((s) => `${s.label}: ${s.value}; stress ${s.score}/100 (${s.stage})`)];
    case "capex":
      return [
        ...(d.capexAggregate
          ? [`Combined: capex ${num(d.capexAggregate.capexToRevenue * 100, 0)}% of revenue; capex ${pct(d.capexAggregate.capexYoY, 0)} vs revenue ${pct(d.capexAggregate.revenueYoY, 0)} year on year`]
          : []),
        ...d.capex.map((c) => `${c.name} (${c.symbol}), TTM to ${c.periodEnd}: capex $${num(c.capexTtm / 1e9, 1)}B, ${num(c.capexToRevenue * 100, 0)}% of revenue; capex ${pct(c.capexYoY, 0)}, revenue ${pct(c.revenueYoY, 0)} YoY`),
      ];
    case "users":
      return usersData.series.map((s) => {
        const p = s.points[s.points.length - 1];
        return `${s.lab} ${s.product}, ${s.metric}: ${num(p.value, 1)}M (${p.date})${"sourceType" in s && s.sourceType ? " [third-party estimate]" : ""}`;
      });
    case "anthropic": {
      const q = anthropicData.quarters[anthropicData.quarters.length - 1];
      const ipo = anthropicData.ipo;
      const value = d.network?.nodes.find((n) => n.id === "ANTHROPIC");
      return [
        `Status: ${anthropicData.status}`,
        ...(value?.valueB ? [`Value: $${num(value.valueB, 0)}B (${value.basis === "market" ? "market value" : "private valuation"}, ${value.asOf})`] : []),
        `${q.period}: revenue ${usdM(q.revenue)}, operating expenses ${usdM(q.opex)}, operating income ${usdM(q.operatingIncome)}, net income ${usdM(q.netIncome)}, compute ${num((q.compute / q.revenue) * 100, 0)}% of revenue`,
        `Run-rate revenue: ~$${anthropicData.facts.runRateRevenueB.value}B (${anthropicData.facts.runRateRevenueB.asOf})`,
        `Cash $${anthropicData.facts.cashB}B + short-term investments $${anthropicData.facts.shortTermInvestmentsB}B (${anthropicData.facts.asOf})`,
        ...(ipo ? [`IPO: $${ipo.priced ?? `${ipo.priceLow}-${ipo.priceHigh}`} a share, ${num(ipo.sharesOffered / 1e6, 0)}M shares; ${num(ipo.sharesOutstandingAfter / 1e9, 2)}B shares outstanding`] : []),
      ];
    }
    case "circular":
      return [
        ...(d.nvidia ? [`Nvidia, quarter to ${d.nvidia.periodEnd}: days sales outstanding ${num(d.nvidia.dso, 0)}, days inventory ${num(d.nvidia.dio, 0)}`] : []),
        ...(d.nvidia?.privateStakes != null ? [`Nvidia non-marketable equity stakes: $${num(d.nvidia.privateStakes / 1e9, 1)}B`] : []),
        ...twoWayDeals().map((l) => `Two-way: ${l}`),
      ];
    case "web":
      return [
        `${dealsData.nodes.length} companies, ${dealsData.edges.length} deals (updated ${dealsData.updated})`,
        ...(d.network?.nodes ?? []).map((n) => `${n.name}: value $${num(n.valueB, 0)}B (${n.basis}), disclosed deals $${num(n.dealsB, 0)}B`),
      ];
    case "spv":
      return [
        `${d.spv.spvs.length} vehicles, $${num(d.spv.totalDebtB, 1)}B of debt (updated ${d.spv.updated})`,
        ...(d.spv.worstPrice ? [`Lowest reported price: ${d.spv.worstPrice.spv} at ${d.spv.worstPrice.price} (${d.spv.worstPrice.asOf})`] : []),
        ...d.spv.spvs.map((v) => `${v.name}: $${num(v.debtB, 1)}B debt, ${v.status}${v.stress ? `, last price ${v.stress.price} (${v.stress.asOf})` : ""}${v.pricing ? `, SOFR+${v.pricing.spreadBps}` : ""}`),
      ];
    case "software":
      return [
        ...softwareData.bdcs.map((b) => `${b.symbol}: software ${num(b.pct, 1)}% of portfolio at fair value (${b.asOf}; prior ${num(b.priorPct, 1)}%)`),
        ...d.bdcs.map((b) => `${b.symbol}: price ÷ NAV ${times(b.priceToNav)} (NAV as of ${b.navAsOf ?? "n/a"})`),
      ];
    case "bdcs":
      return [`Median BDC price ÷ NAV: ${times(d.bdcPriceToNav)}`, ...d.bdcs.map((b) => `${b.symbol}: price ${num(b.price, 2)}, NAV ${num(b.nav, 2)} (${b.navAsOf ?? "n/a"}), price ÷ NAV ${times(b.priceToNav)}`)];
    case "gpu":
      return [...d.gpu.map((g) => `${g.model}: median $${num(g.median, 2)}/GPU-hour across ${g.offers} offers`), `H100 change over 30 days: ${pct(d.gpuChange30d)}`];
    case "intel":
      return [
        ...(d.intel.gap ? [`Open vs closed frontier gap: ${num(d.intel.gap.gap, 1)} ECI points (best closed ${d.intel.gap.bestClosed.model}, best open ${d.intel.gap.bestOpen.model})`] : []),
        `Frontier blended price: $${num(d.intel.frontierBlended, 2)} per million tokens`,
        ...(d.intel.cheapestNearFrontier ? [`Cheapest near-frontier model: ${d.intel.cheapestNearFrontier.model} at $${num(d.intel.cheapestNearFrontier.blended, 2)}/M tokens`] : []),
        ...fredLines(d, ["energy"]),
      ];
    case "valuation":
      return d.valuation.gauges.map((g) => `${g.label}: ${g.value} (${g.status}; ${g.rule})`);
    case "odds":
      return d.polymarket.flatMap((e) => e.markets.map((m) => `${e.label}, ${m.label}: ${num(m.prob, 1)}% (1-week change ${num(m.change1w, 1)} pts) [${e.url}]`));
    case "credit":
      return [
        ...creditStress.borrowers.flatMap((b) => {
          const c = b.cds[b.cds.length - 1];
          const bond = b.bonds[b.bonds.length - 1];
          return [
            ...(c ? [`${b.name} 5y CDS: ${num(c.bps, 1)} bp (${c.date}), implied 5-year default ${num(impliedDefault5y(c.bps), 0)}%`] : []),
            ...(bond ? [`${b.name} ${bond.name}: ${num(bond.price, 2)} cents${bond.yield != null ? `, ${num(bond.yield, 2)}% yield` : ""} (${bond.date})`] : []),
          ];
        }),
        ...fredLines(d, ["stress", "credit"]),
      ];
    case "fed":
      return [
        ...(d.aiShare ? [`S&P 500 weight tied to AI: ${num(d.aiShare.totalAi, 1)}% (${d.aiShare.asOf}); ${d.aiShare.groups.map((g) => `${g.label} ${num(g.weight, 1)}%`).join(", ")}`] : []),
        ...(d.rotation
          ? [`Breadth rotation (RSP ÷ SPY, 3 weeks): ${pct(d.rotation.change)} (${d.rotation.asOf}), percentile ${num(d.rotation.percentile, 1)}, regime ${d.rotation.regime}; SPY ${pct(d.rotation.spyVsHigh)} vs 1-yr high`]
          : []),
        ...fredLines(d, ["fed"]),
      ];
    case "gdp":
      return [
        ...(d.dcCounts.dcmap ? [`US data centers (dcmap.us): ${d.dcCounts.dcmap.operational} operational, ${d.dcCounts.dcmap.construction} under construction, ${d.dcCounts.dcmap.planned} planned, ${d.dcCounts.dcmap.paused} paused`] : []),
        ...fredLines(d, ["gdp"]),
      ];
    case "labor":
      return fredLines(d, ["labor"]);
    case "consumer":
      return fredLines(d, ["consumer"]);
    case "economy":
      return [
        ...(d.ramp
          ? [
              `Ramp AI Index, ${d.ramp.asOf.slice(0, 7)}: ${num(d.ramp.overall[d.ramp.overall.length - 1]?.v, 1)}% of US businesses paying for AI`,
              ...d.ramp.tokens.spendShare.map((s) => `Token spend share, week ending ${d.ramp!.tokens.week}: ${s.name} ${num(s.now, 1)}% (month earlier ${num(s.prev, 1)}%)`),
            ]
          : []),
        ...(d.intel.adoption?.using.length
          ? [`Census: ${num(d.intel.adoption.using[d.intel.adoption.using.length - 1].v, 1)}% of US businesses used AI in the last two weeks (${d.intel.adoption.using[d.intel.adoption.using.length - 1].t})`]
          : []),
        ...fredLines(d, ["economy"]),
      ];
    case "trends":
      return d.trends.map((t) => `${t.title}: ${t.data ? (t.live ? "live" : "last saved copy") : "unavailable"}`);
    case "news":
      return d.news.map((n) => `${n.title}: ${n.items.length} recent headlines`);
    case "playbook":
      return [...d.signals].sort((a, b) => b.score - a.score).slice(0, 8).map((s) => `Most stressed: ${s.label} ${s.score}/100 (${s.value})`);
    default:
      return [];
  }
}

function twoWayDeals(): string[] {
  const names = Object.fromEntries(dealsData.nodes.map((n) => [n.id, n.name]));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const e of dealsData.edges) {
    const key = [e.from, e.to].sort().join("|");
    if (seen.has(key)) continue;
    const back = dealsData.edges.filter((x) => x.from === e.to && x.to === e.from);
    if (!back.length) continue;
    seen.add(key);
    const there = dealsData.edges.filter((x) => x.from === e.from && x.to === e.to);
    const sum = (xs: typeof there) => xs.map((x) => `${x.type}${x.amountB != null ? ` $${x.amountB}B` : ""}`).join(" + ");
    out.push(`${names[e.from]} → ${names[e.to]}: ${sum(there)}; back: ${sum(back)}`);
  }
  return out;
}

/** Dated things that happened in the section, newest first after sorting. */
function eventItems(id: string, d: DashboardData, link: string): FeedItem[] {
  const names = Object.fromEntries(dealsData.nodes.map((n) => [n.id, n.name]));
  switch (id) {
    case "users":
      return usersData.series.flatMap((s) =>
        s.points.map((p) => ({
          id: `users:${s.id}:${p.date}`,
          title: `${s.lab} ${s.product}: ${num(p.value, 1)}M (${s.metric})`,
          url: p.source,
          date: p.date,
          text: p.note,
        })),
      );
    case "anthropic":
      return [
        ...anthropicData.quarters.map((q) => ({
          id: `anthropic:${q.period}`,
          title: `Anthropic ${q.period}: revenue ${usdM(q.revenue)}, operating income ${usdM(q.operatingIncome)}`,
          url: q.source,
          date: q.end,
          text: `Revenue ${usdM(q.revenue)}; compute ${usdM(q.compute)}; operating expenses ${usdM(q.opex)}; operating income ${usdM(q.operatingIncome)}; net income ${usdM(q.netIncome)} (${q.filing}).`,
        })),
        ...(anthropicData.ipo?.listed
          ? [
              {
                id: "anthropic:ipo",
                title: `Anthropic listed on ${anthropicData.ipo.exchange} (${anthropicData.ticker}) at $${anthropicData.ipo.priced}`,
                url: anthropicData.ipo.source,
                date: anthropicData.ipo.listed,
                text: anthropicData.status,
              },
            ]
          : []),
      ];
    case "web":
      return dealsData.edges
        .filter((e) => e.date)
        .map((e) => ({
          id: `deal:${e.from}:${e.to}:${e.type}:${e.date}`,
          title: `${names[e.from]} → ${names[e.to]}: ${e.type}${e.amountB != null ? ` $${e.amountB}B` : ""} (${e.status})`,
          url: e.source,
          date: e.date!,
          text: e.label,
        }));
    case "spv":
      return d.spv.spvs.flatMap((v) => [
        ...(v.date ? [{ id: `spv:${v.id}`, title: `${v.name}: $${num(v.debtB, 1)}B ${v.type} vehicle (${v.status})`, url: v.source, date: v.date, text: v.terms }] : []),
        ...v.events
          .filter((ev) => ev.date)
          .map((ev, i) => ({ id: `spv:${v.id}:${ev.date}:${i}`, title: `${v.name}: event`, url: ev.source, date: ev.date!, text: ev.text })),
        ...(v.stress ? [{ id: `spv:${v.id}:price:${v.stress.asOf}`, title: `${v.name}: traded at ${v.stress.price}`, url: v.stress.source, date: v.stress.asOf, text: v.stress.note }] : []),
      ]);
    case "credit":
      return creditStress.borrowers.flatMap((b) => [
        ...b.cds.map((c) => ({
          id: `cds:${b.ticker}:${c.date}`,
          title: `${b.name} 5y CDS ${num(c.bps, 1)} bp`,
          url: c.source,
          date: c.date,
          text: `${c.note ?? ""} Implied 5-year default probability ~${num(impliedDefault5y(c.bps), 0)}% (risk-neutral, 40% recovery).`.trim(),
        })),
        ...b.bonds.map((p) => ({
          id: `bond:${b.ticker}:${p.name}:${p.date}`,
          title: `${b.name} ${p.name} at ${num(p.price, 2)}${p.yield != null ? ` (${num(p.yield, 2)}%)` : ""}`,
          url: p.source,
          date: p.date,
          text: p.note ?? "",
        })),
      ]);
    case "software":
      return softwareData.bdcs.map((b) => ({
        id: `bdc-software:${b.symbol}:${b.asOf}`,
        title: `${b.symbol}: software ${num(b.pct, 1)}% of portfolio (${b.asOf})`,
        url: b.source,
        date: b.asOf,
        text: b.note,
      }));
    case "bdcs":
      return (d.tenderOffers ?? []).map((f) => ({ id: `filing:${f.link}`, title: `${f.company}: ${f.form}`, url: f.link, date: f.filed, text: `${f.company} filed ${f.form} on ${f.filed}.` }));
    case "intel":
      return Object.entries(d.intel.priceLog).flatMap(([model, pts]) =>
        pts.slice(1).map((p, i) => ({
          id: `price:${model}:${p.date}`,
          title: `${model}: API price now $${p.inPerM}/$${p.outPerM} per M tokens (in/out)`,
          url: link,
          date: p.date,
          text: `Was $${pts[i].inPerM}/$${pts[i].outPerM} per million input/output tokens.`,
        })),
      );
    case "fed":
      return (d.rotation?.episodes ?? []).map((e) => ({
        id: `rotation:${e.kind}:${e.date}`,
        title: `Breadth rotation ${e.kind === "high" ? "out of mega-caps" : "into mega-caps"}: RSP ÷ SPY ${pct(e.change)} in 3 weeks`,
        url: link,
        date: e.date,
        text: `SPY ${pct(e.spyVsHigh)} vs its 1-year high. SPY next 1 month ${pct(e.fwd1m)}, 3 months ${pct(e.fwd3m)}, 6 months ${pct(e.fwd6m)}.`,
      }));
    case "news":
      return d.news.flatMap((n) => n.items.map((it) => ({ id: `news:${it.link}`, title: `[${n.title}] ${it.title}`, url: it.link, date: it.date, text: `${it.source}` })));
    default:
      return [];
  }
}

export function buildFeed(id: string, d: DashboardData, origin: string): Feed | null {
  const section = SECTIONS.find((s) => s.id === id);
  if (!section) return null;
  const link = `${origin}/#${id}`;
  const day = d.generatedAt.slice(0, 10);
  const lines = snapshotLines(id, d);
  const snapshot: FeedItem = {
    id: `${id}:snapshot:${day}`,
    title: `${section.label}: snapshot ${day}`,
    url: link,
    date: d.generatedAt,
    text: lines.length ? lines.join("\n") : "No current figures for this section.",
  };
  const events = eventItems(id, d, link)
    .filter((e) => e.date && !Number.isNaN(Date.parse(iso(e.date))))
    .sort((a, b) => b.date.localeCompare(a.date));
  return {
    id,
    title: `AI Bubble Monitor: ${section.label}`,
    description: `Daily snapshot and dated updates for the "${section.label}" section of the AI Bubble Monitor.`,
    url: link,
    updated: d.generatedAt,
    items: [snapshot, ...events].slice(0, MAX_ITEMS),
  };
}

/** Every section's dated items in one feed (plus the daily signals snapshot), newest first. */
export function buildAllFeed(d: DashboardData, origin: string): Feed {
  const seen = new Set<string>();
  const items: FeedItem[] = [];
  for (const s of SECTIONS) {
    const feed = buildFeed(s.id, d, origin);
    for (const it of feed?.items ?? []) {
      const isSnapshot = it.id.includes(":snapshot:");
      if ((isSnapshot && s.id !== "signals") || seen.has(it.id)) continue;
      seen.add(it.id);
      items.push(isSnapshot ? it : { ...it, title: `[${s.label}] ${it.title}` });
    }
  }
  items.sort((a, b) => iso(b.date).localeCompare(iso(a.date)));
  return {
    id: "all",
    title: "AI Bubble Monitor: all updates",
    description: "Every dated update across the AI Bubble Monitor (deals, SPV events, credit readings, filings, user figures, news) plus the daily signals snapshot.",
    url: `${origin}/`,
    updated: d.generatedAt,
    items: items.slice(0, 200),
  };
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function toRss(feed: Feed, self: string): string {
  const items = feed.items
    .map(
      (it) => `    <item>
      <title>${xml(it.title)}</title>
      <link>${xml(it.url)}</link>
      <guid isPermaLink="false">${xml(it.id)}</guid>
      <pubDate>${new Date(iso(it.date)).toUTCString()}</pubDate>
      <description>${xml(it.text)}</description>
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(feed.title)}</title>
    <link>${xml(feed.url)}</link>
    <description>${xml(feed.description)}</description>
    <lastBuildDate>${new Date(feed.updated).toUTCString()}</lastBuildDate>
    <atom:link href="${xml(self)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
}

/** JSON Feed 1.1 (jsonfeed.org): easier for bots than XML. */
export function toJsonFeed(feed: Feed, self: string) {
  return {
    version: "https://jsonfeed.org/version/1.1",
    title: feed.title,
    home_page_url: feed.url,
    feed_url: self,
    description: feed.description,
    items: feed.items.map((it) => ({ id: it.id, url: it.url, title: it.title, content_text: it.text, date_published: iso(it.date) })),
  };
}
