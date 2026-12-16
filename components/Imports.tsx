import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { STATUS_LABEL, TASK_STATUS_LABEL, localDate, longDate, plural } from "@/lib/format";
import { parseStandup, type StandupRow } from "@/lib/standup";
import type { RadarActions } from "@/lib/store";
import { readTracker, type TrackerRead } from "@/lib/tracker";
import { TASK_STATUSES, type Board, type TaskStatus } from "@/lib/types";
import { Icon, Tag } from "./ui";
import { STATUS_TONE } from "@/lib/format";

type Done = (msg: string) => void;

/** The three ways to post: a pasted standup, the weekly tracker, or a note. */
export function PostChooser({ onPick }: { onPick: (kind: "standup" | "tracker" | "update") => void }) {
  const options = [
    { kind: "standup" as const, title: "Daily standup", text: "Paste the standup from the Product or Tech Slack channel. Each item becomes a daily task for that person, with its client." },
    { kind: "tracker" as const, title: "Weekly feature tracker", text: "Upload the Product & Engineering tracker CSV. Only the features that moved this week, or are new, get updated." },
    { kind: "update" as const, title: "Note", text: "A go-live, a release, a blocker or anything else. It shows in everyone's feed." },
  ];
  return (
    <div className="choices">
      {options.map((o) => (
        <button key={o.kind} type="button" className="choice" onClick={() => onPick(o.kind)}>
          <b>{o.title}</b>
          <span>{o.text}</span>
          <i aria-hidden="true">→</i>
        </button>
      ))}
    </div>
  );
}

/** Paste a standup, check what was read, then add the tasks. */
export function StandupForm({ board, actions, onDone, onBack }: { board: Board; actions: RadarActions; onDone: Done; onBack: () => void }) {
  const [day, setDay] = useState(localDate(0));
  const [text, setText] = useState("");
  const [rows, setRows] = useState<(StandupRow & { on: boolean; status: TaskStatus })[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const existing = useMemo(() => new Set(board.tasks.map((t) => `${t.person_id}|${t.day}|${t.text.toLowerCase()}`)), [board.tasks]);
  const isDup = (r: StandupRow) => !!r.person_id && existing.has(`${r.person_id}|${day}|${r.text.toLowerCase()}`);

  const read = () => {
    const parsed = parseStandup(text, board.people, board.clients);
    if (!parsed.length) { setErr("Couldn't find any items. Paste the messages as they appear in Slack, with each person's name."); return; }
    setErr(null);
    setRows(parsed.map((r) => ({ ...r, on: !isDup(r), status: "doing" as TaskStatus })));
  };
  const set = (key: string, patch: Partial<StandupRow & { on: boolean; status: TaskStatus }>) =>
    setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const chosen = (rows ?? []).filter((r) => r.on && r.text.trim());
  const missing = chosen.filter((r) => !r.person_id).length;
  const save = async () => {
    if (missing) { setErr(`Pick a person for ${plural(missing, "task")}, or untick ${missing === 1 ? "it" : "them"}.`); return; }
    setBusy(true); setErr(null);
    try {
      await actions.addTasks(chosen.map((r) => ({ day, person_id: r.person_id as string, client_id: r.client_id, status: r.status, text: r.text.trim().slice(0, 280) })));
      onDone(`${plural(chosen.length, "task")} added for ${longDate(day)}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't add the tasks. Try again.");
    } finally { setBusy(false); }
  };

  if (!rows) {
    return (
      <div className="form">
        <button type="button" className="back" onClick={onBack}>← All update types</button>
        <div className="field" style={{ maxWidth: 220 }}><label htmlFor="s-day">Day</label><input className="in" id="s-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} /></div>
        <div className="field">
          <label htmlFor="s-text">Standup from Slack</label>
          <textarea className="in" id="s-text" style={{ height: 300 }} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={"Kesava Reddy  11:53 AM\n• Oxane cycle support\n• IIFL cycle setup\n\nHarshiv  3:32 PM\nLatentView bands update\nFixing FPI bands"} />
        </div>
        <p className="note">Copy the messages from the channel as they are. Lineup finds each person by name and turns every line under them into a task. You&apos;ll check everything before it&apos;s saved.</p>
        {err && <p className="formerr" role="alert">{err}</p>}
        <div className="row"><button type="button" className="btn pri" disabled={!text.trim()} onClick={read}>Read standup</button></div>
      </div>
    );
  }

  const people = new Set(chosen.map((r) => r.person_id)).size;
  return (
    <div className="form">
      <button type="button" className="back" onClick={() => setRows(null)}>← Back to the text</button>
      <p className="imp-sum">
        <b>{plural(chosen.length, "task")}</b> for {plural(people, "person", "people")} on {longDate(day)}
        {rows.some((r) => isDup(r)) && <span> · already added ones are unticked</span>}
      </p>
      <div className="imp-list" role="list">
        <div className="imp-row imp-head" aria-hidden="true"><span /><span>Who</span><span>Task</span><span>Client</span><span>Status</span></div>
        {rows.map((r) => (
          <div key={r.key} className={`imp-row${r.on ? "" : " off"}`} role="listitem">
            <input type="checkbox" checked={r.on} aria-label={`Add "${r.text}"`} onChange={(e) => set(r.key, { on: e.target.checked })} />
            <select className={`cell${r.on && !r.person_id ? " bad" : ""}`} value={r.person_id ?? ""} aria-label="Who" onChange={(e) => set(r.key, { person_id: e.target.value || null })}>
              <option value="">{r.personName ? `${r.personName}? Pick…` : "Pick a person"}</option>
              {board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className="cell" value={r.text} maxLength={280} aria-label="Task" onChange={(e) => set(r.key, { text: e.target.value })} />
            <select className="cell" value={r.client_id ?? ""} aria-label="Client" onChange={(e) => set(r.key, { client_id: e.target.value || null })}>
              <option value="">No client</option>
              {board.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="cell" value={r.status} aria-label="Status" onChange={(e) => set(r.key, { status: e.target.value as TaskStatus })}>
              {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
            </select>
            {isDup(r) && <small className="imp-note">Already added for this day</small>}
          </div>
        ))}
      </div>
      {err && <p className="formerr" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn pri" disabled={busy || !chosen.length} onClick={save}>{busy ? "Adding…" : `Add ${plural(chosen.length, "task")}`}</button>
      </div>
    </div>
  );
}

/** Upload (or paste) the weekly tracker, check what moved, then apply it. */
export function TrackerForm({ board, actions, onDone, onBack }: { board: Board; actions: RadarActions; onDone: Done; onBack: () => void }) {
  const [paste, setPaste] = useState("");
  const [read, setRead] = useState<TrackerRead | null>(null);
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [clients, setClients] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = (text: string) => {
    try {
      const r = readTracker(text, { clients: board.clients, people: board.people, features: board.features });
      setRead(r);
      setOn(Object.fromEntries(r.rows.map((x) => [x.key, !!x.status && !x.done])));
      setClients(Object.fromEntries(r.rows.map((x) => [x.key, x.client_id])));
      setErr(r.rows.length ? null : `Nothing moved between ${r.prevWeek} and ${r.week}.`);
    } catch (e) {
      setRead(null);
      setErr(e instanceof Error ? e.message : "Couldn't read that sheet.");
    }
  };
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    f.text().then(load, () => setErr("Couldn't open that file."));
  };

  if (!read || !read.rows.length) {
    return (
      <div className="form">
        <button type="button" className="back" onClick={onBack}>← All update types</button>
        <div className="field">
          <label htmlFor="t-file">Tracker CSV</label>
          <div className="filepick">
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Icon name="plus" />Choose CSV file</button>
            <span className="muted">{fileName || "In Google Sheets: File → Download → CSV"}</span>
            <input ref={fileRef} id="t-file" type="file" accept=".csv,text/csv,text/plain" hidden onChange={onFile} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="t-paste">Or paste the sheet</label>
          <textarea className="in" id="t-paste" style={{ height: 140 }} value={paste} onChange={(e) => setPaste(e.target.value)}
            placeholder="Select all cells in the sheet (including the header row), copy, and paste here." />
        </div>
        <p className="note">Lineup compares the two latest Status columns and only updates what moved or is new that week. You&apos;ll see the list before anything changes.</p>
        {err && <p className="formerr" role="alert">{err}</p>}
        <div className="row"><button type="button" className="btn pri" disabled={!paste.trim()} onClick={() => load(paste)}>Read pasted sheet</button></div>
      </div>
    );
  }

  const rows = read.rows;
  const chosen = rows.filter((r) => on[r.key] && r.status);
  const moved = rows.filter((r) => r.prevText).length;
  const apply = async () => {
    setBusy(true); setErr(null);
    try {
      await actions.importTracker(chosen.map((r) => ({ ...r, client_id: clients[r.key] ?? null })), read.movedOn);
      onDone(`${plural(chosen.length, "feature")} updated from the ${read.week} tracker`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't apply the tracker. Try again.");
    } finally { setBusy(false); }
  };

  return (
    <div className="form">
      <button type="button" className="back" onClick={() => { setRead(null); setFileName(""); }}>← Choose another file</button>
      <p className="imp-sum">
        <b>{read.week}</b> compared with {read.prevWeek}: <b>{moved} moved</b>, <b>{rows.length - moved} new</b>, {read.unchanged} unchanged (skipped)
      </p>
      <div className="imp-list" role="list">
        <div className="imp-row ftrk imp-head" aria-hidden="true"><span /><span>Feature</span><span>Moved</span><span>Client</span></div>
        {rows.map((r) => (
          <div key={r.key} className={`imp-row ftrk${on[r.key] ? "" : " off"}`} role="listitem">
            <input type="checkbox" checked={!!on[r.key]} disabled={!r.status} aria-label={`Update ${r.name}`} onChange={(e) => setOn((o) => ({ ...o, [r.key]: e.target.checked }))} />
            <span className="imp-name">
              <b>{r.name}</b>
              <small>
                {r.existingId ? "On the board" : "New feature"}
                {r.devIds.length > 0 && ` · ${r.devIds.map((id) => board.people.find((p) => p.id === id)?.name).join(", ")}`}
                {r.unknownDevs.length > 0 && ` · ${r.unknownDevs.join(", ")} (not in People)`}
                {r.done && " · already imported"}
              </small>
            </span>
            <span className="imp-move">
              {r.prev_status ? <s>{STATUS_LABEL[r.prev_status]}</s> : r.prevText ? <s>{r.prevText}</s> : <em>New</em>}
              <span aria-hidden="true">→</span>
              {r.status ? <Tag tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Tag> : <span className="formerr">Unknown status “{r.statusText}”</span>}
            </span>
            <select className="cell" value={clients[r.key] ?? ""} aria-label={`Client for ${r.name}`} onChange={(e) => setClients((c) => ({ ...c, [r.key]: e.target.value || null }))}>
              <option value="">{r.clientText && !/^general$/i.test(r.clientText) ? `${r.clientText}? Pick…` : "No client"}</option>
              {board.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        ))}
      </div>
      {err && <p className="formerr" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn pri" disabled={busy || !chosen.length} onClick={apply}>{busy ? "Updating…" : `Update ${plural(chosen.length, "feature")}`}</button>
      </div>
    </div>
  );
}
