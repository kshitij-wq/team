import { clientMatcher, personMatcher } from "./match";
import type { Client, Feature, FeatureStatus, Person } from "./types";

/** Rows of a CSV file, or of cells copied from Google Sheets (tab-separated). Handles quoted cells with commas and line breaks. */
export function parseTable(text: string): string[][] {
  const firstLine = text.slice(0, text.indexOf("\n") === -1 ? undefined : text.indexOf("\n"));
  const sep = firstLine.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const STATUS_BY_TEXT: Record<string, FeatureStatus> = {
  notpicked: "not_picked", needsdiscussion: "discussion", discussion: "discussion", discussiondone: "discussion_done",
  readyfordev: "ready_dev", inprogress: "in_progress", devreviewpending: "dev_review", devreview: "dev_review",
  mergedtodev: "merged_dev", readyfordemo: "ready_demo", mergedtodemo: "merged_demo", readyforprod: "ready_prod",
  mergedtoprod: "merged_prod", onhold: "on_hold",
};
const statusOf = (s: string): FeatureStatus | null => STATUS_BY_TEXT[s.toLowerCase().replace(/[^a-z]/g, "")] ?? null;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Status - 10th Dec" → the date, in the year that keeps it from being in the future. */
function dateFromHeader(h: string, today = new Date()): string | null {
  const m = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})/i.exec(h);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].toLowerCase());
  if (month < 0) return null;
  let d = new Date(today.getFullYear(), month, +m[1]);
  if (d.getTime() - today.getTime() > 7 * 86_400_000) d = new Date(today.getFullYear() - 1, month, +m[1]);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface TrackerRow {
  key: string;
  name: string;
  status: FeatureStatus | null;
  statusText: string;
  prev_status: FeatureStatus | null;
  prevText: string;
  client_id: string | null;
  clientText: string;
  notes: string;
  devIds: string[];
  /** Owner names that aren't on the team. */
  unknownDevs: string[];
  existingId: string | null;
  /** Already imported: the feature is at this status from this same week. */
  done: boolean;
}

export interface TrackerRead {
  week: string;
  prevWeek: string;
  movedOn: string;
  rows: TrackerRow[];
  unchanged: number;
}

/**
 * Reads the weekly Product & Engineering tracker and keeps the items whose status changed between
 * the two latest status columns, plus the ones that are new this week.
 */
export function readTracker(text: string, ctx: { clients: Client[]; people: Person[]; features: Feature[] }, today = new Date()): TrackerRead {
  const table = parseTable(text);
  if (table.length < 2) throw new Error("The sheet looks empty. Upload the CSV, or copy the whole sheet including the header row.");
  const header = table[0].map((h) => h.trim());
  const find = (re: RegExp) => header.findIndex((h) => re.test(h));
  const statusCols = header.map((h, i) => (/^status\b/i.test(h) ? i : -1)).filter((i) => i >= 0);
  if (statusCols.length < 2) throw new Error("Couldn't find two \"Status - …\" columns. The first row should be the sheet's header row.");
  const body = table.slice(1);
  const filled = statusCols.filter((c) => body.some((r) => (r[c] ?? "").trim()));
  if (filled.length < 2) throw new Error("Only one status column has values, so there's nothing to compare yet.");
  const cur = filled[filled.length - 1], prev = filled[filled.length - 2];
  const itemCol = Math.max(0, find(/^(item|feature|name)/i));
  const clientCol = find(/client/i), ownerCol = find(/owner/i), notesCol = find(/note/i);

  const findClient = clientMatcher(ctx.clients);
  const who = personMatcher(ctx.people);
  const movedOn = dateFromHeader(header[cur], today) ?? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const byName = new Map(ctx.features.map((f) => [f.name.trim().toLowerCase(), f]));

  const rows: TrackerRow[] = [];
  let unchanged = 0;
  body.forEach((r, i) => {
    const name = (r[itemCol] ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
    const now = (r[cur] ?? "").trim(), before = (r[prev] ?? "").trim();
    if (!name || !now) return;
    if (now.toLowerCase().replace(/\s+/g, "") === before.toLowerCase().replace(/\s+/g, "")) { unchanged++; return; }
    const clientText = clientCol >= 0 ? (r[clientCol] ?? "").trim() : "";
    const general = /^(general|all|-|na|n\/a)?$/i.test(clientText);
    const owners = ownerCol >= 0 ? (r[ownerCol] ?? "").split(/\s*(?:,|&|\/|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean) : [];
    const existing = byName.get(name.toLowerCase());
    const status = statusOf(now);
    rows.push({
      key: `t${i}`,
      name,
      status,
      statusText: now,
      prev_status: before ? statusOf(before) : null,
      prevText: before,
      client_id: general ? (clientText ? null : findClient(name)) : findClient(clientText) ?? findClient(name),
      clientText,
      notes: notesCol >= 0 ? (r[notesCol] ?? "").replace(/\s+/g, " ").trim().slice(0, 500) : "",
      devIds: owners.map((o) => who.get(o)).filter((x): x is string => !!x),
      unknownDevs: owners.filter((o) => !who.get(o)),
      existingId: existing?.id ?? null,
      done: !!existing && existing.status === status && existing.moved_on === movedOn,
    });
  });
  return { week: header[cur].replace(/^status\s*[-–:]\s*/i, ""), prevWeek: header[prev].replace(/^status\s*[-–:]\s*/i, ""), movedOn, rows, unchanged };
}
