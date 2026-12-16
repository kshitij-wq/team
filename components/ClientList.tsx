import { useEffect, useState, type KeyboardEvent } from "react";
import type { Board, ClientView, Health, Stage } from "@/lib/types";
import { HEALTHS, STAGES } from "@/lib/types";
import { HEALTH_LABEL, STAGE_LABEL, STAGE_TONE, TONE_COLOR } from "@/lib/format";
import type { ClientPatch } from "@/lib/store";
import { Avatars, Icon, Logo } from "./ui";
import type { Opener } from "./Radar";

type Saver = (id: string, patch: ClientPatch) => void;

/** A text or date field that saves when you leave it or press Enter, only if it changed. */
function SaveOnBlur({ value, onSave, type = "text", label, placeholder, maxLength }: {
  value: string; onSave: (v: string) => void; type?: "text" | "date"; label: string; placeholder?: string; maxLength?: number;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);
  const commit = () => {
    if (draft.trim() !== value) onSave(draft.trim());
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
    if (e.key === "Escape") { setDraft(value); setTimeout(() => (e.target as HTMLInputElement).blur()); }
  };
  return (
    <input className="cell" type={type} value={draft} aria-label={label} placeholder={placeholder} maxLength={maxLength}
      onChange={(e) => setDraft(e.target.value)} onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); commit(); }} onKeyDown={onKey} />
  );
}

function Row({ c, board, save, open }: { c: ClientView; board: Board; save: Saver; open: Opener }) {
  return (
    <div className="lr">
      <button type="button" className="nm lr-name" onClick={() => open("client", c.id)} title="Open details">
        <Logo name={c.name} />
        <span><b title={c.name}>{c.name}</b><small>{c.team.length ? `${c.team.length} on the team` : "No team yet"}</small></span>
      </button>
      <label className="lab" data-l="Stage">
        <span className="stage-sel" style={{ ["--c" as string]: TONE_COLOR[STAGE_TONE[c.stage]] }}>
          <select className="cell" value={c.stage} aria-label={`Stage for ${c.name}`} onChange={(e) => save(c.id, { stage: e.target.value as Stage })}>
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
        </span>
      </label>
      <label className="lab" data-l="Health">
        <select className={`cell h-${c.health}`} value={c.health} aria-label={`Health for ${c.name}`} onChange={(e) => save(c.id, { health: e.target.value as Health })}>
          {HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}
        </select>
      </label>
      <label className="lab" data-l={c.stage === "live" ? "Went live" : "Go-live"}>
        <SaveOnBlur type="date" value={c.go_live ?? ""} label={`Go-live date for ${c.name}`} onSave={(v) => save(c.id, { go_live: v || null })} />
      </label>
      <label className="lab" data-l="Product owner">
        <select className="cell" value={c.product_owner_id ?? ""} aria-label={`Product owner for ${c.name}`}
          onChange={(e) => save(c.id, { product_owner_id: e.target.value || null })}>
          <option value="">No one yet</option>
          {board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="lab lr-update" data-l="Latest update">
        <SaveOnBlur value={c.latest_update} label={`Latest update for ${c.name}`} placeholder="Add an update" maxLength={500}
          onSave={(v) => save(c.id, { latest_update: v })} />
      </label>
      <button type="button" className="lr-team" onClick={() => open("client", c.id)} aria-label={`Edit team for ${c.name}`}>
        {c.team.length ? <Avatars names={c.team.map((p) => p.name)} max={3} /> : <span className="muted">Add team</span>}
      </button>
    </div>
  );
}

export function ClientList({ board, q, match, open, onSearch, save }: {
  board: Board; q: string; match: (...xs: unknown[]) => boolean; open: Opener; onSearch: (v: string) => void; save: Saver;
}) {
  const [stage, setStage] = useState<Stage | "all">("all");
  const list = board.clients
    .filter((c) => (stage === "all" || c.stage === stage) && match(c.name, c.latest_update, c.team.map((p) => p.name), STAGE_LABEL[c.stage]))
    .sort((a, b) => a.name.localeCompare(b.name));
  const filters: (Stage | "all")[] = ["all", ...STAGES.filter((s) => board.clients.some((c) => c.stage === s) || !["paused", "churned"].includes(s))];

  return (
    <>
      <div className="phd">
        <div><span className="lbl">Every client</span><h2>Client list.</h2></div>
        <div>
          <p>Change a stage, health, date, owner or update right in the row. It saves as you go, for everyone.</p>
          <div className="acts">
            <label className="search">
              <Icon name="search" />
              <input className="in" type="search" placeholder="Search clients" aria-label="Search clients" value={q} onChange={(e) => onSearch(e.target.value)} />
            </label>
            <button type="button" className="btn pri addbtn" onClick={() => open("client", null)}><Icon name="plus" />Add client</button>
          </div>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 24 }}>
        <div className="seg" role="group" aria-label="Filter by stage">
          {filters.map((s) => (
            <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)}>
              {s === "all" ? "All" : STAGE_LABEL[s]}
              <em>{s === "all" ? board.clients.length : board.clients.filter((c) => c.stage === s).length}</em>
            </button>
          ))}
        </div>
      </div>

      <div className="card ltbl">
        <div className="lr th">
          <span>Client</span><span>Stage</span><span>Health</span><span>Go-live</span><span>Product owner</span><span>Latest update</span><span>Team</span>
        </div>
        {list.length === 0 && <div className="cb"><div className="empty">{q ? "No clients match your search." : "No clients in this stage."}</div></div>}
        {list.map((c) => <Row key={c.id} c={c} board={board} save={save} open={open} />)}
      </div>
    </>
  );
}
