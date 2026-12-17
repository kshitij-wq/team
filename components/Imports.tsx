import { useRef, useState, type ChangeEvent } from "react";
import { STATUS_LABEL, plural } from "@/lib/format";
import type { RadarActions } from "@/lib/store";
import { readTracker, type TrackerRead } from "@/lib/tracker";
import { type Board } from "@/lib/types";
import { Icon, Tag } from "./ui";
import { STATUS_TONE } from "@/lib/format";

type Done = (msg: string) => void;

/** The ways to post: the weekly tracker or a note. */
export function PostChooser({ onPick }: { onPick: (kind: "tracker" | "update") => void }) {
  const options = [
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
