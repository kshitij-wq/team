import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import type { Activity, Board, Health, Product, Stage, Thread, Waiting } from "@/lib/types";
import { HEALTHS, PRODUCTS, STAGES, isLiveStage } from "@/lib/types";
import {
  HEALTH_COLOR, HEALTH_LABEL, HEALTH_TONE, PRIORITY_COLOR, PRIORITY_LABEL, PRODUCT_LABEL, STAGE_COLOR, STAGE_LABEL, STAGE_TONE,
  localDate, logoSrc, plural, relativeTime, shortDate,
} from "@/lib/format";
import { axisOf, dayNum, daysLate, isClosed, isPlanned, rightNow, stageSpans } from "@/lib/threads";
import type { RadarActions } from "@/lib/store";
import type { Panel } from "./Drawer";
import { Avatar, Icon, Logo, PersonName, Tag, useCanEdit } from "./ui";

const tint = (c?: string) => (c ? ({ ["--c" as string]: c } as CSSProperties) : undefined);
const WAITING_LABEL: Record<Exclude<Waiting, "">, string> = { client: "Waiting on client", us: "On us" };
const days = (n: number) => plural(n, "day");

/** When a thread is due, or late, or went live: the short line under its name. */
function dueText(t: Thread, today: string) {
  const late = daysLate(t, today);
  if (late) return `Due ${shortDate(t.go_live)} · ${days(late)} late`;
  if (!t.go_live) return isPlanned(t, today) ? `Starts ${shortDate(t.started_on)}` : "No target date";
  if (isLiveStage(t.stage)) return `Live since ${shortDate(t.go_live)}`;
  if (isClosed(t)) return "Closed";
  return `Target ${shortDate(t.go_live)}`;
}

/** One client: what needs attention now, then every thread on one date line. */
export function ClientPage({ board, id, onPanel }: { board: Board; id: string; onPanel: (p: Panel) => void }) {
  const canEdit = useCanEdit();
  const c = board.clients.find((x) => x.id === id);
  if (!c) {
    return (
      <div className="cp">
        <a className="back" href="#list">← Client list</a>
        <div className="empty">This client isn&apos;t on Lineup any more.</div>
      </div>
    );
  }
  const today = localDate(0);
  const threads = [...c.threads].sort((a, b) => Number(isClosed(a)) - Number(isClosed(b)));
  const touched = [c.updated_at, ...threads.map((t) => t.updated_at ?? "")].sort().pop();
  const openThread = (t: Thread) => onPanel({ kind: "thread", id: t.id });
  const addThread = () => onPanel({ kind: "thread", id: null, preset: { client_id: c.id } });

  return (
    <div className="cp">
      <a className="back" href="#list">← Client list</a>
      <div className="cp-head">
        <Logo name={c.name} size="lg" src={logoSrc(c)} />
        <div className="cp-title">
          <h2>{c.name}</h2>
          <div className="cp-chips">
            {c.priority && <span className="chip" style={tint(PRIORITY_COLOR[c.priority])}>{PRIORITY_LABEL[c.priority]}</span>}
            <span className="chip" style={tint(STAGE_COLOR[c.stage])}>{STAGE_LABEL[c.stage]}</span>
            <span className="chip" style={tint(HEALTH_COLOR[c.health])} title={c.health_reason || undefined}>{HEALTH_LABEL[c.health]}</span>
            {c.productOwner && <span className="who-line"><Avatar name={c.productOwner.name} bare /><PersonName name={c.productOwner.name} as="span" /><span className="muted">· Implementation</span></span>}
            {c.csm && <span className="who-line"><Avatar name={c.csm.name} bare /><PersonName name={c.csm.name} as="span" /><span className="muted">· CSM</span></span>}
            <span className="muted">{plural(threads.length, "thread")} · updated {relativeTime(touched)}</span>
          </div>
        </div>
        <div className="cp-acts">
          <button type="button" className="btn" onClick={() => onPanel({ kind: "client", id: c.id })}>Details</button>
          {canEdit && <button type="button" className="btn pri" onClick={addThread}><Icon name="plus" />Add thread</button>}
        </div>
      </div>

      {board.threads == null ? (
        <div className="empty">Threads need one database step: run the threads SQL in Supabase.</div>
      ) : threads.length === 0 ? (
        <div className="empty">
          No threads yet. Add one for each piece of work running here: an integration, a UAT round, a prod refresh, a cycle.
        </div>
      ) : (
        <>
          <RightNow threads={threads} today={today} onOpen={openThread} />
          <Lanes threads={threads} today={today} board={board} onOpen={openThread} />
        </>
      )}
    </div>
  );
}

function RightNow({ threads, today, onOpen }: { threads: Thread[]; today: string; onOpen: (t: Thread) => void }) {
  const { attention, next, latest } = rightNow(threads, today);
  const top = attention[0];
  const late = top ? daysLate(top, today) : 0;
  const card = (k: string, color: string, t: Thread | null, title: string, sub: string) => {
    const inner = <><span className="k">{k}</span><b>{title}</b><small>{sub}</small></>;
    return t
      ? <button type="button" className="nc" style={tint(color)} onClick={() => onOpen(t)}>{inner}</button>
      : <div className="nc quiet" style={tint(color)}>{inner}</div>;
  };
  const waiting = (t: Thread) => (t.waiting_on ? ` · ${WAITING_LABEL[t.waiting_on].toLowerCase()}` : "");
  return (
    <div className="now3" aria-label="Right now">
      {top
        ? card("Needs attention", HEALTH_COLOR.risk, top,
          late ? `${top.name} is ${days(late)} late` : top.health === "risk" ? `${top.name} is at risk` : `${top.name}: one to watch`,
          `${top.next_step || "No next step written yet"}${waiting(top)}${attention.length > 1 ? ` · +${attention.length - 1} more` : ""}`)
        : card("Needs attention", HEALTH_COLOR.good, null, "Nothing right now", "Every thread is on track.")}
      {next
        ? card("Next up", STAGE_COLOR[next.stage], next, `${shortDate(next.go_live)} · ${next.name}`, next.next_step || `${STAGE_LABEL[next.stage]}, then go-live`)
        : card("Next up", "#637381", null, "Nothing dated", "Give a thread a target date to see it here.")}
      {latest
        ? card("Latest move", STAGE_COLOR[latest.stage], latest.thread,
          isLiveStage(latest.stage) ? `${latest.thread.name} went live` : `${latest.thread.name} moved to ${STAGE_LABEL[latest.stage]}`,
          `${shortDate(latest.on)} · ${relativeTime(latest.on) === "just now" ? "today" : relativeTime(latest.on)}`)
        : card("Latest move", "#637381", null, "No moves yet", "Stage changes show here.")}
    </div>
  );
}

function Lanes({ threads, today, board, onOpen }: { threads: Thread[]; today: string; board: Board; onOpen: (t: Thread) => void }) {
  const { months, x } = axisOf(threads, today);
  const used = STAGES.filter((s) => threads.some((t) => t.stage_log.some((m) => m.stage === s) || t.stage === s));
  const grid = months.slice(1).map((m) => <i key={m.at} style={{ left: `${x(m.at)}%` }} />);
  return (
    <div className="card lanes">
      <div className="ln ln-h">
        <div className="ln-meta"><b>Threads</b><span className="muted">side by side, by date</span></div>
        <div className="ln-axis">
          {months.map((m) => <span key={m.at} style={{ left: `${x(m.at)}%` }}>{m.label}</span>)}
          <em style={{ left: `${x(today)}%` }}>Today</em>
        </div>
      </div>
      {threads.map((t) => {
        const owner = board.people.find((p) => p.id === t.product_owner_id);
        const late = daysLate(t, today);
        const planned = isPlanned(t, today);
        const spans = planned ? [] : stageSpans(t, today);
        const ahead = !planned && t.go_live && t.go_live > today && !isClosed(t) ? t.go_live : null;
        const width = (a: string, b: string) => `${Math.max(x(b) - x(a), 0.6)}%`;
        return (
          <div key={t.id} className={`ln${isClosed(t) ? " closed" : ""}`}>
            <div className="ln-meta">
              <button type="button" className="ln-name" onClick={() => onOpen(t)}>{t.name}</button>
              <div className="ln-tags">
                <Tag tone={STAGE_TONE[t.stage]}>{planned ? "Planned" : STAGE_LABEL[t.stage]}</Tag>
                {t.health !== "good" && <Tag tone={HEALTH_TONE[t.health]}>{HEALTH_LABEL[t.health]}</Tag>}
              </div>
              <div className="ln-sub">
                {owner && <span className="who-line"><Avatar name={owner.name} bare /><PersonName name={owner.name} as="span" /></span>}
                <span className={late ? "late" : undefined}>{dueText(t, today)}</span>
              </div>
            </div>
            <div className="ln-lane">
              <div className="ln-track" onClick={() => onOpen(t)} aria-hidden="true">
                {grid}
                <span className="ln-today" style={{ left: `${x(today)}%` }} />
                {spans.map((s, i) => (
                  <span key={i} className={`bar${i === 0 ? " first" : ""}${s.current ? " cur" : ""}`} style={{ ...tint(STAGE_COLOR[s.stage]), left: `${x(s.from)}%`, width: width(s.from, s.to) }}>
                    {STAGE_LABEL[s.stage]}
                  </span>
                ))}
                {planned && t.go_live && (
                  <span className="bar plan" style={{ ...tint(STAGE_COLOR[t.stage]), left: `${x(t.started_on)}%`, width: width(t.started_on, t.go_live) }}>{STAGE_LABEL[t.stage]}</span>
                )}
                {ahead && (
                  <span className="bar plan" style={{ ...tint(STAGE_COLOR[t.stage]), left: `${x(today)}%`, width: width(today, ahead) }} />
                )}
                {late > 0 && t.go_live && <span className="bar late" style={{ left: `${x(t.go_live)}%`, width: width(t.go_live, today) }} />}
                {t.go_live && !isLiveStage(t.stage) && !isClosed(t) && (
                  <span className="dia" style={{ ...tint(late ? HEALTH_COLOR.risk : STAGE_COLOR.cycle_live), left: `${x(t.go_live)}%` }} />
                )}
              </div>
              <p className="ln-next">
                {t.next_step ? <><span className="muted">Next</span> <b>{t.next_step}</b></> : <span className="muted">No next step yet</span>}
                {t.waiting_on && <span className={`wait ${t.waiting_on}`}>{WAITING_LABEL[t.waiting_on]}</span>}
              </p>
            </div>
          </div>
        );
      })}
      <div className="ln-legend">
        {used.map((s) => <span key={s}><i style={tint(STAGE_COLOR[s])} />{STAGE_LABEL[s]}</span>)}
        <span><i className="plan" />Planned</span>
        <span><i className="late" />Late</span>
        <span className="muted">Click a thread for its history, checklist and updates</span>
      </div>
    </div>
  );
}

/** The side panel's heading for a thread. */
export function ThreadHead({ thread, clientName }: { thread: Thread | null; clientName: string }) {
  return (
    <div className="tt">
      <h2>{thread?.name || "New thread"}</h2>
      <p>{clientName}{thread?.product ? ` · ${PRODUCT_LABEL[thread.product]}` : ""}</p>
      {thread && (
        <div className="row">
          <Tag tone={STAGE_TONE[thread.stage]}>{STAGE_LABEL[thread.stage]}</Tag>
          <Tag tone={HEALTH_TONE[thread.health]}>{HEALTH_LABEL[thread.health]}</Tag>
        </div>
      )}
    </div>
  );
}

/** The side panel for one thread: where it is, what's next, its checklist and updates; editors also get the form. */
export function ThreadBody({ board, thread, clientId, actions, edit, onDone, onToast }: {
  board: Board; thread: Thread | null; clientId: string; actions: RadarActions; edit: boolean;
  onDone: (msg: string) => void; onToast: (msg: string, err?: boolean) => void;
}) {
  const today = localDate(0);
  const save = async (patch: Partial<Thread>, msg?: string) => {
    if (!thread) return;
    try { await actions.saveThread({ id: thread.id, ...patch }); if (msg) onToast(msg); }
    catch (e) { onToast(e instanceof Error ? e.message : "Couldn't save. Try again.", true); }
  };
  if (!thread) return <ThreadForm board={board} thread={null} clientId={clientId} actions={actions} onDone={onDone} />;
  const spans = stageSpans(thread, today);
  const done = thread.checklist.filter((x) => x.done).length;
  return (
    <>
      <div className="dsec">
        <h4>Where it is</h4>
        <ol className="steps">
          {isPlanned(thread, today) && <li className="st cur" style={tint(STAGE_COLOR[thread.stage])}><i /><b>Planned</b><small>Starts {shortDate(thread.started_on)}</small></li>}
          {!isPlanned(thread, today) && spans.map((s, i) => (
            <li key={i} className={`st${s.current ? " cur" : " done"}`} style={tint(STAGE_COLOR[s.stage])}>
              <i /><b>{STAGE_LABEL[s.stage]}</b>
              <small>{shortDate(s.from)}{s.current ? (isClosed(thread) ? "" : ` · ${days(dayNum(today) - dayNum(s.from))} so far`) : ` · ${days(dayNum(s.to) - dayNum(s.from))}`}</small>
            </li>
          ))}
        </ol>
        <dl className="kv">
          <dt>{isLiveStage(thread.stage) ? "Went live" : "Target"}</dt><dd className={daysLate(thread, today) ? "late" : undefined}>{dueText(thread, today)}</dd>
          <dt>Started</dt><dd>{shortDate(thread.started_on)}</dd>
        </dl>
      </div>
      <div className="dsec">
        <h4>Next step</h4>
        <p className="nextstep">{thread.next_step || <span className="muted">Nothing written yet.</span>}</p>
        {thread.waiting_on && <span className={`wait ${thread.waiting_on}`}>{WAITING_LABEL[thread.waiting_on]}</span>}
      </div>
      {(thread.checklist.length > 0 || edit) && (
        <div className="dsec">
          <h4>Checklist{thread.checklist.length > 0 && <span className="muted"> · {done} of {thread.checklist.length} done</span>}</h4>
          <Checklist items={thread.checklist} edit={edit} onChange={(checklist) => save({ checklist })} />
        </div>
      )}
      <div className="dsec">
        <h4>Updates</h4>
        <ThreadUpdates board={board} thread={thread} actions={actions} edit={edit} onToast={onToast} />
      </div>
      {edit && <div className="dsec"><h4>Edit</h4><ThreadForm key={thread.id} board={board} thread={thread} clientId={clientId} actions={actions} onDone={onDone} /></div>}
    </>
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
            {edit && <button type="button" className="ck-x" aria-label={`Remove ${it.text}`} onClick={() => onChange(items.filter((_, k) => k !== i))}><Icon name="x" /></button>}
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

function ThreadUpdates({ board, thread, actions, edit, onToast }: {
  board: Board; thread: Thread; actions: RadarActions; edit: boolean; onToast: (msg: string, err?: boolean) => void;
}) {
  const [list, setList] = useState<Activity[] | null>(null);
  const [who, setWho] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  // Reload whenever the board changes, so new posts and moves show up.
  useEffect(() => {
    let live = true;
    actions.loadHistory(thread.client_id).then((h) => { if (live) setList(h.activity.filter((a) => a.thread_id === thread.id)); }, () => live && setList([]));
    return () => { live = false; };
  }, [thread.client_id, thread.id, board, actions]);
  const post = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await actions.postUpdate({ person_id: who || null, kind: "update", text: text.trim(), client_id: thread.client_id, feature_id: null, thread_id: thread.id });
      setText("");
      onToast("Update posted");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Couldn't post. Try again.", true);
    } finally {
      setBusy(false);
    }
  };
  const person = (id: string | null) => board.people.find((p) => p.id === id)?.name;
  return (
    <>
      {edit && (
        <form className="up-add" onSubmit={post}>
          <textarea className="in" required maxLength={280} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Darwinbox shared the API fields" aria-label="Update" />
          <div className="row">
            <select className="in" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Who"><option value="">Who</option>{board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <button type="submit" className="btn pri" disabled={busy || !text.trim()}>{busy ? "Posting…" : "Post"}</button>
          </div>
        </form>
      )}
      {list == null ? <div className="skel" aria-label="Loading updates"><i /></div>
        : list.length === 0 ? <p className="muted">No updates yet.</p>
          : (
            <ul className="ups">
              {list.map((a) => (
                <li key={a.id}>
                  <p>{a.text}</p>
                  <small>{[person(a.person_id), relativeTime(a.at)].filter(Boolean).join(" · ")}</small>
                </li>
              ))}
            </ul>
          )}
    </>
  );
}

function ThreadForm({ board, thread, clientId, actions, onDone }: {
  board: Board; thread: Thread | null; clientId: string; actions: RadarActions; onDone: (msg: string) => void;
}) {
  const [name, setName] = useState(thread?.name ?? "");
  const [product, setProduct] = useState<Product | "">(thread?.product ?? "");
  const [stage, setStage] = useState<Stage>(thread?.stage ?? "onboarding");
  const [health, setHealth] = useState<Health>(thread?.health ?? "good");
  const [start, setStart] = useState(thread?.started_on ?? localDate(0));
  const [target, setTarget] = useState(thread?.go_live ?? "");
  const [owner, setOwner] = useState(thread?.product_owner_id ?? "");
  const [next, setNext] = useState(thread?.next_step ?? "");
  const [waiting, setWaiting] = useState<Waiting>(thread?.waiting_on ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setErr(null);
    try { await fn(); onDone(msg); } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong. Try again."); } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    run(() => actions.saveThread({
      id: thread?.id, client_id: clientId, name: name.trim(), product: product || null, stage, health, started_on: start || localDate(0),
      go_live: target || null, product_owner_id: owner || null, next_step: next.trim(), waiting_on: waiting,
    }), thread ? "Thread saved" : "Thread added");
  };
  return (
    <form className="form" onSubmit={submit}>
      <div className="field"><label htmlFor="t-name">Thread</label>
        <input className="in" id="t-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. HRMS integration, UAT round 2, Jan prod refresh" autoComplete="off" /></div>
      <div className="g">
        <div className="field"><label htmlFor="t-product">Product</label>
          <select className="in" id="t-product" value={product} onChange={(e) => { const p = e.target.value as Product | ""; setProduct(p); if (p && !name.trim()) setName(PRODUCT_LABEL[p]); }}>
            <option value="">Not one product</option>
            {PRODUCTS.map((p) => <option key={p} value={p}>{PRODUCT_LABEL[p]}</option>)}
          </select></div>
        <div className="field"><label htmlFor="t-owner">Owner</label>
          <select className="in" id="t-owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">No one yet</option>
            {board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></div>
      </div>
      <div className="g">
        <div className="field"><label htmlFor="t-stage">Stage</label>
          <select className="in" id="t-stage" value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
            {STAGES.filter((s) => s !== "unsorted").map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select></div>
        <div className="field"><label htmlFor="t-health">Health</label>
          <select className="in" id="t-health" value={health} onChange={(e) => setHealth(e.target.value as Health)}>
            {HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}
          </select></div>
      </div>
      <div className="g">
        <div className="field"><label htmlFor="t-start">Started</label><input className="in" id="t-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
        <div className="field"><label htmlFor="t-target">{isLiveStage(stage) ? "Went live" : "Target date"}</label><input className="in" id="t-target" type="date" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
      </div>
      <div className="field"><label htmlFor="t-next">Next step</label>
        <input className="in" id="t-next" maxLength={300} value={next} onChange={(e) => setNext(e.target.value)} placeholder="e.g. Client sign-off on UAT round 2" /></div>
      <div className="field"><label htmlFor="t-wait">Waiting on</label>
        <select className="in" id="t-wait" value={waiting} onChange={(e) => setWaiting(e.target.value as Waiting)}>
          <option value="">Nobody</option><option value="client">The client</option><option value="us">Us</option>
        </select></div>
      {err && <p className="formerr" role="alert">{err}</p>}
      <div className="row">
        <button className="btn pri" type="submit" disabled={busy}>{busy ? "Saving…" : thread ? "Save changes" : "Add thread"}</button>
        {thread && !confirm && <button className="btn danger" type="button" disabled={busy} onClick={() => setConfirm(true)}>Delete</button>}
      </div>
      {thread && confirm && (
        <div className="confirm" role="alert">
          <span>Delete this thread for everyone?</span>
          <button className="btn danger" type="button" disabled={busy} onClick={() => run(() => actions.deleteThread(thread.id), "Thread deleted")}>Yes, delete</button>
          <button className="btn" type="button" onClick={() => setConfirm(false)}>Keep it</button>
        </div>
      )}
    </form>
  );
}
