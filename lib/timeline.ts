import { HEALTH_LABEL, HEALTH_TONE, KIND_LABEL, KIND_TONE, STAGE_LABEL, STAGE_TONE, TASK_STATUS_LABEL, TASK_STATUS_TONE,
  clockTime, dayOf, longDate, parseDate, span, type Tone } from "./format";
import { HEALTHS, STAGES } from "./types";
import type { Activity, ClientHistory, Health, Person, Stage, Task, TaskStatus } from "./types";

export type EventGroup = "stage" | "work" | "other";

export interface TimelineEvent {
  id: string;
  at: number;
  /** Local `YYYY-MM-DD`, for the date column. */
  day: string;
  /** "15:32", or empty when only the day is known. */
  time: string;
  group: EventGroup;
  badge: string;
  tone: Tone;
  who?: string;
  title: string;
  change?: { label: string; from: string | null; to: string };
  quote?: string;
  status?: { label: string; tone: Tone };
  note?: string;
  source: string;
  taskId?: string;
}

export interface StageStop {
  stage: Stage;
  /** When the client first entered the stage. */
  entered: number | null;
  /** Total time spent in it, across every visit. */
  spent: number;
  current: boolean;
  visited: boolean;
}

type Change = { field: "stage" | "health" | "go_live" | "owner" | "csm"; old: string | null; new: string | null; added?: boolean };

// Current labels, plus the names stages had before the client tracker ("Live", "Implementation").
const STAGE_BY_LABEL = new Map<string, Stage>([
  ...STAGES.map((s) => [STAGE_LABEL[s].toLowerCase(), s] as [string, Stage]),
  ["live", "cycle_live"], ["implementation", "integration"], ["paused", "cycle_closed"], ["churned", "cycle_closed"],
]);
const isStage = (s: unknown): s is Stage => STAGES.includes(s as Stage);
const isHealth = (s: unknown): s is Health => HEALTHS.includes(s as Health);

/** What a client entry changed: from its fields, or (for entries logged before the timeline migration) from its sentence. */
function changeOf(a: Activity): Change | null {
  if (a.field) return { field: a.field, old: a.old_value ?? null, new: a.new_value ?? null, added: / added as a client/.test(a.text) };
  if (a.source !== "system" || a.feature_id) return null;
  const t = a.text;
  if (t.endsWith(" went live")) return { field: "stage", old: null, new: "cycle_live" };
  if (t.endsWith(" moved back to Clients")) return { field: "stage", old: null, new: "unsorted" };
  let m = / moved to ([A-Za-z ]+)$/.exec(t);
  if (m && STAGE_BY_LABEL.has(m[1].toLowerCase())) return { field: "stage", old: null, new: STAGE_BY_LABEL.get(m[1].toLowerCase()) ?? null };
  m = / added as a client(?: \(([A-Za-z ]+)\))?$/.exec(t);
  if (m) return { field: "stage", old: null, new: m[1] ? STAGE_BY_LABEL.get(m[1].toLowerCase()) ?? "unsorted" : "unsorted", added: true };
  if (t.endsWith(" flagged at risk")) return { field: "health", old: null, new: "risk" };
  return null;
}

const stageName = (s: string | null) => (isStage(s) ? STAGE_LABEL[s] : s);

/** Every stage move for a client, oldest first, with the stage it came from filled in. */
function stageMoves(activity: Activity[]) {
  const moves = activity
    .map((a) => ({ a, c: changeOf(a), at: parseDate(a.at) ?? 0 }))
    .filter((x): x is { a: Activity; c: Change; at: number } => x.c?.field === "stage" && isStage(x.c.new))
    .sort((x, y) => x.at - y.at);
  moves.forEach((m, i) => {
    if (!m.c.old && !m.c.added && i > 0) m.c.old = moves[i - 1].c.new;
  });
  return moves;
}

/**
 * Where a client has been: for each stage, when it first got there and how long it stayed in total.
 * Stages before the first recorded move count from when the client was added.
 */
export function stageStops(client: { stage: Stage; created_at?: string; updated_at: string }, activity: Activity[], now = Date.now()): StageStop[] {
  const moves = stageMoves(activity);
  const created = parseDate(client.created_at) ?? null;
  const spans: { stage: Stage; start: number | null; end: number }[] = [];
  if (!moves.length) {
    spans.push({ stage: client.stage, start: created, end: now });
  } else {
    const first = moves[0];
    if (!first.c.added) {
      const before = (first.c.old as Stage | null) ?? null;
      if (isStage(before)) spans.push({ stage: before, start: created != null && created < first.at ? created : null, end: first.at });
    }
    moves.forEach((m, i) => spans.push({ stage: m.c.new as Stage, start: m.at, end: i + 1 < moves.length ? moves[i + 1].at : now }));
  }
  const show = STAGES;
  return show.map((stage) => {
    const mine = spans.filter((x) => x.stage === stage);
    const starts = mine.map((x) => x.start).filter((x): x is number => x != null);
    return {
      stage,
      entered: starts.length ? Math.min(...starts) : null,
      spent: mine.reduce((sum, x) => sum + (x.start != null ? Math.max(0, x.end - x.start) : 0), 0),
      current: stage === client.stage,
      // A move's "from" stage was visited even when the move into it wasn't recorded.
      visited: mine.length > 0 || stage === client.stage || moves.some((m) => m.c.old === stage),
    };
  });
}

/** One client's history as timeline entries, newest first. */
export function timelineEvents(
  client: { name: string; created_at?: string },
  history: ClientHistory,
  people: Person[],
): TimelineEvent[] {
  const person = new Map(people.map((p) => [p.id, p]));
  const out: TimelineEvent[] = [];

  // Time spent in the previous stage, for each move.
  const moves = stageMoves(history.activity);
  const after = new Map<string, string>();
  moves.forEach((m, i) => {
    const prevAt = i > 0 ? moves[i - 1].at : parseDate(client.created_at);
    if (m.c.old && isStage(m.c.old) && prevAt != null && prevAt <= m.at) after.set(m.a.id, `After ${span(m.at - prevAt)} in ${STAGE_LABEL[m.c.old]}`);
  });
  const oldStage = new Map(moves.map((m) => [m.a.id, m.c.old]));

  // Standup posts that were copied into daily tasks show once, as the task.
  const taskKeys = new Set(history.tasks.map((t) => `${t.person_id}|${t.text}`));

  for (const a of history.activity) {
    const at = parseDate(a.at) ?? 0;
    const base = { id: a.id, at, day: dayOf(at), time: clockTime(at) };
    const c = changeOf(a);
    if (c?.field === "stage" && isStage(c.new)) {
      const from = oldStage.get(a.id) ?? c.old;
      out.push({
        ...base, group: "stage", tone: STAGE_TONE[c.new],
        badge: c.added ? "Added" : c.new === "cycle_live" ? "Cycle live" : "Stage change",
        title: c.added ? `Added as a client in ${STAGE_LABEL[c.new]}` : `Moved to ${STAGE_LABEL[c.new]}`,
        change: c.added ? undefined : { label: "Stage", from: stageName(from ?? null), to: STAGE_LABEL[c.new] },
        note: after.get(a.id), source: "Clients board",
      });
    } else if (c?.field === "health" && isHealth(c.new)) {
      out.push({
        ...base, group: "stage", tone: HEALTH_TONE[c.new] || 4, badge: c.new === "good" ? "Back on track" : HEALTH_LABEL[c.new],
        title: c.new === "risk" ? "Flagged at risk" : c.new === "watch" ? "Marked to watch" : "Back on track",
        change: { label: "Health", from: isHealth(c.old) ? HEALTH_LABEL[c.old] : null, to: HEALTH_LABEL[c.new] }, source: "Client details",
      });
    } else if (c?.field === "go_live") {
      out.push({
        ...base, group: "stage", tone: 1, badge: "Go-live date",
        title: c.new ? `Go-live date set to ${longDate(c.new)}` : "Go-live date cleared",
        change: { label: "Go-live", from: c.old ? longDate(c.old) : null, to: c.new ? longDate(c.new) : "None" }, source: "Client details",
      });
    } else if (c?.field === "csm") {
      out.push({
        ...base, group: "stage", tone: 1, badge: "CSM",
        title: c.new ? `${c.new} is now the CSM` : "No CSM now",
        change: { label: "CSM", from: c.old, to: c.new ?? "No one" }, source: "Client details",
      });
    } else if (c?.field === "owner") {
      out.push({
        ...base, group: "stage", tone: 2, badge: "Owner",
        title: c.new ? `${c.new} is now the implementation owner` : "No implementation owner now",
        change: { label: "Implementation owner", from: c.old, to: c.new ?? "No one" }, source: "Client details",
      });
    } else if (a.source !== "system") {
      const p = a.person_id ? person.get(a.person_id) : null;
      if (p && a.kind === "update" && taskKeys.has(`${p.id}|${a.text}`)) continue;
      out.push({
        ...base, group: "work", tone: KIND_TONE[a.kind] || 1, badge: KIND_LABEL[a.kind],
        who: p?.name, title: p ? "posted an update" : "Update posted", quote: a.text, source: "Update",
      });
    } else {
      out.push({ ...base, group: a.feature_id ? "work" : "other", tone: a.feature_id ? 2 : 0, badge: a.feature_id ? "Feature" : "Update", title: a.text, source: a.feature_id ? "Features board" : "System" });
    }
  }

  for (const t of history.tasks) {
    const created = parseDate(t.created_at);
    const sameDay = created != null && dayOf(created) === t.day;
    const at = sameDay ? (created as number) : (parseDate(t.day) ?? 0) + 12 * 3_600_000;
    const st = t.status as TaskStatus;
    out.push({
      id: `task-${t.id}`, taskId: t.id, at, day: t.day, time: sameDay ? clockTime(created) : "",
      group: "work", tone: 1, badge: "Daily task", who: person.get(t.person_id)?.name ?? "Someone", title: "worked on",
      quote: t.text, status: { label: TASK_STATUS_LABEL[st], tone: TASK_STATUS_TONE[st] }, source: "Daily tasks",
    });
  }

  return out.sort((x, y) => y.at - x.at);
}

/** For the People page: tasks are grouped by day, then by person. */
export function groupTasks<T extends Task & { person: Person | null }>(tasks: T[]) {
  const days = new Map<string, Map<string, T[]>>();
  for (const t of tasks) {
    const byPerson = days.get(t.day) ?? new Map<string, T[]>();
    byPerson.set(t.person_id, [...(byPerson.get(t.person_id) ?? []), t]);
    days.set(t.day, byPerson);
  }
  return [...days.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, byPerson]) => ({
      day,
      people: [...byPerson.values()].sort((a, b) => (a[0].person?.name ?? "").localeCompare(b[0].person?.name ?? "")),
    }));
}
