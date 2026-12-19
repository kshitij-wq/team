import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import type { Activity, Board, ClientItem, ClientView, Health, ItemKind, Product, Thread, ThreadStage, Waiting } from "@/lib/types";
import { HEALTHS, PRODUCTS, RUNNING_STAGES } from "@/lib/types";
import { HEALTH_LABEL, HEALTH_TONE, PRIORITY_COLOR, PRIORITY_LABEL, PRODUCT_LABEL, STAGE_LABEL, localDate, logoSrc, relativeTime } from "@/lib/format";
import {
  HEALTH_RULE, T_COLOR, T_LABEL, T_TONE, axisOf, dayNum, daysLate, fmt, heldUp, isDone, isPlanned, isRunning, isStale, liveT, nextDates, noteAge, plural,
  slipDays, stageSpans, threadLabel, verdict, waitingDays, waitsFor, weight,
} from "@/lib/threads";
import type { RadarActions } from "@/lib/store";
import type { Panel } from "./Drawer";
import { StageCell, type SaveStages } from "./StagePicker";
import { Avatar, Logo, PersonName, Tag, useCanEdit } from "./ui";

const tint = (c?: string) => (c ? ({ ["--c" as string]: c } as CSSProperties) : undefined);
const WAITING_LABEL: Record<Exclude<Waiting, "">, string> = { client: "Waiting on client", us: "On us" };
const ITEM_LABEL: Record<ItemKind, string> = { ask: "Ask", risk: "Risk", issue: "Issue", decision: "Decision", action: "Action" };
const days = (n: number) => plural(n, "day");
const noteText = (t: Thread, today: string) => (t.noted_at ? (noteAge(t, today) ? `Note ${days(noteAge(t, today))} old` : "Note today") : "No note yet");

/** Undo a change for a few seconds after it is made: answers, done marks and deletes save for everyone at once. */
export type Toaster = (msg: string, opts?: { err?: boolean; undo?: () => void }) => void;

/** One client: how it's going, five numbers, every stage running on the cutting mat, and what needs a call. */
export function ClientPage({ board, id, onPanel, actions, saveStages, onToast }: {
  board: Board; id: string; onPanel: (p: Panel) => void; actions: RadarActions; saveStages: SaveStages; onToast: Toaster;
}) {
  const canEdit = useCanEdit();
  const c = board.clients.find((x) => x.id === id);
  const [history, setHistory] = useState<Activity[] | null>(null);
  useEffect(() => {
    let live = true;
    actions.loadHistory(id).then((h) => live && setHistory(h.activity), () => live && setHistory([]));
    return () => { live = false; };
  }, [id, board, actions]);
  if (!c) {
    return (
      <div className="cp">
        <a className="back" href="#list">← Client list</a>
        <div className="empty">This client isn&apos;t on Lineup any more.</div>
      </div>
    );
  }
  const today = localDate(0);
  const threads = c.threads;
  const open = threads.filter((t) => !isDone(t)).sort((a, b) => weight(b, threads, today) - weight(a, threads, today) || a.started_on.localeCompare(b.started_on));
  const done = threads.filter(isDone).sort((a, b) => (b.done_on ?? "").localeCompare(a.done_on ?? ""));
  const openThread = (t: Thread) => onPanel({ kind: "thread", id: t.id });

  return (
    <div className="cp">
      <a className="back" href="#list">← Client list</a>
      <div className="cp-head">
        <Logo name={c.name} size="lg" src={logoSrc(c)} />
        <div className="cp-title">
          <h2 role="heading" aria-level={1}>{c.name}</h2>
          <div className="cp-chips">
            {c.priority && <span className="chip" style={tint(PRIORITY_COLOR[c.priority])}>{PRIORITY_LABEL[c.priority]}</span>}
            {c.productOwner && <span className="who-line"><Avatar name={c.productOwner.name} bare /><PersonName name={c.productOwner.name} as="span" /><span className="muted">· Implementation</span></span>}
            {c.csm && <span className="who-line"><Avatar name={c.csm.name} bare /><PersonName name={c.csm.name} as="span" /><span className="muted">· CSM</span></span>}
          </div>
        </div>
        <div className="cp-acts">
          {canEdit && board.threads != null
            ? <StageCell c={c} onSave={saveStages} button />
            : <span className="muted cp-hint">Editors set stages in the <a href="#list">Client list</a></span>}
          <button type="button" className="btn" onClick={() => onPanel({ kind: "client", id: c.id })}>Details</button>
        </div>
      </div>

      {board.threads == null ? (
        <div className="empty">Stages with dates need one database step: run the threads SQL in Supabase.</div>
      ) : (
        <>
          <Verdict c={c} today={today} />
          {threads.length === 0 ? (
            <div className="empty">No stages with dates yet. Pick them in the Client list: click this client&apos;s Stages cell and tick everything that is running.</div>
          ) : (
            <>
              <Numbers threads={threads} today={today} />
              <div className="cp-main">
                <Lanes open={open} done={done} all={threads} today={today} board={board} onOpen={openThread} />
                <div className="cp-rail">
                  <Asks c={c} board={board} actions={actions} canEdit={canEdit} onToast={onToast} />
                  <NextDays threads={threads} today={today} onOpen={openThread} />
                  <Raid c={c} board={board} actions={actions} canEdit={canEdit} onToast={onToast} />
                  <HeldUp history={history} threads={threads} today={today} />
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Health as one pill (the same one the Client list and Overview show), a headline, the facts, and the latest note. */
function Verdict({ c, today }: { c: ClientView; today: string }) {
  const v = verdict(c.threads, today);
  const level = c.healthNow;
  const noted = c.threads.filter((t) => t.noted_at).sort((a, b) => (b.noted_at ?? "").localeCompare(a.noted_at ?? ""))[0];
  return (
    <div className={`verdict ${level}`} role="status">
      <span className="vd-pill" title={HEALTH_RULE}>{HEALTH_LABEL[level]}</span>
      <div className="vd-main">
        {c.healthAuto || !c.healthFromStages
          ? <p><b>{v.title}</b>{v.facts.map((f) => <span key={f}> · {f}</span>)}</p>
          : <p><b>Set by hand{c.health_reason ? `: ${c.health_reason}` : ""}</b><span> · the stages say {HEALTH_LABEL[c.healthFromStages].toLowerCase()}: {v.title.toLowerCase()}</span></p>}
        {noted && <span className="vd-note">Latest note · {threadLabel(noted)}: “{noted.last_note}” · {relativeTime(noted.noted_at)}</span>}
      </div>
    </div>
  );
}

function Numbers({ threads, today }: { threads: Thread[]; today: string }) {
  const running = threads.filter((t) => isRunning(t, today));
  const planned = threads.filter((t) => !isDone(t) && isPlanned(t, today));
  const late = running.filter((t) => daysLate(t, today)).sort((a, b) => daysLate(b, today) - daysLate(a, today));
  const waiting = running.filter((t) => t.waiting_on === "client");
  const next = running.filter((t) => t.go_live && t.go_live >= today && !liveT(t.stage)).sort((a, b) => (a.go_live ?? "").localeCompare(b.go_live ?? ""))[0];
  const stale = running.filter((t) => isStale(t, today)).sort((a, b) => noteAge(b, today) - noteAge(a, today));
  const tile = (k: string, v: string | number, sub: string, cls = "") => (
    <div className="num"><span>{k}</span><b className={cls}>{v}</b><small>{sub}</small></div>
  );
  return (
    <div className="nums">
      {tile("Running now", running.length, planned.length ? `+${planned.length} planned` : "nothing planned")}
      {tile("Late", late.length, late[0] ? `${threadLabel(late[0])}, ${days(daysLate(late[0], today))}` : "nothing late", late.length ? "bad" : "")}
      {tile("Waiting on client", waiting.length, waiting.length ? `${days(waiting.reduce((n, t) => n + waitingDays(t, today), 0))} in total` : "nobody waiting", waiting.length ? "warn" : "")}
      {tile("Next end date", next ? fmt(next.go_live) : "—", next ? `${threadLabel(next)} · in ${days(dayNum(next.go_live as string) - dayNum(today))}` : "none set")}
      {tile("Notes up to date", `${running.length - stale.length} of ${running.length}`, stale[0] ? `${threadLabel(stale[0])}: ${days(noteAge(stale[0], today))} old` : "all from this week")}
    </div>
  );
}

/** Every stage on the cutting mat: a ruler of days and weeks along the top, the orange line is today. */
function Lanes({ open, done, all, today, board, onOpen }: {
  open: Thread[]; done: Thread[]; all: Thread[]; today: string; board: Board; onOpen: (t: Thread) => void;
}) {
  const shownDone = done.slice(0, 6);
  // The range follows what's running; finished stages from long ago start at the left edge instead of stretching it.
  const { months, weeks, x } = axisOf(open.length ? open : shownDone, today);
  const plus = (d: string, n: number) => new Date((dayNum(d) + n) * 86_400_000).toISOString().slice(0, 10);
  const width = (a: string, b: string) => `${Math.max(x(b) - x(a), 0.6)}%`;
  // A bar carries its name only when there's room for it (the lane is at least 700px wide).
  const fits = (a: string, b: string, text: string) => ((x(b) - x(a)) / 100) * 700 > text.length * 6.6 + 18; // as drawn, so a bar cut at the edge drops its name
  const used = [...new Set([...open, ...shownDone].map((t) => t.stage))];
  const person = (pid: string | null) => board.people.find((p) => p.id === pid);
  const grid = [
    ...weeks.map((d) => <i key={`w${d}`} className="ln-grid wk" style={{ left: `${x(d)}%` }} />),
    ...months.slice(1).map((m) => <i key={m.at} className="ln-grid" style={{ left: `${x(m.at)}%` }} />),
  ];

  return (
    <div className="card lanes">
      <div className="lanes-in">
        <div className="ln ln-h">
          <div className="ln-meta"><b>What&apos;s running</b><span className="muted">worst first</span></div>
          <div className="ln-axis">
            {months.map((m) => <span key={m.at} style={{ left: `${x(m.at)}%` }}>{m.label}</span>)}
            {weeks.filter((d) => Math.abs(x(d) - x(today)) > 3 && !months.some((m) => Math.abs(x(m.at) - x(d)) < 2.5))
              .map((d) => <small key={d} style={{ left: `${x(d)}%` }}>{+d.slice(8)}</small>)}
            <em style={{ left: `${x(today)}%` }}>Today</em>
          </div>
        </div>
        {open.map((t) => {
          const owner = person(t.product_owner_id);
          const late = daysLate(t, today), planned = isPlanned(t, today), slip = slipDays(t), waited = waitingDays(t, today);
          const dep = waitsFor(t, all);
          const sub = late ? <span className="hot">Due {fmt(t.go_live)} · {days(late)} late{t.end_moves ? ` · moved ${t.end_moves}×` : ""}</span>
            : dep ? <span className={dep.tooLate ? "hot" : undefined}>Waits for {threadLabel(dep.dep)}{dep.dep.go_live ? ` (ends ${fmt(dep.dep.go_live)})` : ""}{dep.tooLate ? ` · can't end by ${fmt(t.go_live)}` : ""}</span>
              : slip ? <span>Ends {fmt(t.go_live)} · moved {t.end_moves}× (+{days(slip)})</span> : null;
          // Dates beside the bar: the start before it; after it the end, how late, or that there is no end date yet.
          const tail = !planned && !t.go_live ? plus(today, 14) : null;
          // One bar from start to end: the stages it went through in their colours, running on past today to the end date.
          const segs = planned ? [] : stageSpans(t, today);
          const lastSeg = segs[segs.length - 1];
          if (lastSeg && t.go_live && t.go_live > lastSeg.to) segs[segs.length - 1] = { ...lastSeg, to: t.go_live };
          const barEnd = planned ? (t.go_live ?? t.started_on) : tail ?? lastSeg?.to ?? today;
          const tip = `${planned ? "Starts" : "Started"} ${fmt(t.started_on)} — ${t.go_live ? `${late ? "Was due" : "Ends"} ${fmt(t.go_live)}` : "No end date"}${late ? ` — ${days(late)} late` : ""}`;
          const right = late ? { at: today, text: `${days(late)} late`, hot: true }
            : t.go_live ? { at: t.go_live, text: fmt(t.go_live), hot: false }
              : tail ? { at: tail, text: "no end date", hot: false } : null;
          return (
            <div key={t.id} className="ln">
              <div className="ln-meta">
                <button type="button" className="ln-name" onClick={() => onOpen(t)}>{threadLabel(t)}</button>
                <div className="ln-sub">
                  <span className={planned ? "muted" : t.health === "good" ? "ok" : t.health === "risk" ? "late" : "warn"}>{planned ? "Planned" : HEALTH_LABEL[t.health]}</span>
                  {owner && <span className="who-line"><Avatar name={owner.name} bare /><PersonName name={owner.name} as="span" /></span>}
                </div>
                <span className={`ln-note${isStale(t, today) ? " warn" : ""}`}>{noteText(t, today)}</span>
              </div>
              <div className="ln-lane">
                <div className="ln-track" onClick={() => onOpen(t)} aria-hidden="true">
                  {grid}
                  <span className="ln-today" style={{ left: `${x(today)}%` }} />
                  {segs.map((s, i, a) => (
                    <span key={i} className={`bar${i === 0 ? " first" : ""}${i === a.length - 1 && !tail ? " end" : ""}`} style={{ ...tint(T_COLOR[s.stage]), left: `${x(s.from)}%`, width: width(s.from, s.to) }}>
                      {fits(s.from, s.to, T_LABEL[s.stage]) ? T_LABEL[s.stage] : ""}
                    </span>
                  ))}
                  {planned && t.go_live && (
                    <span className="bar plan whole" style={{ ...tint(T_COLOR[t.stage]), left: `${x(t.started_on)}%`, width: width(t.started_on, t.go_live) }}>
                      {fits(t.started_on, t.go_live, threadLabel(t)) ? threadLabel(t) : ""}
                    </span>
                  )}
                  {tail && <span className="bar open" style={{ ...tint(T_COLOR[t.stage]), left: `${x(today)}%`, width: width(today, tail) }} />}
                  {planned && !t.go_live && <span className="bar plan whole" style={{ ...tint(T_COLOR[t.stage]), left: `${x(t.started_on)}%`, width: "3%" }} />}
                  {!planned && t.waiting_on === "client" && t.waiting_since && (
                    <span className="bar wait" style={{ left: `${x(t.waiting_since > t.started_on ? t.waiting_since : t.started_on)}%`, width: width(t.waiting_since > t.started_on ? t.waiting_since : t.started_on, today) }} />
                  )}
                  {late > 0 && t.go_live && <span className="bar late" style={{ left: `${x(t.go_live)}%`, width: width(t.go_live, today) }} />}
                  {t.planned_end && t.go_live && t.planned_end !== t.go_live && (
                    <><span className="ln-was" style={{ left: `${x(t.planned_end)}%` }} /><span className="ln-was-l" style={{ left: `${x(t.planned_end)}%` }}>was {fmt(t.planned_end)}</span></>
                  )}
                  {dep?.dep.go_live && <span className="ln-dep" style={{ left: `${x(dep.dep.go_live)}%` }} />}
                  <span className="ln-tip" style={{ left: `${Math.min(88, Math.max(12, (x(t.started_on) + x(barEnd)) / 2))}%` }}>{tip}</span>
                  <span className="ln-d l" style={{ right: `${100 - x(t.started_on)}%` }}>{fmt(t.started_on)}</span>
                  {right && <span className={`ln-d r${right.hot ? " hot" : ""}`} style={{ left: `${x(right.at)}%` }}>{right.text}</span>}
                </div>
                {sub && <p className="ln-at">{sub}</p>}
                {(t.next_step || t.waiting_on) && (
                  <p className="ln-next"><span>
                    {t.next_step && <><span className="nx-k">Next</span> <b>{t.next_step}</b></>}
                    {t.waiting_on && <span className={`wait ${t.waiting_on}`}>{WAITING_LABEL[t.waiting_on]}{waited ? ` · ${days(waited)}` : ""}</span>}
                  </span></p>
                )}
              </div>
            </div>
          );
        })}
        {shownDone.length > 0 && <div className="ln-done-h">Done · {done.length}</div>}
        {shownDone.map((t) => (
          <div key={t.id} className="ln done">
            <div className="ln-meta">
              <button type="button" className="ln-name" onClick={() => onOpen(t)}>{threadLabel(t)}</button>
              <span className="muted">{fmt(t.started_on)} – {fmt(t.done_on ?? t.go_live)}{t.planned_end && t.done_on ? (t.done_on <= t.planned_end ? " · on time" : ` · ${days(dayNum(t.done_on) - dayNum(t.planned_end))} late`) : ""}</span>
            </div>
            <div className="ln-lane">
              <div className="ln-track" onClick={() => onOpen(t)} aria-hidden="true">
                <span className="ln-today" style={{ left: `${x(today)}%` }} />
                <span className="bar first end" style={{ ...tint(T_COLOR[t.stage]), left: `${x(t.started_on)}%`, width: width(t.started_on, t.done_on ?? t.go_live ?? t.started_on) }}>
                  {fits(t.started_on, t.done_on ?? t.go_live ?? t.started_on, T_LABEL[t.stage]) ? T_LABEL[t.stage] : ""}
                </span>
                <span className="ln-tip" style={{ left: `${Math.min(88, Math.max(12, (x(t.started_on) + x(t.done_on ?? t.go_live ?? t.started_on)) / 2))}%` }}>
                  Started {fmt(t.started_on)} — Finished {fmt(t.done_on ?? t.go_live)}
                </span>
              </div>
            </div>
          </div>
        ))}
        <div className="ln-legend">
          {used.map((s) => <span key={s}><i style={tint(T_COLOR[s])} />{T_LABEL[s]}</span>)}
          <span><i className="plan" />Planned</span>
          <span><i className="wait" />Waiting on client</span>
          <span><i className="late" />Late</span>
          <span><i className="today" />Today</span>
          <span><i className="was" />First end date</span>
          <span><i className="dep" />Has to finish first</span>
        </div>
      </div>
    </div>
  );
}

/** Questions for the delivery head, answered with a click (and undone for a few seconds after). */
function Asks({ c, board, actions, canEdit, onToast }: { c: ClientView; board: Board; actions: RadarActions; canEdit: boolean; onToast: Toaster }) {
  const asks = c.items.filter((i) => i.kind === "ask" && i.status === "open");
  const [busy, setBusy] = useState(false);
  const answer = async (i: ClientItem, a: string) => {
    setBusy(true);
    try {
      await actions.saveItem({ id: i.id, status: "done", answer: a, resolved_at: new Date().toISOString() });
      onToast(`Answered ${a}: ${i.text}`, { undo: () => actions.saveItem({ id: i.id, status: "open", answer: "", resolved_at: null }) });
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Couldn't save the answer. Try again.", { err: true });
    } finally { setBusy(false); }
  };
  const person = (pid: string | null) => board.people.find((p) => p.id === pid)?.name;
  if (board.items == null) return <Card title="Needs your call"><p className="muted">Needs one database step: run the parallel stages SQL in Supabase.</p></Card>;
  return (
    <Card title="Needs your call">
      {!asks.length && <p className="muted">Nothing waiting on a decision.</p>}
      {asks.map((i) => (
        <div key={i.id} className="ask">
          <b>{i.text}</b>
          <small>{[person(i.person_id) && `Raised by ${person(i.person_id)}`, relativeTime(i.created_at)].filter(Boolean).join(" · ")}</small>
          {canEdit && (
            <div className="row">
              <button type="button" className="btn pri sm" disabled={busy} onClick={() => answer(i, "Yes")}>Yes</button>
              <button type="button" className="btn sm" disabled={busy} onClick={() => answer(i, "No")}>No</button>
            </div>
          )}
        </div>
      ))}
      {canEdit && <AddItem c={c} board={board} actions={actions} kinds={["ask"]} placeholder="Ask for a decision, e.g. Escalate to their account manager?" />}
    </Card>
  );
}

/** Risks, issues, actions, decisions (and answered asks from the last 30 days), named in words. */
function Raid({ c, board, actions, canEdit, onToast }: { c: ClientView; board: Board; actions: RadarActions; canEdit: boolean; onToast: Toaster }) {
  if (board.items == null) return null;
  const month = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const shown = c.items.filter((i) => (i.kind === "ask" ? i.status === "done" && (i.resolved_at ?? "") >= month : i.status === "open" || i.kind === "decision"));
  const person = (pid: string | null) => board.people.find((p) => p.id === pid)?.name;
  const order: ItemKind[] = ["risk", "issue", "action", "decision", "ask"];
  shown.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.created_at.localeCompare(a.created_at));
  const run = async (fn: () => Promise<unknown>, msg: string, undo?: () => Promise<unknown>) => {
    try { await fn(); onToast(msg, undo ? { undo: () => void undo() } : undefined); }
    catch (e) { onToast(e instanceof Error ? e.message : "Couldn't save. Try again.", { err: true }); }
  };
  return (
    <Card title="Risks and decisions">
      {!shown.length && <p className="muted">No risks, issues or decisions written down.</p>}
      <ul className="raid">
        {shown.map((i) => {
          const kind = i.kind === "ask" ? "decision" : i.kind;
          return (
            <li key={i.id}>
              <span className={`rl ${kind}`}>{ITEM_LABEL[kind]}</span>
              <span className="rt">
                {i.kind === "ask" ? `${i.answer}: ${i.text}` : i.text}
                <small>{[i.severity, person(i.person_id), i.kind === "ask" ? `answered ${relativeTime(i.resolved_at)}` : relativeTime(i.created_at)].filter(Boolean).join(" · ")}</small>
              </span>
              {canEdit && i.kind !== "decision" && i.kind !== "ask" && (
                <button type="button" className="ck-x" aria-label={`Mark done: ${i.text}`} title="Done"
                  onClick={() => run(() => actions.saveItem({ id: i.id, status: "done", resolved_at: new Date().toISOString() }), `Marked done: ${i.text}`,
                    () => actions.saveItem({ id: i.id, status: "open", resolved_at: null }))}>✓</button>
              )}
              {canEdit && (
                <button type="button" className="ck-x" aria-label={`Delete: ${i.text}`} title="Delete"
                  onClick={() => run(() => actions.deleteItem(i.id), `Deleted: ${i.text}`, () => {
                    const { id: _id, created_at: _at, ...rest } = i; // eslint-disable-line @typescript-eslint/no-unused-vars
                    return actions.saveItem(rest);
                  })}>×</button>
              )}
            </li>
          );
        })}
      </ul>
      {canEdit && <AddItem c={c} board={board} actions={actions} kinds={["risk", "issue", "action", "decision"]} placeholder="e.g. HRMS gaps may push the go-live" />}
    </Card>
  );
}

function AddItem({ c, board, actions, kinds, placeholder }: { c: ClientView; board: Board; actions: RadarActions; kinds: ItemKind[]; placeholder: string }) {
  const [kind, setKind] = useState<ItemKind>(kinds[0]);
  const [text, setText] = useState("");
  const [who, setWho] = useState("");
  const [sev, setSev] = useState<"" | "high" | "medium" | "low">("");
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await actions.saveItem({ client_id: c.id, kind, text: text.trim(), person_id: who || null, severity: kind === "risk" ? sev : "" });
      setText(""); setErr(null);
    } catch (x) { setErr(x instanceof Error ? x.message : "Couldn't save. Try again."); }
  };
  return (
    <form className="add-item" onSubmit={submit}>
      <input className="in" value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={kinds.length > 1 ? "New risk, issue, action or decision" : "New ask"} />
      <div className="row">
        {kinds.length > 1 && (
          <select className="in" value={kind} onChange={(e) => setKind(e.target.value as ItemKind)} aria-label="Kind">
            {kinds.map((k) => <option key={k} value={k}>{ITEM_LABEL[k]}</option>)}
          </select>
        )}
        {kind === "risk" && (
          <select className="in" value={sev} onChange={(e) => setSev(e.target.value as typeof sev)} aria-label="How serious">
            <option value="">How serious</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select>
        )}
        <select className="in" value={who} onChange={(e) => setWho(e.target.value)} aria-label={kinds.length > 1 ? "Owner" : "Raised by"}>
          <option value="">{kinds.length > 1 ? "Owner" : "Raised by"}</option>
          {board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button type="submit" className="btn sm" disabled={!text.trim()}>Add</button>
      </div>
      {err && <p className="formerr" role="alert">{err}</p>}
    </form>
  );
}

function NextDays({ threads, today, onOpen }: { threads: Thread[]; today: string; onOpen: (t: Thread) => void }) {
  const list = nextDates(threads, today);
  return (
    <Card title="Next 14 days">
      {!list.length && <p className="muted">Nothing starts or ends in the next two weeks.</p>}
      <ul className="nd">
        {list.map((d, i) => (
          <li key={i}><b>{fmt(d.on)}</b><button type="button" className="linkish" onClick={() => onOpen(d.thread)}>{d.text}</button></li>
        ))}
      </ul>
    </Card>
  );
}

function HeldUp({ history, threads, today }: { history: Activity[] | null; threads: Thread[]; today: string }) {
  if (!history) return null;
  const h = heldUp(history, threads, today);
  const total = h.client + h.us;
  return (
    <Card title="Who held it up, last 30 days">
      {!total ? <p className="muted">Nothing waited on anyone.</p> : (
        <>
          <div className="hu" role="img" aria-label={`${days(h.client)} waiting on the client, ${days(h.us)} on us`}>
            <span className="c" style={{ width: `${(h.client / total) * 100}%` }} /><span className="u" style={{ width: `${(h.us / total) * 100}%` }} />
          </div>
          <div className="hu-l"><span><b>{days(h.client)}</b> waiting on client</span><span><b>{days(h.us)}</b> on us</span></div>
        </>
      )}
    </Card>
  );
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card rc"><h3 role="heading" aria-level={2}>{title}</h3>{children}</section>
);

/** The side panel's heading for a thread. */
export function ThreadHead({ thread, clientName }: { thread: Thread; clientName: string }) {
  return (
    <div className="tt">
      <h2>{threadLabel(thread)}</h2>
      <p>{clientName}{thread.product ? ` · ${PRODUCT_LABEL[thread.product]}` : ""}</p>
      <div className="row">
        <Tag tone={T_TONE[thread.stage]}>{T_LABEL[thread.stage]}</Tag>
        <Tag tone={HEALTH_TONE[thread.health]}>{isDone(thread) ? "Done" : HEALTH_LABEL[thread.health]}</Tag>
      </div>
    </div>
  );
}

/** The side panel for one thread: its dates, this week's note, next step, checklist, notes and changes; editors also get the form. */
export function ThreadBody({ board, thread, actions, edit, onDone, onToast }: {
  board: Board; thread: Thread; actions: RadarActions; edit: boolean; onDone: (msg: string) => void; onToast: (msg: string, err?: boolean) => void;
}) {
  const today = localDate(0);
  const all = board.threads ?? [];
  const save = async (patch: Partial<Thread>, msg?: string) => {
    try { await actions.saveThread({ id: thread.id, ...patch }); if (msg) onToast(msg); }
    catch (e) { onToast(e instanceof Error ? e.message : "Couldn't save. Try again.", true); }
  };
  const late = daysLate(thread, today), slip = slipDays(thread), dep = waitsFor(thread, all), waited = waitingDays(thread, today);
  const blocks = all.filter((t) => t.after_id === thread.id && !isDone(t));
  const doneCount = thread.checklist.filter((x) => x.done).length;
  return (
    <>
      <div className="dsec">
        <h4 role="heading" aria-level={3}>Dates</h4>
        <dl className="kv">
          <dt>Started</dt><dd>{fmt(thread.started_on)}{isPlanned(thread, today) ? " (planned)" : ""}</dd>
          <dt>{isDone(thread) ? "Done" : liveT(thread.stage) ? "Runs to" : "Ends"}</dt>
          <dd className={late ? "late" : undefined}>
            {isDone(thread) ? fmt(thread.done_on) : thread.go_live ? fmt(thread.go_live) : "No end date"}
            {late ? ` · ${days(late)} late` : ""}
            {slip ? <span className="muted"> · first {fmt(thread.planned_end)}, moved {thread.end_moves}×</span> : null}
          </dd>
          {thread.waiting_on && <><dt>Waiting</dt><dd>{thread.waiting_on === "client" ? "On the client" : "On us"}{waited ? ` for ${days(waited)}` : ""}</dd></>}
          {dep && <><dt>Waits for</dt><dd className={dep.tooLate ? "late" : undefined}>{threadLabel(dep.dep)}{dep.dep.go_live ? `, which ends ${fmt(dep.dep.go_live)}` : ""}</dd></>}
          {blocks.length > 0 && <><dt>Holds up</dt><dd>{blocks.map(threadLabel).join(", ")}</dd></>}
        </dl>
      </div>
      {edit && !isDone(thread) && <WeeklyNote board={board} thread={thread} actions={actions} onToast={onToast} />}
      <div className="dsec">
        <h4 role="heading" aria-level={3}>Next step</h4>
        <p className="nextstep">{thread.next_step || <span className="muted">Nothing written yet.</span>}</p>
        {thread.waiting_on && <span className={`wait ${thread.waiting_on}`}>{WAITING_LABEL[thread.waiting_on]}{waited ? ` · ${days(waited)}` : ""}</span>}
      </div>
      {(thread.checklist.length > 0 || edit) && (
        <div className="dsec">
          <h4 role="heading" aria-level={3}>Checklist{thread.checklist.length > 0 && <span className="muted"> · {doneCount} of {thread.checklist.length} done</span>}</h4>
          <Checklist items={thread.checklist} edit={edit} onChange={(checklist) => save({ checklist })} />
        </div>
      )}
      <div className="dsec">
        <h4 role="heading" aria-level={3}>Notes and changes</h4>
        <ThreadHistory board={board} thread={thread} actions={actions} />
      </div>
      {edit && <div className="dsec"><h4 role="heading" aria-level={3}>Edit</h4><ThreadForm key={thread.id} board={board} thread={thread} actions={actions} onDone={onDone} /></div>}
    </>
  );
}

function WeeklyNote({ board, thread, actions, onToast }: { board: Board; thread: Thread; actions: RadarActions; onToast: (msg: string, err?: boolean) => void }) {
  const [health, setHealth] = useState<Health>(thread.health);
  const [text, setText] = useState("");
  const [who, setWho] = useState(thread.product_owner_id ?? "");
  const [busy, setBusy] = useState(false);
  const post = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      if (health !== thread.health) await actions.saveThread({ id: thread.id, health });
      await actions.postUpdate({ person_id: who || null, kind: health === "risk" ? "blocker" : "update", text: text.trim(), client_id: thread.client_id, feature_id: null, thread_id: thread.id });
      setText("");
      onToast("Note posted");
    } catch (x) {
      onToast(x instanceof Error ? x.message : "Couldn't post. Try again.", true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="dsec">
      <h4 role="heading" aria-level={3}>This week&apos;s note</h4>
      <form className="up-add" onSubmit={post}>
        <div className="seg sm" role="group" aria-label="How it's going">
          {HEALTHS.map((h) => <button key={h} type="button" aria-pressed={health === h} onClick={() => setHealth(h)}>{HEALTH_LABEL[h]}</button>)}
        </div>
        <textarea className="in" required maxLength={280} value={text} onChange={(e) => setText(e.target.value)} placeholder="What changed, what's next, what's blocking it" aria-label="Note" />
        <div className="row">
          <select className="in" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Who"><option value="">Who</option>{board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <button type="submit" className="btn pri" disabled={busy || !text.trim()}>{busy ? "Posting…" : "Post"}</button>
        </div>
      </form>
    </div>
  );
}

function Checklist({ items, edit, onChange }: { items: Thread["checklist"]; edit: boolean; onChange: (v: Thread["checklist"]) => void }) {
  const [text, setText] = useState("");
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onChange([...items, { text: text.trim().slice(0, 160), done: false }]);
    setText("");
  };
  return (
    <>
      <ul className="ck">
        {items.map((it, i) => (
          <li key={i}>
            <label>
              <input type="checkbox" checked={it.done} disabled={!edit} onChange={() => onChange(items.map((x, k) => (k === i ? { ...x, done: !x.done } : x)))} />
              <span className={it.done ? "done" : undefined}>{it.text}</span>
            </label>
            {edit && <button type="button" className="ck-x" aria-label={`Remove ${it.text}`} onClick={() => onChange(items.filter((_, k) => k !== i))}>×</button>}
          </li>
        ))}
      </ul>
      {edit && items.length < 30 && (
        <form className="ck-add" onSubmit={add}>
          <input className="in" value={text} maxLength={160} onChange={(e) => setText(e.target.value)} placeholder="Add an item, e.g. Letters signed off" aria-label="New checklist item" />
          <button type="submit" className="btn" disabled={!text.trim()}>Add</button>
        </form>
      )}
    </>
  );
}

function ThreadHistory({ board, thread, actions }: { board: Board; thread: Thread; actions: RadarActions }) {
  const [list, setList] = useState<Activity[] | null>(null);
  // Reload whenever the board changes, so new notes and changes show up.
  useEffect(() => {
    let live = true;
    actions.loadHistory(thread.client_id).then((h) => { if (live) setList(h.activity.filter((a) => a.thread_id === thread.id)); }, () => live && setList([]));
    return () => { live = false; };
  }, [thread.client_id, thread.id, board, actions]);
  const person = (id: string | null) => board.people.find((p) => p.id === id)?.name;
  if (list == null) return <div className="skel" aria-label="Loading notes"><i /></div>;
  if (!list.length) return <p className="muted">Nothing yet.</p>;
  return (
    <ul className="ups">
      {list.slice(0, 30).map((a) => (
        <li key={a.id} className={a.source === "system" ? "sys" : undefined}>
          <p>{a.text}</p>
          <small>{[a.source === "system" ? "Change" : person(a.person_id) ?? "Note", relativeTime(a.at)].filter(Boolean).join(" · ")}</small>
        </li>
      ))}
    </ul>
  );
}

function ThreadForm({ board, thread, actions, onDone }: { board: Board; thread: Thread; actions: RadarActions; onDone: (msg: string) => void }) {
  const [stage, setStage] = useState<ThreadStage>(thread.stage);
  const [name, setName] = useState(thread.name);
  const [product, setProduct] = useState<Product | "">(thread.product ?? "");
  const [health, setHealth] = useState<Health>(thread.health);
  const [start, setStart] = useState(thread.started_on);
  const [end, setEnd] = useState(thread.go_live ?? "");
  const [owner, setOwner] = useState(thread.product_owner_id ?? "");
  const [next, setNext] = useState(thread.next_step);
  const [waiting, setWaiting] = useState<Waiting>(thread.waiting_on);
  const [after, setAfter] = useState(thread.after_id ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const others = (board.threads ?? []).filter((t) => t.client_id === thread.client_id && t.id !== thread.id && !isDone(t));
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setErr(null);
    try { await fn(); onDone(msg); } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong. Try again."); } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (stage === "other" && !name.trim()) { setErr("Say what it is, e.g. Bonus letters."); return; }
    if (end && start && end < start) { setErr("The end is before the start."); return; }
    run(() => actions.saveThread({
      id: thread.id, stage, name: name.trim(), product: product || null, health, started_on: start || localDate(0), go_live: end || null,
      product_owner_id: owner || null, next_step: next.trim(), waiting_on: waiting, after_id: after || null,
    }), "Saved");
  };
  return (
    <form className="form" onSubmit={submit}>
      <div className="g">
        <div className="field"><label htmlFor="t-stage">Stage</label>
          <select className="in" id="t-stage" value={stage} onChange={(e) => setStage(e.target.value as ThreadStage)}>
            {RUNNING_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
            <option value="other">Something else</option>
          </select></div>
        <div className="field"><label htmlFor="t-name">{stage === "other" ? "What" : "For (optional)"}</label>
          <input className="in" id="t-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={stage === "other" ? "e.g. Bonus letters" : "e.g. HRMS, Appraisal"} autoComplete="off" /></div>
      </div>
      <div className="g">
        <div className="field"><label htmlFor="t-start">Start</label><input className="in" id="t-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
        <div className="field"><label htmlFor="t-end">End</label><input className="in" id="t-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
      </div>
      <div className="g">
        <div className="field"><label htmlFor="t-owner">Owner</label>
          <select className="in" id="t-owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">No one yet</option>
            {board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></div>
        <div className="field"><label htmlFor="t-health">Health</label>
          <select className="in" id="t-health" value={health} onChange={(e) => setHealth(e.target.value as Health)}>
            {HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}
          </select></div>
      </div>
      <div className="field"><label htmlFor="t-next">Next step</label>
        <input className="in" id="t-next" maxLength={300} value={next} onChange={(e) => setNext(e.target.value)} placeholder="e.g. Client sign-off on UAT round 2" /></div>
      <div className="g">
        <div className="field"><label htmlFor="t-wait">Waiting on</label>
          <select className="in" id="t-wait" value={waiting} onChange={(e) => setWaiting(e.target.value as Waiting)}>
            <option value="">Nobody</option><option value="client">The client</option><option value="us">Us</option>
          </select></div>
        <div className="field"><label htmlFor="t-after">Has to wait for</label>
          <select className="in" id="t-after" value={after} onChange={(e) => setAfter(e.target.value)}>
            <option value="">Nothing</option>
            {others.map((t) => <option key={t.id} value={t.id}>{threadLabel(t)}</option>)}
          </select></div>
      </div>
      <div className="field"><label htmlFor="t-product">Product (fills its row on the Products page)</label>
        <select className="in" id="t-product" value={product} onChange={(e) => setProduct(e.target.value as Product | "")}>
          <option value="">Not one product</option>
          {PRODUCTS.map((p) => <option key={p} value={p}>{PRODUCT_LABEL[p]}</option>)}
        </select></div>
      {err && <p className="formerr" role="alert">{err}</p>}
      <div className="row">
        <button className="btn pri" type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
        {isDone(thread)
          ? <button className="btn" type="button" disabled={busy} onClick={() => run(() => actions.saveThread({ id: thread.id, done_on: null }), "Running again")}>Running again</button>
          : <button className="btn" type="button" disabled={busy} onClick={() => run(() => actions.saveThread({ id: thread.id, done_on: localDate(0) }), "Marked done")}>Mark done</button>}
        {!confirm && <button className="btn danger" type="button" disabled={busy} onClick={() => setConfirm(true)}>Delete</button>}
      </div>
      {confirm && (
        <div className="confirm" role="alert">
          <span>Delete this stage and its checklist for everyone? Its notes stay in the client&apos;s timeline.</span>
          <button className="btn danger" type="button" disabled={busy} onClick={() => run(() => actions.deleteThread(thread.id), "Deleted")}>Yes, delete</button>
          <button className="btn" type="button" onClick={() => setConfirm(false)}>Keep it</button>
        </div>
      )}
    </form>
  );
}
