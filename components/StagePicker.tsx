import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { PRODUCTS, RUNNING_STAGES, type ClientView, type Product, type Stage, type Thread, type ThreadStage } from "@/lib/types";
import { PRODUCT_LABEL, PRODUCT_SHORT, STAGE_LABEL, localDate } from "@/lib/format";
import { T_COLOR, T_LABEL, isDone, liveT, threadLabel } from "@/lib/threads";
import { Icon, useCanEdit } from "./ui";

/** One row of the picker: a running stage with its dates, and who it is for: a product (`product`, with `name` its label),
 * a label of its own (`name`, e.g. HRMS), or neither for the whole client. `id` once it is saved as a thread. */
export type StageEntry = { key: string; id?: string; stage: ThreadStage; product: Product | null; name: string; start: string; end: string };
export type SaveStages = (c: ClientView, entries: StageEntry[], idle: Stage) => Promise<boolean>;

const tint = (c: string) => ({ ["--c" as string]: c }) as CSSProperties;
let seq = 0;
const key = () => `e${++seq}`;

/** A label typed before products could be picked ("Appraisal", "moderation") read as that product. */
const productNamed = (name: string) => PRODUCTS.find((p) => [PRODUCT_LABEL[p], PRODUCT_SHORT[p]].some((l) => l.toLowerCase() === name.trim().toLowerCase())) ?? null;

/** Who a stage is for, as the picker compares them: the product, else its own label, else "" for the whole client. */
const forOf = (e: { product: Product | null; name: string }) => e.product ?? e.name.trim().toLowerCase();

/** A stage twice at one client: the same stage for the same product or label, or once for the whole client and once for a
 * product or label. Returns the sentence to show under that stage, or "". */
export function clashOf(entries: StageEntry[], s: ThreadStage): string {
  const mine = entries.filter((e) => e.stage === s);
  const fors = mine.map(forOf);
  if (new Set(fors).size < fors.length) return `${STAGE_LABEL[s as Stage]} is there twice for the same thing. Remove one or change who it is for.`;
  if (fors.includes("") && fors.length > 1) return `One ${STAGE_LABEL[s as Stage]} is for the whole client and another for something in it. Pick who each one is for.`;
  return "";
}

/** The Client list chip for each stage: one per stage, with the products or labels it runs for ("Cycle live · Moderation, Appraisal"). */
export function stageChips(threads: Thread[]): { key: string; stage: ThreadStage; text: string }[] {
  const chips = new Map<string, { key: string; stage: ThreadStage; parts: string[] }>();
  for (const t of threads) {
    const k = t.stage === "other" ? `other:${t.id}` : t.stage;
    const chip = chips.get(k) ?? { key: k, stage: t.stage, parts: [] };
    const part = t.stage === "other" ? "" : t.product ? PRODUCT_SHORT[t.product] : t.name.trim();
    if (part && !chip.parts.includes(part)) chip.parts.push(part);
    chips.set(k, chip);
    if (t.stage === "other") chip.parts = [t.name || "Something else"];
  }
  return [...chips.values()].map((c) => ({ key: c.key, stage: c.stage, text: c.stage === "other" ? c.parts[0] : `${STAGE_LABEL[c.stage]}${c.parts.length ? ` · ${c.parts.join(", ")}` : ""}` }));
}
const order = (s: ThreadStage) => (s === "other" ? 99 : RUNNING_STAGES.indexOf(s as (typeof RUNNING_STAGES)[number]));

/** The Client list's Stages cell: a chip per stage running, no dates (those are entered in the picker and shown on the
 * client page's timeline); editors click it to pick several. */
export function StageCell({ c, onSave, button }: { c: ClientView; onSave: SaveStages; button?: boolean }) {
  const canEdit = useCanEdit();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const running = c.threads.filter((t) => !isDone(t)).sort((a, b) => order(a.stage) - order(b.stage) || a.started_on.localeCompare(b.started_on));
  const body = (
    <>
      {stageChips(running).map((x) => <span key={x.key} className="sc-chip" style={tint(T_COLOR[x.stage])}>{x.text}</span>)}
      {!running.length && <span className="sc-chip quiet">{c.stage === "unsorted" ? "Not placed yet" : STAGE_LABEL[c.stage]}</span>}
      <span className="sr">{`Stages running at ${c.name}: ${running.length ? running.map(threadLabel).join(", ") : "none"}`}</span>
    </>
  );
  if (button) {
    return (
      <>
        <button ref={anchor} type="button" className="btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>Edit stages</button>
        {open && anchor.current && <Picker c={c} anchor={anchor.current} onClose={() => setOpen(false)} onSave={onSave} />}
      </>
    );
  }
  return (
    <div className="sc" data-headline={STAGE_LABEL[c.stage]}>
      {canEdit
        ? <button ref={anchor} type="button" className="sc-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>{body}</button>
        : <div className="sc-btn">{body}</div>}
      {open && anchor.current && <Picker c={c} anchor={anchor.current} onClose={() => setOpen(false)} onSave={onSave} />}
    </div>
  );
}

function Picker({ c, anchor, onClose, onSave }: { c: ClientView; anchor: HTMLElement; onClose: () => void; onSave: SaveStages }) {
  const today = localDate(0);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({ visibility: "hidden" });
  const [entries, setEntries] = useState<StageEntry[]>(() => {
    const open = c.threads.filter((t) => !isDone(t)).map((t) => {
      const product = t.product ?? (t.stage === "other" ? null : productNamed(t.name));
      return { key: key(), id: t.id, stage: t.stage, product, name: product && !t.product ? PRODUCT_LABEL[product] : t.name, start: t.started_on, end: t.go_live ?? "" };
    });
    // A client from before stages had dates: start from its one stage.
    if (!open.length && (RUNNING_STAGES as readonly string[]).includes(c.stage))
      return [{ key: key(), stage: c.stage, product: null, name: "", start: "", end: liveT(c.stage) ? "" : c.go_live ?? "" }];
    return open;
  });
  const [idle, setIdle] = useState<Stage>(c.stage === "unsorted" ? "unsorted" : "cycle_closed");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [own, setOwn] = useState<Set<string>>(() => new Set()); // rows switched to "Something else" before a label is typed

  // Always just below the cell, in the page (it scrolls with it, and the page grows if the list runs past the end).
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const w = Math.min(540, window.innerWidth - 24);
      const left = Math.max(12, Math.min(r.left - 8, window.innerWidth - w - 12)) + window.scrollX;
      setPos({ top: r.bottom + window.scrollY + 8, left, width: w });
    };
    place();
    // Scroll just enough to show it, but never push the cell under the sticky header.
    requestAnimationFrame(() => {
      const b = box.current?.getBoundingClientRect();
      if (b && b.bottom > window.innerHeight) window.scrollBy({ top: Math.min(b.bottom - window.innerHeight + 16, anchor.getBoundingClientRect().top - 84) });
    });
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor]);
  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>("input")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); anchor.focus(); } };
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(); };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey, true); document.removeEventListener("mousedown", onDown); };
  }, [anchor, onClose]);

  const set = (k: string, patch: Partial<StageEntry>) => setEntries((es) => es.map((e) => (e.key === k ? { ...e, ...patch } : e)));
  const toggle = (s: ThreadStage, on: boolean) => setEntries((es) => (on ? es.filter((e) => e.stage !== s) : [...es, { key: key(), stage: s, product: null, name: "", start: today, end: "" }]));
  const add = (s: ThreadStage, name = "") => setEntries((es) => [...es, { key: key(), stage: s, product: null, name, start: today, end: "" }]);
  const bad = entries.filter((e) => (e.start && e.end && e.end < e.start) || (e.stage === "other" && !e.name.trim()) || (e.stage !== "other" && clashOf(entries, e.stage)));
  const setFor = (e: StageEntry, v: string) => {
    setOwn((o) => { const n = new Set(o); if (v === "own") n.add(e.key); else n.delete(e.key); return n; });
    set(e.key, v === "own" ? { product: null, name: "" } : v ? { product: v as Product, name: PRODUCT_LABEL[v as Product] } : { product: null, name: "" });
  };
  const late = entries.filter((e) => e.end && e.end < today && !liveT(e.stage)).length;
  // What Save will do, in words, before it does it.
  const was = c.threads.filter((t) => !isDone(t));
  const gone = was.filter((t) => !entries.some((e) => e.id === t.id));
  const change = [
    entries.filter((e) => !e.id).length ? `adds ${entries.filter((e) => !e.id).map(threadLabel).join(", ")}` : "",
    gone.filter((t) => t.started_on < today).length ? `finishes ${gone.filter((t) => t.started_on < today).map(threadLabel).join(", ")}` : "",
    gone.filter((t) => t.started_on >= today).length ? `removes ${gone.filter((t) => t.started_on >= today).map(threadLabel).join(", ")}` : "",
  ].filter(Boolean).join(" · ");
  const save = async () => {
    setBusy(true);
    if (await onSave(c, entries.map((e) => ({ ...e, name: e.name.trim(), start: e.start || today })), idle)) onClose();
    else setBusy(false);
  };

  const fields = (e: StageEntry, removable: boolean) => (
    <div key={e.key} className="sp-fields">
      {e.stage === "other" && (
        <label className="sp-f sp-name"><span>What</span>
          <input className="in" value={e.name} maxLength={80} onChange={(ev) => set(e.key, { name: ev.target.value })} placeholder="e.g. Bonus letters" /></label>
      )}
      <label className="sp-f"><span>Start</span><input className="in" type="date" value={e.start} onChange={(ev) => set(e.key, { start: ev.target.value })} aria-label={`${T_LABEL[e.stage]} start`} /></label>
      <label className="sp-f"><span>End</span><input className="in" type="date" value={e.end} onChange={(ev) => set(e.key, { end: ev.target.value })} aria-label={`${T_LABEL[e.stage]} end`} /></label>
      {e.stage !== "other" && (() => {
        const which = e.product ?? (e.name || own.has(e.key) ? "own" : "");
        return (
          <div className="sp-f sp-name"><span>For</span>
            <div className="sp-for">
              <select className="in" value={which} onChange={(ev) => setFor(e, ev.target.value)} aria-label={`${T_LABEL[e.stage]} is for`}>
                <option value="">Whole client</option>
                {PRODUCTS.map((p) => <option key={p} value={p}>{PRODUCT_LABEL[p]}</option>)}
                <option value="own">Something else…</option>
              </select>
              {which === "own" && <input className="in" value={e.name} maxLength={80} autoFocus onChange={(ev) => set(e.key, { name: ev.target.value })} placeholder="e.g. HRMS" aria-label={`${T_LABEL[e.stage]} is for what`} />}
            </div>
          </div>
        );
      })()}
      {removable && <button type="button" className="sp-x" aria-label={`Remove ${e.name || T_LABEL[e.stage]}`} onClick={() => setEntries((es) => es.filter((x) => x.key !== e.key))}><Icon name="x" /></button>}
      {e.start && e.end && e.end < e.start && <p className="sp-err">The end is before the start.</p>}
    </div>
  );

  return createPortal(
    <div ref={box} className="stage-pick" role="dialog" aria-label={`Stages running at ${c.name}`} style={pos}>
      <div className="sp-h">
        <b>Stages running at {c.name}</b>
        <p>Tick everything happening at the same time. Each one shows on the client&apos;s page with these dates.</p>
      </div>
      <div className="sp-b">
        {RUNNING_STAGES.map((s) => {
          const mine = entries.filter((e) => e.stage === s);
          const on = mine.length > 0;
          const lateHere = mine.some((e) => e.end && e.end < today && !liveT(s));
          return (
            <div key={s} className={`sp-row${on ? " on" : ""}`}>
              <label className="sp-tick">
                <input type="checkbox" checked={on} onChange={() => toggle(s, on)} />
                <i style={tint(T_COLOR[s])} />
                <span>{STAGE_LABEL[s]}</span>
                {lateHere && <b className="late">late</b>}
              </label>
              {mine.map((e) => fields(e, mine.length > 1))}
              {clashOf(entries, s) && <p className="sp-err sp-clash">{clashOf(entries, s)}</p>}
              {on && <button type="button" className="sp-more" onClick={() => add(s)}>+ Another {STAGE_LABEL[s]}</button>}
            </div>
          );
        })}
        {entries.filter((e) => e.stage === "other").map((e) => (
          <div key={e.key} className="sp-row on">
            <div className="sp-tick"><i style={tint(T_COLOR.other)} /><span>{e.name || "Something else"}</span></div>
            {fields(e, true)}
          </div>
        ))}
        <form className="sp-add" onSubmit={(ev) => { ev.preventDefault(); if (draft.trim()) { add("other", draft.trim()); setDraft(""); } }}>
          <input className="in" value={draft} maxLength={80} onChange={(ev) => setDraft(ev.target.value)} placeholder="Something else, e.g. Bonus letters" aria-label="Something else" />
          <button type="submit" className="btn" disabled={!draft.trim()}>Add</button>
        </form>
        {!entries.length && (
          <label className="sp-idle">Nothing running. Show {c.name} as
            <select className="in" value={idle} onChange={(ev) => setIdle(ev.target.value as Stage)}>
              <option value="cycle_closed">Cycle closed</option>
              <option value="unsorted">Not placed yet</option>
            </select>
          </label>
        )}
      </div>
      <div className="sp-f-bar">
        <span>{change ? `Save ${change}` : `${entries.length} running${late ? ` · ${late} late` : ""}`}</span>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn pri" disabled={busy || bad.length > 0} onClick={save}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>,
    document.body,
  );
}
