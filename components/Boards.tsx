import { useEffect, useState, type ReactNode } from "react";
import type React from "react";
import type { Board, Role, TaskPatch, TaskStatus } from "@/lib/types";
import { FEATURE_GROUPS, FEATURE_STATUSES, STAGES, TASK_STATUSES, featureGroup } from "@/lib/types";
import {
  GROUP_TONE, HEALTH_LABEL, HEALTH_TONE, ROLE_LABEL, STAGE_LABEL, STAGE_TONE, STATUS_LABEL, STATUS_TONE, TASK_STATUS_LABEL, TONE_COLOR,
  daysFromToday, localDate, logoSrc, longDate, parseDate, plural, shortDate, weekday,
} from "@/lib/format";
import { groupTasks } from "@/lib/timeline";
import { Avatar, Avatars, ClientMark, Icon, Logo, PersonName, Square, Tag, usePersonStyle } from "./ui";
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
                  const open_ = c.features.filter((f) => f.status !== "merged_prod").length;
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

/** The teams on the People page, and the role a person added from each one starts with. */
const GROUPS: { key: string; label: string; roles: Role[] | null; role?: Role }[] = [
  { key: "all", label: "All", roles: null },
  { key: "product", label: "Product / Implementation", roles: ["product"], role: "product" },
  { key: "tech", label: "Engineering", roles: ["tech"], role: "tech" },
  { key: "cs", label: "Customer success", roles: ["cs", "sales"], role: "cs" },
  { key: "other", label: "Other", roles: ["leadership", "other"], role: "other" },
];

type DatePreset = "today" | "yesterday" | "7d" | "30d" | "month" | "all" | "custom";
const DATE_PRESETS: [DatePreset, string][] = [
  ["today", "Today"], ["yesterday", "Yesterday"], ["7d", "Last 7 days"], ["30d", "Last 30 days"],
  ["month", "This month"], ["all", "All dates"], ["custom", "Pick dates…"],
];

/** The first and last day a date filter covers; null means open-ended. */
function dateRange(preset: DatePreset, from: string, to: string): [string | null, string | null] {
  const today = localDate(0);
  switch (preset) {
    case "today": return [today, today];
    case "yesterday": return [localDate(-1), localDate(-1)];
    case "7d": return [localDate(-6), null];
    case "30d": return [localDate(-29), null];
    case "month": return [`${today.slice(0, 8)}01`, null];
    case "all": return [null, null];
    default: return [from || null, to || null];
  }
}

export type TaskSaver = (id: string, patch: TaskPatch) => void;

export function People({ board, q, match, open, onSearch, onTask, setTasksSince }: {
  board: Board; q: string; match: Match; open: Opener; onSearch: (v: string) => void; onTask: TaskSaver; setTasksSince: (day: string) => void;
}) {
  // A team first (All, Product, Engineering…), then either its members or its daily tasks.
  const [group, setGroup] = useState("all");
  const [tab, setTab] = useState<"members" | "tasks">("members");
  const [preset, setPreset] = useState<DatePreset>("7d");
  const [from, setFrom] = useState(localDate(-6));
  const [to, setTo] = useState(localDate(0));
  const [clientId, setClientId] = useState("");
  const [personId, setPersonId] = useState("");
  const [status, setStatus] = useState<"" | TaskStatus>("");
  const team = GROUPS.find((g) => g.key === group) ?? GROUPS[0];
  const roles = team.roles;
  const members = board.people.filter((p) => !roles || roles.includes(p.role));
  const inTeam = (t: { person: { role: Role } | null }) => !roles || (!!t.person && roles.includes(t.person.role));
  const teamName = team.key === "all" ? "the whole team" : `the ${team.label} team`;

  const [start, end] = dateRange(preset, from, to);
  useEffect(() => setTasksSince(start ?? "2000-01-01"), [start, setTasksSince]);

  const tasks = board.tasks.filter((t) => inTeam(t) &&
    (!start || t.day >= start) && (!end || t.day <= end) &&
    (!clientId || (clientId === "none" ? !t.client_id : t.client_id === clientId)) &&
    (!personId || t.person_id === personId) && (!status || t.status === status) &&
    match(t.text, t.person?.name, t.client?.name));
  const days = groupTasks(tasks);
  const filtered = preset !== "7d" || clientId || personId || status;
  const clear = () => { setPreset("7d"); setClientId(""); setPersonId(""); setStatus(""); onSearch(""); };

  const today = board.tasks.filter((t) => t.day === localDate(0) && inTeam(t));
  const list = members.filter((p) => match(p.name, p.title, p.focus, p.clients.map((c) => c.name), p.features.map((f) => f.name)));
  const pickTeam = (key: string) => {
    setGroup(key);
    // A name from another team would hide everything.
    const r = GROUPS.find((g) => g.key === key)?.roles;
    if (r && personId && !board.people.some((p) => p.id === personId && r.includes(p.role))) setPersonId("");
  };
  const clientsWithTasks = new Set(board.tasks.map((t) => t.client_id));
  const clientOptions = [...board.clients].sort((a, b) => Number(clientsWithTasks.has(b.id)) - Number(clientsWithTasks.has(a.id)) || a.name.localeCompare(b.name));

  return (
    <>
      <PageHead label="Team" title="People."
        sub={tab === "tasks"
          ? `${plural(today.length, "task")} today from ${plural(new Set(today.map((t) => t.person_id)).size, "person", "people")}, ${today.filter((t) => t.status === "blocked").length} blocked`
          : `${plural(members.length, "person", "people")} in ${teamName}`}>
        <Search q={q} onSearch={onSearch} label={tab === "tasks" ? "Search tasks" : "Search people"} />
        {tab === "tasks"
          ? <button type="button" className="btn pri addbtn" onClick={() => open("task", null, { day: end && end === start ? end : localDate(0), person_id: personId, client_id: clientId === "none" ? "" : clientId })}><Icon name="plus" />Add tasks</button>
          : <button type="button" className="btn pri addbtn" onClick={() => open("person", null, { role: team.role })}><Icon name="plus" />Add person</button>}
      </PageHead>

      <div className="ptabs">
        <div className="seg" role="group" aria-label="Team">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" aria-pressed={g.key === group} onClick={() => pickTeam(g.key)}>
              {g.label}<em>{g.roles ? board.people.filter((p) => g.roles!.includes(p.role)).length : board.people.length}</em>
            </button>
          ))}
        </div>
        <div className="psub">
          <span className="lbl">{team.key === "all" ? "Everyone" : team.label}</span>
          <div className="seg sm" role="group" aria-label={`Show for ${teamName}`}>
            <button type="button" aria-pressed={tab === "members"} onClick={() => setTab("members")}>Members<em>{members.length}</em></button>
            <button type="button" aria-pressed={tab === "tasks"} onClick={() => setTab("tasks")}>Daily tasks</button>
          </div>
        </div>
      </div>

      {tab === "tasks" && (
        <>
          <div className="filters" role="group" aria-label="Filter tasks">
            <label className="flt"><span>Date</span>
              <select value={preset} onChange={(e) => setPreset(e.target.value as DatePreset)}>
                {DATE_PRESETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            {preset === "custom" && (
              <span className="flt dates">
                <input type="date" aria-label="From" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
                <span aria-hidden="true">–</span>
                <input type="date" aria-label="To" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
              </span>
            )}
            <label className="flt"><span>Client</span>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">All clients</option>
                <option value="none">No client</option>
                {clientOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="flt"><span>Name</span>
              <select value={personId} onChange={(e) => setPersonId(e.target.value)}>
                <option value="">{team.key === "all" ? "Everyone" : `Everyone in ${team.label}`}</option>
                {members.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="flt"><span>Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as "" | TaskStatus)}>
                <option value="">Any</option>
                {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
              </select>
            </label>
            {(filtered || q) && <button type="button" className="clr" onClick={clear}>Clear filters</button>}
            <span className="fcount">{plural(tasks.length, "task")}</span>
          </div>

          {!board.tasksReady ? (
            <div className="empty-state">
              <h3>Daily tasks need one database step</h3>
              <p>Run <code>supabase/migrations/20261219000000_daily_tasks_timeline.sql</code> in the Supabase SQL editor, then reload this page.</p>
            </div>
          ) : days.length === 0 ? (
            <div className="empty-state">
              <h3>{filtered || q ? "No tasks match these filters" : members.length ? `No tasks from ${teamName} in the last 7 days` : `No one in ${teamName} yet`}</h3>
              <p>{filtered || q ? "Try another date, client or name." : members.length ? "Add what each person is working on, one task per line." : "Add people to this team first, then their daily tasks show here."}</p>
              {filtered || q
                ? <button type="button" className="btn" onClick={clear}>Clear filters</button>
                : members.length
                  ? <button type="button" className="btn pri" onClick={() => open("task", null)}>Add tasks</button>
                  : <button type="button" className="btn pri" onClick={() => open("person", null, { role: team.role })}>Add person</button>}
            </div>
          ) : (
            <div className="days">
              {days.map((d) => {
                const n = d.people.reduce((sum, p) => sum + p.length, 0);
                const cs = new Set(d.people.flat().map((t) => t.client_id).filter(Boolean)).size;
                return (
                  <section key={d.day} className="day" aria-label={longDate(d.day)}>
                    <div className="day-when">
                      <b>{longDate(d.day)}</b>
                      <small>{d.day === localDate(0) ? "Today" : d.day === localDate(-1) ? "Yesterday" : weekday(d.day)}</small>
                    </div>
                    <div className="day-rail" aria-hidden="true"><i /></div>
                    <div className="day-body">
                      <p className="day-sum">{plural(n, "task")} · {plural(d.people.length, "person", "people")}{cs ? ` · ${plural(cs, "client")}` : ""}</p>
                      {d.people.map((ts) => {
                        const p = ts[0].person;
                        return (
                          <div key={ts[0].person_id} className="card pcard">
                            <div className="pcard-h">
                              <Avatar name={p?.name ?? "?"} />
                              <PersonFilter name={p?.name ?? "Someone"} onClick={() => setPersonId(ts[0].person_id)} />
                              {p && <small>{p.title || ROLE_LABEL[p.role]}</small>}
                              <span className="cnt">{plural(ts.length, "task")}</span>
                              <button type="button" className="add" aria-label={`Add a task for ${p?.name} on ${longDate(d.day)}`}
                                onClick={() => open("task", null, { day: d.day, person_id: ts[0].person_id, client_id: "" })}><Icon name="plus" /></button>
                            </div>
                            <ul className="tks">
                              {ts.map((t) => (
                                <li key={t.id} className="tk">
                                  <select className={`tst s-${t.status}`} value={t.status} aria-label={`Status of ${t.text}`}
                                    onChange={(e) => onTask(t.id, { status: e.target.value as TaskStatus })}>
                                    {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
                                  </select>
                                  <button type="button" className="tx" onClick={() => open("task", t.id)}>{t.text}</button>
                                  {t.client
                                    ? <button type="button" className="tcl" onClick={() => setClientId(t.client_id ?? "")} title={`Only show ${t.client.name}`}>
                                        <Logo name={t.client.name} src={logoSrc(t.client)} /><span>{t.client.name}</span>
                                      </button>
                                    : <span className="tcl none">No client</span>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === "members" && (() => {
        // Clients are for product and customer success; Building is for engineering.
        const showClients = group !== "tech";
        const showBuilding = group === "all" || group === "tech";
        const cols = ["minmax(200px,1fr)", "230px", showClients && "minmax(0,1.3fr)", showBuilding && "minmax(0,1.6fr)"].filter(Boolean).join(" ");
        return (
          <div className="card ptbl" style={{ ["--cols" as string]: cols }}>
            <div className="pr th"><span>Name</span><span className="c-role">Team</span>{showClients && <span>Clients</span>}{showBuilding && <span>Building</span>}</div>
            {list.length === 0 && (
              <div className="cb"><div className="empty">
                {q ? "Nobody matches your search." : `No one in ${teamName} yet.`}
                {!q && <> <button type="button" className="clr" onClick={() => open("person", null, { role: team.role })}>Add person</button></>}
              </div></div>
            )}
            {list.map((p) => {
              const building = p.role === "tech" ? p.features.filter((f) => f.status !== "merged_prod") : [];
              return (
                <button key={p.id} type="button" className="pr" onClick={() => open("person", p.id)}>
                  <span className="nm"><Avatar name={p.name} size="md" />
                    <span><PersonName name={p.name} /></span>
                  </span>
                  <span className="c-role"><Tag tone={0}>{p.title || ROLE_LABEL[p.role]}</Tag></span>
                  {showClients && (
                    <span className="c-cl lab" data-l="Clients">
                      <span className="tags">
                        {p.clients.length ? <span className="cmarks">{p.clients.map((c) => <ClientMark key={c.id} name={c.name} src={logoSrc(c)} />)}</span> : <span className="muted">—</span>}
                      </span>
                    </span>
                  )}
                  {showBuilding && (
                    <span className="c-fe lab" data-l="Building">
                      <span className="tags">
                        {building.length ? building.map((f) => <span key={f.id} className="tg"><span>{f.name}</span></span>) : <span className="muted">{p.role === "tech" && p.focus ? p.focus : "—"}</span>}
                      </span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })()}
    </>
  );
}

/** A person's name in their colour; clicking it shows only their tasks. */
function PersonFilter({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className={`who${usePersonStyle(name) ? " pname" : ""}`} style={usePersonStyle(name)} onClick={onClick} title={`Only show ${name}`}>
      {name}
    </button>
  );
}

export function Features({ board, q, match, open, onSearch, onMove }: { board: Board; q: string; match: Match; open: Opener; onSearch: (v: string) => void; onMove: Mover }) {
  const drag = useDrag();
  const [movedOnly, setMovedOnly] = useState(false);
  // The latest week anything moved in, e.g. the 10 Dec tracker update.
  const lastMove = board.features.map((f) => f.moved_on ?? "").sort().pop() || null;
  const list = board.features.filter((f) =>
    (!movedOnly || (lastMove && f.moved_on === lastMove)) &&
    match(f.name, f.client?.name, f.owners.map((o) => o.name), f.productOwner?.name, f.latest_update, STATUS_LABEL[f.status]));
  const inGroup = (key: string) => board.features.filter((f) => featureGroup(f.status).key === key).length;
  const movedCount = lastMove ? board.features.filter((f) => f.moved_on === lastMove).length : 0;
  return (
    <>
      <PageHead label="Delivery" title="Features."
        sub={`${inGroup("build")} building, ${inGroup("demo")} on demo, ${inGroup("ready")} ready for prod, ${inGroup("prod")} on prod${lastMove ? `. ${movedCount} moved on ${shortDate(lastMove)}` : ""}`}>
        <Search q={q} onSearch={onSearch} label="Search features" />
        <button type="button" className="btn pri addbtn" onClick={() => open("feature", null)}><Icon name="plus" />Add feature</button>
      </PageHead>
      {lastMove && (
        <div className="ptabs">
          <div className="seg sm" role="group" aria-label="Show">
            <button type="button" aria-pressed={!movedOnly} onClick={() => setMovedOnly(false)}>All features<em>{board.features.length}</em></button>
            <button type="button" aria-pressed={movedOnly} onClick={() => setMovedOnly(true)}>Moved on {shortDate(lastMove)}<em>{movedCount}</em></button>
          </div>
        </div>
      )}
      <div className="board" style={{ ["--n" as string]: FEATURE_GROUPS.length, ["--gap" as string]: "12px" }}>
        {FEATURE_GROUPS.map((g) => {
          const fs = list.filter((f) => g.statuses.includes(f.status))
            .sort((x, y) => (y.moved_on ?? "").localeCompare(x.moved_on ?? "") || x.name.localeCompare(y.name));
          return (
            <div key={g.key} {...drag.column(g.key, (id) => { const f = board.features.find((x) => x.id === id); if (f && !g.statuses.includes(f.status)) onMove("feature", id, g.drop); })}>
              <div className="colh" style={{ ["--c" as string]: TONE_COLOR[GROUP_TONE[g.key]] }}>
                <h3>{g.label}</h3><span className="cnt">{fs.length}</span>
              </div>
              {fs.length === 0 && <div className="empty">Nothing here{movedOnly ? " this week" : ""}</div>}
              {fs.map((f) => {
                const moved = f.moved_on && f.moved_on === lastMove;
                return (
                  <div key={f.id} className={`card tile${drag.dragId === f.id ? " dragging" : ""}`} {...drag.card(f.id)}>
                    <button type="button" className="open" onClick={() => open("feature", f.id)}>
                      <div className="t"><b>{f.name}</b>{f.client && <ClientMark name={f.client.name} src={logoSrc(f.client)} />}</div>
                      <div className="fstat">
                        <Tag tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Tag>
                        {moved && (
                          <span className="fmove">
                            {f.prev_status && f.prev_status !== f.status
                              ? <>from <s>{STATUS_LABEL[f.prev_status]}</s></>
                              : <b>New this week</b>}
                            <small>{shortDate(f.moved_on)}</small>
                          </span>
                        )}
                      </div>
                      {f.latest_update && <p>{f.latest_update}</p>}
                      {f.productOwner || f.owners.length ? (
                        <dl className="fpeople">
                          <dt>Product</dt>
                          <dd>{f.productOwner ? <span className="who-line"><Avatar name={f.productOwner.name} bare /><PersonName name={f.productOwner.name} as="span" /></span> : <span className="muted">Not set</span>}</dd>
                          <dt>Devs</dt>
                          <dd>{f.owners.length ? <Avatars names={f.owners.map((o) => o.name)} max={4} /> : <span className="muted">None yet</span>}</dd>
                        </dl>
                      ) : <p className="fnone">No owners yet</p>}
                    </button>
                    <MoveTo value={f.status} options={FEATURE_STATUSES} labels={STATUS_LABEL} name={f.name} onChange={(to) => onMove("feature", f.id, to)} />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {board.features.length === 0 && <p className="note">No features yet. Add one to start the board.</p>}
    </>
  );
}
