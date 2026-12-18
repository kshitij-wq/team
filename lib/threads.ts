import { isLiveStage, type Stage, type Thread } from "./types";

/** `YYYY-MM-DD` as a whole day number, so date sums ignore time zones and clock changes. */
export const dayNum = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86_400_000;
const dayStr = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

export const isClosed = (t: Thread) => t.stage === "cycle_closed";
/** Starts after today: shown as planned. */
export const isPlanned = (t: Thread, today: string) => t.started_on > today;

/** Days past the target date, for a thread that isn't live or closed yet (0 when not late). */
export function daysLate(t: Thread, today: string): number {
  if (!t.go_live || isLiveStage(t.stage) || isClosed(t) || t.go_live >= today) return 0;
  return dayNum(today) - dayNum(t.go_live);
}

/** Each stage the thread has been in, from the day it began to the next move (the current one runs to today). */
export function stageSpans(t: Thread, today: string): { stage: Stage; from: string; to: string; current: boolean }[] {
  const log = t.stage_log.length ? t.stage_log : [{ stage: t.stage, on: t.started_on }];
  // The first stage always starts on the start date, even when someone changes that date later.
  const marks = log.map((m, i) => ({ stage: m.stage, on: i === 0 ? t.started_on : m.on }));
  return marks.map((m, i) => {
    const last = i === marks.length - 1;
    const to = last ? (isClosed(t) || m.on > today ? m.on : today) : marks[i + 1].on;
    return { stage: m.stage, from: m.on, to, current: last };
  });
}

/** What someone opening the client wants first: what needs attention, what's next, and the latest move. */
export function rightNow(threads: Thread[], today: string) {
  const open = threads.filter((t) => !isClosed(t));
  const weight = (t: Thread) => (t.health === "risk" ? 2 : 0) + (daysLate(t, today) ? 2 : 0) + (t.health === "watch" ? 1 : 0);
  const attention = open.filter((t) => weight(t) > 0).sort((a, b) => weight(b) - weight(a) || daysLate(b, today) - daysLate(a, today));
  const next = open.filter((t) => t.go_live && t.go_live >= today && !isLiveStage(t.stage))
    .sort((a, b) => (a.go_live as string).localeCompare(b.go_live as string))[0] ?? null;
  const moves = threads.flatMap((t) => t.stage_log.slice(1).filter((m) => m.on <= today).map((m) => ({ thread: t, stage: m.stage, on: m.on })));
  const latest = moves.sort((a, b) => b.on.localeCompare(a.on))[0] ?? null;
  return { attention, next, latest };
}

/** The date range the timeline draws: whole months around every thread and today, at most a year either side of today. */
export function axisOf(threads: Thread[], today: string) {
  const t0 = dayNum(today);
  const days = threads.flatMap((t) => [dayNum(t.started_on), ...(t.go_live ? [dayNum(t.go_live)] : [])]);
  const lo = new Date(Math.max(Math.min(t0 - 30, ...days), t0 - 365) * 86_400_000);
  const hi = new Date(Math.min(Math.max(t0 + 30, ...days), t0 + 365) * 86_400_000);
  const months: { at: string; label: string }[] = [];
  // Month starts from the first month through the one after the last (that one is the right edge).
  for (let k = lo.getUTCFullYear() * 12 + lo.getUTCMonth(); k <= hi.getUTCFullYear() * 12 + hi.getUTCMonth() + 1; k++) {
    const y = Math.floor(k / 12), m = k % 12;
    const d = new Date(Date.UTC(y, m, 1));
    const name = d.toLocaleString("en", { month: "short", timeZone: "UTC" });
    months.push({ at: dayStr(Date.UTC(y, m, 1) / 86_400_000), label: m === 0 ? `${name} ’${String(y).slice(2)}` : name });
  }
  const start = dayNum(months[0].at);
  const end = dayNum(months[months.length - 1].at);
  /** Where a date sits across the timeline, in percent (clamped to the ends). */
  const x = (s: string) => Math.min(100, Math.max(0, ((dayNum(s) - start) / (end - start)) * 100));
  return { months: months.slice(0, -1), x };
}
