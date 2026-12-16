import { useState, type ReactNode } from "react";
import type React from "react";
import type { Board, Role } from "@/lib/types";
import { FEATURE_STATUSES, STAGES } from "@/lib/types";
import {
  HEALTH_LABEL, HEALTH_TONE, ROLE_LABEL, STAGE_LABEL, STAGE_TONE, STATUS_LABEL, STATUS_TONE, TONE_COLOR,
  daysFromToday, logoSrc, parseDate, shortDate,
} from "@/lib/format";
import { Avatar, Avatars, Icon, Logo, Square, Tag } from "./ui";
import type { Opener } from "./Radar";

type Match = (...xs: unknown[]) => boolean;
export type Mover = (kind: "client" | "feature", id: string, to: string) => void;

/** A small "Move to" menu on each card; works with touch and keyboard, where dragging doesn't. */
function MoveTo<T extends string>({ value, options, labels, name, onChange }: {
  value: T; options: readonly T[]; labels: Record<T, string>; name: string; onChange: (v: T) => void;
}) {
  return (
    <label className="move">
      <span>Move to</span>
      <select value={value} aria-label={`Move ${name} to`} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o} value={o}>{labels[o]}</option>)}
      </select>
    </label>
  );
}

/** Drag state shared by a board: which card is moving and which column it is over. */
function useDrag() {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const column = (key: string, onDrop: (id: string) => void) => ({
    className: `col${over === key ? " drop" : ""}`,
    onDragOver: (e: React.DragEvent) => {
      if (!dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== key) setOver(key);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === key ? null : o));
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = dragId;
      setDragId(null);
      setOver(null);
      if (id) onDrop(id);
    },
  });
  const card = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/plain", id);
      e.dataTransfer.effectAllowed = "move";
      setDragId(id);
    },
    onDragEnd: () => {
      setDragId(null);
      setOver(null);
    },
  });
  return { dragId, column, card };
}

function PageHead({ label, title, sub, children }: { label: string; title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="phd">
      <div><span className="lbl">{label}</span><h2>{title}</h2></div>
      <div><p>{sub}</p><div className="acts">{children}</div></div>
    </div>
  );
}

function Search({ q, onSearch, label }: { q: string; onSearch: (v: string) => void; label: string }) {
  return (
    <label className="search">
      <Icon name="search" />
      <input className="in" type="search" placeholder={label} aria-label={label} value={q} onChange={(e) => onSearch(e.target.value)} />
    </label>
  );
}

export function Clients({ board, q, match, open, onSearch, onMove }: { board: Board; q: string; match: Match; open: Opener; onSearch: (v: string) => void; onMove: Mover }) {
  const drag = useDrag();
  const list = board.clients.filter((c) => match(c.name, c.team.map((p) => p.name), c.latest_update, STAGE_LABEL[c.stage]));
  const cols = (["unsorted", "onboarding", "implementation", "uat", "live", "paused", "churned"] as const).filter(
    (s) => !["paused", "churned"].includes(s) || list.some((c) => c.stage === s),
  );
  return (
    <>
      <PageHead label="Pipeline" title="Clients."
        sub={`${board.clients.filter((c) => c.stage === "unsorted").length} to sort, ${board.clients.filter((c) => c.stage === "live").length} live, ${board.clients.filter((c) => ["onboarding", "implementation", "uat"].includes(c.stage)).length} in progress, ${board.clients.filter((c) => c.health === "risk").length} at risk`}>
        <Search q={q} onSearch={onSearch} label="Search clients" />
        <button type="button" className="btn pri addbtn" onClick={() => open("client", null)}><Icon name="plus" />Add client</button>
      </PageHead>
      {board.clients.length === 0 ? (
        <div className="empty-state"><h3>No clients yet</h3><p>Add the first client to start the pipeline.</p>
          <button type="button" className="btn pri" onClick={() => open("client", null)}>Add client</button></div>
      ) : (
        <div className="board" style={{ ["--n" as string]: cols.length, ["--gap" as string]: cols.length > 5 ? "12px" : "16px" }}>
          {cols.map((s) => {
            const cs = list.filter((c) => c.stage === s).sort((a, b) => (parseDate(a.go_live) ?? 9e15) - (parseDate(b.go_live) ?? 9e15));
            return (
              <div key={s} {...drag.column(s, (id) => { if (board.clients.find((c) => c.id === id)?.stage !== s) onMove("client", id, s); })}>
                <div className="colh" style={{ ["--c" as string]: TONE_COLOR[STAGE_TONE[s]] }}>
                  <h3>{STAGE_LABEL[s]}</h3><span className="cnt">{cs.length}</span>
                </div>
                {cs.length === 0 && <div className="empty">{s === "unsorted" ? "All clients are sorted" : `No clients in ${STAGE_LABEL[s].toLowerCase()}`}</div>}
                {cs.map((c) => {
                  const d = daysFromToday(c.go_live);
                  const open_ = c.features.filter((f) => f.status !== "shipped").length;
                  return (
                    <div key={c.id} className={`card tile${drag.dragId === c.id ? " dragging" : ""}`} {...drag.card(c.id)}>
                      <button type="button" className="open" onClick={() => open("client", c.id)}>
                      <div className="t">
                        <Logo name={c.name} src={logoSrc(c)} /><b>{c.name}</b>
                        {c.health !== "good" && <Tag tone={HEALTH_TONE[c.health]}>{HEALTH_LABEL[c.health]}</Tag>}
                      </div>
                      <p>{c.latest_update || "No update yet"}</p>
                      <div className="ft">
                        <span className="meta"><Icon name="cal" />
                          <span className="mt">
                            {c.go_live ? <><b>{shortDate(c.go_live)}</b>{s !== "live" && d != null && d >= 0 ? ` · ${d}d` : ""}</> : "No date"}
                            {open_ ? ` · ${open_} in flight` : ""}
                          </span>
                        </span>
                        <Avatars names={c.team.map((p) => p.name)} max={3} />
                      </div>
                      </button>
                      <MoveTo value={c.stage} options={STAGES} labels={STAGE_LABEL} name={c.name} onChange={(to) => onMove("client", c.id, to)} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

const GROUPS: { key: string; label: string; roles: Role[] | null }[] = [
  { key: "all", label: "All", roles: null },
  { key: "product", label: "Product", roles: ["product"] },
  { key: "tech", label: "Engineering", roles: ["tech"] },
  { key: "cs", label: "Client success", roles: ["cs", "sales"] },
  { key: "other", label: "Other", roles: ["leadership", "other"] },
];

export function People({ board, q, match, open, onSearch }: { board: Board; q: string; match: Match; open: Opener; onSearch: (v: string) => void }) {
  const [group, setGroup] = useState("all");
  const roles = GROUPS.find((g) => g.key === group)?.roles ?? null;
  const list = board.people.filter(
    (p) => (!roles || roles.includes(p.role)) && match(p.name, p.title, p.focus, p.clients.map((c) => c.name), p.features.map((f) => f.name)),
  );
  return (
    <>
      <PageHead label="Team" title="People."
        sub={`${board.people.filter((p) => p.status !== "ooo").length} active, ${board.people.filter((p) => p.status === "blocked").length} blocked, ${board.people.filter((p) => p.status === "ooo").length} away`}>
        <Search q={q} onSearch={onSearch} label="Search people" />
        <button type="button" className="btn pri addbtn" onClick={() => open("person", null)}><Icon name="plus" />Add person</button>
      </PageHead>
      <div className="row" style={{ marginBottom: 24 }}>
        <div className="seg" role="group" aria-label="Team">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" aria-pressed={g.key === group} onClick={() => setGroup(g.key)}>
              {g.label}<em>{g.roles ? board.people.filter((p) => g.roles!.includes(p.role)).length : board.people.length}</em>
            </button>
          ))}
        </div>
      </div>
      <div className="card ptbl">
        <div className="pr th"><span>Name</span><span className="c-role">Team</span><span>Clients</span><span>Building</span><span>Status</span></div>
        {list.length === 0 && <div className="cb"><div className="empty">{q ? "Nobody matches your search." : "Nobody here yet."}</div></div>}
        {list.map((p) => {
          const building = p.features.filter((f) => f.status !== "shipped");
          return (
            <button key={p.id} type="button" className="pr" onClick={() => open("person", p.id)}>
              <span className="nm"><Avatar name={p.name} size="md" />
                <span><b title={p.name}>{p.name}</b><small>{p.title || ROLE_LABEL[p.role]}{p.focus ? ` · ${p.focus}` : ""}</small></span>
              </span>
              <span className="c-role"><Tag tone={0}>{ROLE_LABEL[p.role]}</Tag></span>
              <span className="c-cl lab" data-l="Clients">
                <span className="tags">
                  {p.clients.length ? p.clients.map((c) => <span key={c.id} className="tg"><Square /><span>{c.name}</span></span>) : <span className="muted">—</span>}
                </span>
              </span>
              <span className="c-fe lab" data-l="Building">
                <span className="tags">
                  {building.length ? building.map((f) => <span key={f.id} className="tg"><span>{f.name}</span></span>) : <span className="muted">{p.focus || "—"}</span>}
                </span>
              </span>
              <span className="c-st">
                {p.status === "blocked" ? <Tag tone={5}>Blocked</Tag> : p.status === "ooo" ? <Tag tone={1}>Away</Tag> : <Tag tone={0}>Active</Tag>}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

export function Features({ board, q, match, open, onSearch, onMove }: { board: Board; q: string; match: Match; open: Opener; onSearch: (v: string) => void; onMove: Mover }) {
  const drag = useDrag();
  const list = board.features.filter((f) => match(f.name, f.client?.name, f.owners.map((o) => o.name), f.latest_update));
  const count = (s: string) => board.features.filter((f) => f.status === s).length;
  return (
    <>
      <PageHead label="Delivery" title="Features."
        sub={`${count("building")} building, ${count("review")} in review, ${count("blocked")} blocked, ${count("shipped")} shipped`}>
        <Search q={q} onSearch={onSearch} label="Search features" />
        <button type="button" className="btn pri addbtn" onClick={() => open("feature", null)}><Icon name="plus" />Add feature</button>
      </PageHead>
      <div className="board" style={{ ["--n" as string]: 5 }}>
        {(["planned", "building", "review", "blocked", "shipped"] as const).map((s) => {
          const fs = list.filter((f) => f.status === s);
          return (
            <div key={s} {...drag.column(s, (id) => { if (board.features.find((f) => f.id === id)?.status !== s) onMove("feature", id, s); })}>
              <div className="colh" style={{ ["--c" as string]: TONE_COLOR[STATUS_TONE[s]] }}>
                <h3>{STATUS_LABEL[s]}</h3><span className="cnt">{fs.length}</span>
              </div>
              {fs.length === 0 && <div className="empty">Nothing {s === "review" ? "in review" : s} right now</div>}
              {fs.map((f) => (
                <div key={f.id} className={`card tile${drag.dragId === f.id ? " dragging" : ""}`} {...drag.card(f.id)}>
                  <button type="button" className="open" onClick={() => open("feature", f.id)}>
                  <div className="t"><b>{f.name}</b></div>
                  {f.client && <span className="ctag"><Square /><span>{f.client.name}</span></span>}
                  {f.latest_update && <p>{f.latest_update}</p>}
                  <div className="ft">
                    <span className="meta"><Icon name="cal" />
                      <span className="mt">
                        {s === "shipped" ? (f.shipped_at ? <>Shipped <b>{shortDate(f.shipped_at)}</b></> : "Shipped") : f.eta ? <b>{shortDate(f.eta)}</b> : "No ETA"}
                      </span>
                    </span>
                    <Avatars names={f.owners.map((o) => o.name)} max={3} />
                  </div>
                  </button>
                  <MoveTo value={f.status} options={FEATURE_STATUSES} labels={STATUS_LABEL} name={f.name} onChange={(to) => onMove("feature", f.id, to)} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {board.features.length === 0 && <p className="note">No features yet. Add one to start the board.</p>}
    </>
  );
}
