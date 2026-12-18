import { STAGE_COLOR, STAGE_LABEL, STAGE_TONE, type Tone } from "./format";
import { isLiveStage, type Activity, type Health, type Thread, type ThreadStage } from "./types";

/** `YYYY-MM-DD` as a whole day number, so date sums ignore time zones and clock changes. */
export const dayNum = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86_400_000;
const dayStr = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => dayNum(b) - dayNum(a);

/** Labels, colours and tones for thread stages, "other" (something else) included. */
export const T_LABEL: Record<ThreadStage, string> = { ...STAGE_LABEL, other: "Something else" };
export const T_COLOR: Record<ThreadStage, string> = { ...STAGE_COLOR, other: "#475569" };
export const T_TONE: Record<ThreadStage, Tone> = { ...STAGE_TONE, other: 0 };
export const liveT = (s: ThreadStage) => s !== "other" && isLiveStage(s);
/** "Integration · HRMS", "UAT", or the name of something else ("Bonus letters"). */
export const threadLabel = (t: Pick<Thread, "stage" | "name">) =>
  t.stage === "other" ? t.name || "Something else" : t.name ? `${STAGE_LABEL[t.stage]} · ${t.name}` : STAGE_LABEL[t.stage];

export const isDone = (t: Thread) => !!t.done_on || t.stage === "cycle_closed";
/** Starts after today: shown as planned. */
export const isPlanned = (t: Thread, today: string) => t.started_on > today;
export const isRunning = (t: Thread, today: string) => !isDone(t) && !isPlanned(t, today);

/** Days past the end date for a stage that is being set up and isn't done (a live cycle running past its end isn't late). */
export function daysLate(t: Thread, today: string): number {
  if (!t.go_live || isDone(t) || liveT(t.stage) || t.go_live >= today) return 0;
  return daysBetween(t.go_live, today);
}
/** Days the end date moved out from the first one given. */
export const slipDays = (t: Thread) => (t.planned_end && t.go_live && t.go_live > t.planned_end ? daysBetween(t.planned_end, t.go_live) : 0);
/** Days it has been waiting on the client or on us. */
export const waitingDays = (t: Thread, today: string) => (t.waiting_on && t.waiting_since ? Math.max(0, daysBetween(t.waiting_since, today)) : 0);
/** Days since the latest weekly note (or since it was added, with none yet). */
export const noteAge = (t: Thread, today: string) => {
  const at = (t.noted_at ?? t.created_at ?? "").slice(0, 10);
  return at ? Math.max(0, daysBetween(at, today)) : 0;
};
/** A running stage without a note in the last 7 days. */
export const isStale = (t: Thread, today: string) => !isDone(t) && !isPlanned(t, today) && noteAge(t, today) > 7;

/** The thread this one has to wait for, while that one isn't done, and whether it ends after this one is due. */
export function waitsFor(t: Thread, all: Thread[]) {
  const dep = t.after_id ? all.find((x) => x.id === t.after_id) : undefined;
  if (!dep || isDone(dep) || isDone(t)) return null;
  return { dep, tooLate: !!(dep.go_live && t.go_live && dep.go_live > t.go_live) };
}

/** Each stage the thread has been in, from the day it began to the next move (the current one runs to today). */
export function stageSpans(t: Thread, today: string): { stage: ThreadStage; from: string; to: string; current: boolean }[] {
  const log = t.stage_log.length ? t.stage_log : [{ stage: t.stage, on: t.started_on }];
  // The first stage always starts on the start date, even when someone changes that date later.
  const marks = log.map((m, i) => ({ stage: m.stage, on: i === 0 ? t.started_on : m.on }));
  return marks.map((m, i) => {
    const last = i === marks.length - 1;
    const to = last ? (isDone(t) ? (t.done_on ?? m.on) : m.on > today ? m.on : today) : marks[i + 1].on;
    return { stage: m.stage, from: m.on, to: to < m.on ? m.on : to, current: last };
  });
}

/** How bad a thread is right now, for sorting worst first: 3 late or at risk or can't finish in time, 2 watch, 1 stale note. */
export function weight(t: Thread, all: Thread[], today: string) {
  if (isDone(t)) return -1;
  if (daysLate(t, today) || t.health === "risk" || waitsFor(t, all)?.tooLate) return 3;
  if (t.health === "watch" || waitingDays(t, today) >= 5) return 2;
  return isStale(t, today) ? 1 : 0;
}

/** A client's health from its running stages: at risk if one is late, marked at risk or can't finish before what it
 * waits for; watch if one is marked watch or has waited on the client 5+ days; else on track. Null with none running. */
export function stagesHealth(threads: Thread[], today: string): Health | null {
  const run = threads.filter((t) => isRunning(t, today));
  if (!run.length) return null;
  const w = Math.max(...run.map((t) => weight(t, threads, today)));
  return w >= 3 ? "risk" : w === 2 ? "watch" : "good";
}

/** How health is worked out, for tooltips wherever it shows. */
export const HEALTH_RULE = "At risk: a stage is late, marked at risk, or can't finish before what it waits for. Watch: a stage is marked watch or has waited on the client 5+ days. Otherwise on track. Set by hand overrides this.";

/** The top of a client page: overall health, a short headline and a few facts, in plain words.
 * `text` is the same as one sentence, for places with room for a line only. */
export function verdict(threads: Thread[], today: string): { level: "risk" | "watch" | "good"; title: string; facts: string[]; text: string } {
  const open = threads.filter((t) => !isDone(t));
  const worst = [...open].sort((a, b) => weight(b, threads, today) - weight(a, threads, today) || daysLate(b, today) - daysLate(a, today))[0];
  const done = (level: "risk" | "watch" | "good", title: string, facts: string[]) => ({ level, title, facts, text: [title, ...facts].join(" · ") });
  if (!worst || weight(worst, threads, today) < 2) {
    const next = open.filter((t) => t.go_live && t.go_live >= today && !liveT(t.stage)).sort((a, b) => (a.go_live ?? "").localeCompare(b.go_live ?? ""))[0];
    return done("good", open.length ? "Everything running is on track" : "Nothing is running right now", next ? [`next: ${threadLabel(next)} ends ${fmt(next.go_live)}`] : []);
  }
  const label = threadLabel(worst);
  const late = daysLate(worst, today), waited = waitingDays(worst, today), dep = waitsFor(worst, threads);
  const who = worst.waiting_on === "client" ? "client" : "us";
  const title = late ? `${label} is ${plural(late, "day")} late`
    : dep?.tooLate ? `${label} can't end by ${fmt(worst.go_live)}`
      : worst.health === "risk" ? `${label} is at risk`
        : waited >= 5 ? `${label} has waited ${plural(waited, "day")} on the ${who}` : `${label} is one to watch`;
  const facts: string[] = [];
  if (dep?.tooLate) facts.push(`waits for ${threadLabel(dep.dep)}, which ends ${fmt(dep.dep.go_live)}`);
  if (worst.waiting_on && waited && (late || dep?.tooLate || worst.health === "risk")) facts.push(`waiting on ${who === "client" ? "the client" : "us"} ${plural(waited, "day")}`);
  const blocked = open.filter((t) => t.after_id === worst.id).map(threadLabel);
  if (blocked.length) facts.push(`holds up ${blocked.join(" and ")}`);
  return done(weight(worst, threads, today) >= 3 ? "risk" : "watch", title, facts);
}

/** Days each side held things up over the last `span` days, from the waiting changes in a client's history. */
export function heldUp(activity: Activity[], threads: Thread[], today: string, span = 30) {
  const out = { client: 0, us: 0 };
  for (const t of threads) {
    const moves = activity.filter((a) => a.thread_id === t.id && a.field === "waiting")
      .map((a) => ({ on: a.at.slice(0, 10), to: a.new_value ?? "" })).sort((a, b) => a.on.localeCompare(b.on));
    // With no recorded change, today's state counts from the day it started waiting.
    if (!moves.length && t.waiting_on && t.waiting_since) moves.push({ on: t.waiting_since, to: t.waiting_on });
    for (let d = dayNum(today) - span + 1; d <= dayNum(today); d++) {
      const day = dayStr(d);
      const state = moves.filter((m) => m.on <= day).pop()?.to;
      if (state === "client") out.client++;
      if (state === "us") out.us++;
    }
  }
  return out;
}

/** Starts and ends in the next `span` days, soonest first. */
export function nextDates(threads: Thread[], today: string, span = 14) {
  const last = dayStr(dayNum(today) + span);
  const out: { on: string; text: string; thread: Thread }[] = [];
  for (const t of threads) {
    if (isDone(t)) continue;
    if (t.started_on > today && t.started_on <= last) out.push({ on: t.started_on, text: `${threadLabel(t)} starts`, thread: t });
    if (t.go_live && t.go_live >= today && t.go_live <= last) out.push({ on: t.go_live, text: `${threadLabel(t)} ends`, thread: t });
  }
  return out.sort((a, b) => a.on.localeCompare(b.on));
}

/** The date range the timeline draws: the stages and today (two weeks back, four ahead at least, a year either side at most),
 * with a little room at both ends for the date labels. Month starts for labels and lines, Mondays for week ticks. */
export function axisOf(threads: Thread[], today: string) {
  const t0 = dayNum(today);
  const days = threads.flatMap((t) => [t.started_on, t.go_live, t.planned_end, t.done_on].filter((d): d is string => !!d).map(dayNum));
  const lo = Math.max(Math.min(t0 - 14, ...days), t0 - 365);
  const hi = Math.min(Math.max(t0 + 28, ...days), t0 + 365);
  const pad = Math.max(5, Math.ceil((hi - lo) * 0.1)); // about 60px each side at the usual width: room for "16 Nov"
  const start = lo - pad, end = hi + pad;
  const label = (d: number) => {
    const dt = new Date(d * 86_400_000), m = dt.getUTCMonth();
    const name = dt.toLocaleString("en", { month: "short", timeZone: "UTC" });
    return m === 0 ? `${name} ’${String(dt.getUTCFullYear()).slice(2)}` : name;
  };
  // The first label sits at the left edge (the month already under way), then one at each month start.
  const months: { at: string; label: string }[] = [{ at: dayStr(start), label: label(start) }];
  for (let d = start + 1; d < end; d++) if (dayStr(d).endsWith("-01")) months.push({ at: dayStr(d), label: label(d) });
  const weeks: string[] = [];
  for (let d = start + 1; d < end; d++) if ((d + 3) % 7 === 0) weeks.push(dayStr(d)); // day 4 (5 Jan 1970) was a Monday
  /** Where a date sits across the timeline, in percent (clamped to the ends). */
  const x = (s: string) => Math.min(100, Math.max(0, ((dayNum(s) - start) / (end - start)) * 100));
  return { months, weeks, x, start, days: end - start };
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "15 Dec" (no year: the timeline shows it). */
export const fmt = (s: string | null | undefined) => (s ? `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]}` : "—");
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
