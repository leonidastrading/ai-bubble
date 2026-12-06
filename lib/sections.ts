import { TICKER_GROUPS } from "./config";

/** Page sections, in page order. Each one has an anchor on the page and its own feed at /feed/<id>. */
export const SECTIONS = [
  { id: "signals", label: "Signals" },
  ...TICKER_GROUPS.map((g) => ({ id: g.id, label: g.title.split(" (")[0] })),
  { id: "capex", label: "Capex vs revenue" },
  { id: "users", label: "AI users" },
  { id: "anthropic", label: "Anthropic" },
  { id: "circular", label: "Circular financing" },
  { id: "web", label: "AI money web" },
  { id: "spv", label: "SPV tracker" },
  { id: "software", label: "Software & credit" },
  { id: "bdcs", label: "BDCs & redemptions" },
  { id: "gpu", label: "GPU rental" },
  { id: "intel", label: "Cost of intelligence" },
  { id: "valuation", label: "Bubble gauges" },
  { id: "odds", label: "Prediction markets" },
  { id: "credit", label: "Credit spreads" },
  { id: "fed", label: "Concentration & Fed" },
  { id: "gdp", label: "AI in GDP" },
  { id: "labor", label: "Labor" },
  { id: "consumer", label: "Consumers" },
  { id: "economy", label: "Adoption & compute" },
  { id: "trends", label: "Google Trends" },
  { id: "news", label: "News" },
  { id: "playbook", label: "Playbook" },
];
