import { bundledLogo } from "./logos";
import type { Priority, FeatureStatus, Health, Kind, Product, Role, Stage, TaskStatus } from "./types";

export const STAGE_LABEL: Record<Stage, string> = {
  unsorted: "Clients",
  onboarding: "Onboarding",
  integration: "Integration",
  uat: "UAT",
  prod_refresh: "Prod refresh",
  cycle_live: "Cycle live",
  mid_year_cycle: "Mid-year cycle",
  bonus_cycle: "Bonus cycle",
  cycle_closed: "Cycle closed",
};

export const STATUS_LABEL: Record<FeatureStatus, string> = {
  not_picked: "Not picked",
  discussion: "Needs discussion",
  discussion_done: "Discussion done",
  ready_dev: "Ready for dev",
  in_progress: "In progress",
  dev_review: "Dev review pending",
  merged_dev: "Merged to dev",
  ready_demo: "Ready for demo",
  merged_demo: "Merged to demo",
  ready_prod: "Ready for prod",
  merged_prod: "Merged to prod",
  on_hold: "On hold",
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
  blocked: "Blocked",
};

export const PRODUCT_LABEL: Record<Product, string> = {
  workforce_planning: "Workforce planning",
  performance_moderation: "Performance moderation",
  compensation: "Appraisal",
  sales_incentive: "Sales incentive",
  offer_proposal: "Offer proposal",
};
/** For tight places like the client list column; the full name shows on hover. */
export const PRODUCT_SHORT: Record<Product, string> = {
  workforce_planning: "Workforce", performance_moderation: "Moderation", compensation: "Appraisal",
  sales_incentive: "Incentive", offer_proposal: "Offer",
};

/** Text colours for values in the client table (all readable on white; dark mode lightens them). */
export const STAGE_COLOR: Record<Stage, string> = {
  unsorted: "#637381", onboarding: "#1D4ED8", integration: "#7E22CE", uat: "#0E7490",
  prod_refresh: "#B45309", cycle_live: "#15803D", mid_year_cycle: "#4D7C0F", bonus_cycle: "#0F766E", cycle_closed: "#637381",
};
export const HEALTH_COLOR: Record<Health, string> = { good: "#15803D", watch: "#B45309", risk: "#BE123C" };
export const PRIORITY_LABEL: Record<Priority, string> = { p0: "P0", p1: "P1", p2: "P2", p3: "P3", p4: "P4" };
/** P0 red, P1 orange, P2 ochre, P3 teal, P4 blue: hot to cool as urgency drops, and the label always says it too. */
export const PRIORITY_COLOR: Record<Priority, string> = { p0: "#BE123C", p1: "#C2410C", p2: "#A16207", p3: "#0F766E", p4: "#1D4ED8" };
export const PRODUCT_COLOR: Record<Product, string> = {
  workforce_planning: "#1D4ED8", performance_moderation: "#7E22CE", compensation: "#15803D",
  sales_incentive: "#C2410C", offer_proposal: "#BE185D",
};
export const MONTH_COLORS = ["#1D4ED8", "#BE185D", "#15803D", "#7E22CE", "#C2410C", "#0E7490", "#B45309", "#4D7C0F", "#A21CAF", "#BE123C", "#0369A1", "#6D28D9"];
const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** The months (0 = January) a cycle month names, in order, once each: "May & October" → [4, 9]. */
export function cycleMonths(text: string | null | undefined): number[] {
  const found = (text ?? "").toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/g) ?? [];
  return [...new Set(found.map((m) => MONTH_NAMES.indexOf(m)))];
}
/** A colour for a cycle month, taken from the first month named ("May & October" → May's); none if no month is named. */
export function monthColor(text: string): string | undefined {
  const [m] = cycleMonths(text);
  return m == null ? undefined : MONTH_COLORS[m];
}

/** A colour for a person's title on the People page: by designation first, then by team for Sales & marketing,
 * Operations and Leadership. Product and customer success titles stay plain. */
const DESIGNATION_COLORS: [RegExp, string][] = [
  [/front ?end/i, "#1D4ED8"], [/back ?end/i, "#7E22CE"], [/\bqa\b|quality|test/i, "#C2410C"], [/integration/i, "#0F766E"],
  [/market/i, "#A21CAF"], [/sales|\bsdr\b|\bbdr\b|business development/i, "#BE185D"],
];
const ROLE_COLORS: Partial<Record<Role, string>> = { sales: "#BE185D", operations: "#0369A1", leadership: "#B45309" };
export const designationColor = (title: string, role?: Role) =>
  DESIGNATION_COLORS.find(([rx]) => rx.test(title))?.[1] ?? (role ? ROLE_COLORS[role] : undefined);

/** A colour for each Features board column, for feature tags outside the board. */
export const FEATURE_GROUP_COLOR: Record<string, string> = {
  pick: "#637381", build: "#1D4ED8", demo: "#7E22CE", ready: "#0E7490", prod: "#15803D", hold: "#B45309",
};

export const HEALTH_LABEL: Record<Health, string> = { good: "On track", watch: "Watch", risk: "At risk" };

export const ROLE_LABEL: Record<Role, string> = {
  product: "Product",
  tech: "Engineering",
  cs: "Customer success",
  sales: "Sales & marketing",
  operations: "Operations",
  leadership: "Leadership",
  other: "Other",
};

export const KIND_LABEL: Record<Kind, string> = {
  golive: "Go-live",
  ship: "Shipped",
  blocker: "Blocker",
  milestone: "Milestone",
  update: "Update",
};

/**
 * Tag tones, from quiet to loud:
 * 0 grey · 1 blue · 2 purple · 3 solid navy · 4 green (live, shipped) · 5 red (risk, blocked) · 6 amber (watch)
 */
export type Tone = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const STAGE_TONE: Record<Stage, Tone> = {
  unsorted: 0,
  onboarding: 1,
  integration: 2,
  uat: 3,
  prod_refresh: 6,
  cycle_live: 4,
  mid_year_cycle: 4,
  bonus_cycle: 4,
  cycle_closed: 0,
};

export const STATUS_TONE: Record<FeatureStatus, Tone> = {
  not_picked: 0, discussion: 0, discussion_done: 0,
  ready_dev: 1, in_progress: 1, dev_review: 1, merged_dev: 1,
  ready_demo: 2, merged_demo: 2,
  ready_prod: 3,
  merged_prod: 4,
  on_hold: 6,
};

/** Board column colours, by group key. */
export const GROUP_TONE: Record<string, Tone> = { pick: 0, build: 1, demo: 2, ready: 3, prod: 4, hold: 6 };

export const HEALTH_TONE: Record<Health, Tone> = { good: 4, watch: 6, risk: 5 };

export const TASK_STATUS_TONE: Record<TaskStatus, Tone> = { todo: 0, doing: 1, done: 4, blocked: 5 };

export const KIND_TONE: Record<Kind, Tone> = { golive: 4, ship: 1, blocker: 5, milestone: 3, update: 0 };

/** Mark colours for dots, bars and markers, by tone. */
export const TONE_COLOR: Record<Tone, string> = {
  0: "var(--line2)",
  1: "var(--t1c)",
  2: "var(--t2c)",
  3: "var(--char)",
  4: "var(--limeink)",
  5: "var(--coral)",
  6: "var(--warn)",
};

const DAY = 86_400_000;

/** Parse a `YYYY-MM-DD` date as local midnight (not UTC), anything else with Date. */
export function parseDate(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

/** Days from today to a date: negative is in the past. */
export function daysFromToday(s: string | null | undefined): number | null {
  const t = parseDate(s);
  if (t == null) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((t - today.getTime()) / DAY);
}

export function shortDate(s: string | null | undefined): string {
  const t = parseDate(s);
  if (t == null) return "—";
  const d = new Date(t);
  // Day first, as in India; the year only when it isn't this year: "16 Dec", "12 Jan 2027" (and "Sep", never "Sept").
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
  return `${d.getDate()} ${M}${d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`}`;
}

export function relativeTime(s: string | null | undefined, now = Date.now()): string {
  const t = parseDate(s);
  if (t == null) return "";
  const sec = (now - t) / 1000;
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.round(sec / 60)}m ago`;
  if (sec < 86_400) return `${Math.round(sec / 3600)}h ago`;
  const d = Math.round(sec / 86_400);
  return d < 30 ? `${d}d ago` : shortDate(new Date(t).toISOString());
}

/** Local `YYYY-MM-DD` for today plus an offset. */
export function localDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * DAY);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function initials(name: string | null | undefined): string {
  return (
    String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] || "")
      .join("")
      .toUpperCase() || "?"
  );
}

/** How many clients a list holds, a group (e.g. CRED with its sub-clients) counting once. */
export const clientCount = (list: { id: string; parent_id?: string | null }[]) => new Set(list.map((c) => c.parent_id || c.id)).size;

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Bare domain from whatever was typed: "https://www.cred.club/about" → "cred.club". */
function domainOf(website: string | null | undefined): string {
  const s = String(website || "").trim().toLowerCase();
  if (!s) return "";
  return s.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
}

/**
 * The image to show for a client, in order: its own logo URL, the bundled logo for its name,
 * then the icon from its website.
 */
export function logoSrc(c: { name?: string; website?: string | null; logo_url?: string | null } | null | undefined): string | null {
  if (!c) return null;
  const own = String(c.logo_url || "").trim();
  if (/^https:\/\//i.test(own) || /^\/[\w./-]+$/.test(own)) return own;
  const bundled = bundledLogo(c.name);
  if (bundled) return bundled;
  const domain = domainOf(c.website);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}

/** "16 Dec 2026" for a `YYYY-MM-DD` date or a timestamp. */
export function longDate(s: string | number | null | undefined): string {
  const t = typeof s === "number" ? s : parseDate(s);
  return t == null ? "—" : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "Wednesday" */
export function weekday(s: string | number | null | undefined): string {
  const t = typeof s === "number" ? s : parseDate(s);
  return t == null ? "" : new Date(t).toLocaleDateString("en-GB", { weekday: "long" });
}

/** "15:32" in the viewer's time zone. */
export function clockTime(s: string | number | null | undefined): string {
  const t = typeof s === "number" ? s : parseDate(s);
  return t == null ? "" : new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** The viewer's local `YYYY-MM-DD` for a timestamp. */
export function dayOf(s: string | number): string {
  const d = new Date(typeof s === "number" ? s : Date.parse(s));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "3 days", "5 hours", "under an hour" */
export function span(ms: number): string {
  if (ms < 3_600_000) return "under an hour";
  if (ms < DAY) return plural(Math.round(ms / 3_600_000), "hour");
  return plural(Math.round(ms / DAY), "day");
}
