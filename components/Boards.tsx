import { useState, type ReactNode } from "react";
import type React from "react";
import type { Board, FeatureStatus, FeatureView, Role } from "@/lib/types";
import { FEATURE_GROUPS, FEATURE_STATUSES, featureGroup } from "@/lib/types";
import {
  FEATURE_GROUP_COLOR,
  designationColor, GROUP_TONE, ROLE_LABEL, STATUS_LABEL, STATUS_TONE, TONE_COLOR, localDate, logoSrc, plural, shortDate,
} from "@/lib/format";
import { Avatar, Avatars, ClientMark, ClientMarks, Icon, Logo, PersonName, Tag, firstName } from "./ui";
import type { Opener } from "./Radar";

type Match = (...xs: unknown[]) => boolean;
export type Mover = (id: string, to: FeatureStatus) => void;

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

/** The teams on the People page, and the role a person added from each one starts with. */
const GROUPS: { key: string; label: string; roles: Role[] | null; role?: Role }[] = [
  { key: "all", label: "All", roles: null },
  { key: "product", label: "Product / Implementation", roles: ["product"], role: "product" },
  { key: "tech", label: "Engineering", roles: ["tech"], role: "tech" },
  { key: "cs", label: "Customer success", roles: ["cs"], role: "cs" },
  { key: "sales", label: "Sales & marketing", roles: ["sales"], role: "sales" },
  { key: "operations", label: "Operations", roles: ["operations"], role: "operations" },
  { key: "leadership", label: "Leadership", roles: ["leadership"], role: "leadership" },
];

export function People({ board, q, match, open, onSearch }: {
  board: Board; q: string; match: Match; open: Opener; onSearch: (v: string) => void;
}) {
  const [group, setGroup] = useState("all");
  const team = GROUPS.find((g) => g.key === group) ?? GROUPS[0];
  const roles = team.roles;
  const members = board.people.filter((p) => !roles || roles.includes(p.role));
  const teamName = team.key === "all" ? "the whole team" : `the ${team.label} team`;
  const list = members.filter((p) => match(p.name, p.title, p.focus, p.clients.map((c) => c.name), p.features.map((f) => f.name)));
  return (
    <>
      <PageHead label="Team" title="People."
        sub={`${plural(members.length, "person", "people")} in ${teamName}`}>
        <Search q={q} onSearch={onSearch} label="Search people" />
        <button type="button" className="btn pri addbtn" onClick={() => open("person", null, { role: team.role })}><Icon name="plus" />Add person</button>
      </PageHead>

      <div className="ptabs">
        <div className="seg" role="group" aria-label="Team">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" aria-pressed={g.key === group} onClick={() => setGroup(g.key)}>
              {g.label}<em>{g.roles ? board.people.filter((p) => g.roles!.includes(p.role)).length : board.people.length}</em>
            </button>
          ))}
        </div>
      </div>

      {(() => {
        // Engineering: name, team tag, what they're building. Everyone else: title under the name, then their clients.
        // All mixes both: one "Working on" column with features for engineers and clients for the rest.
        const isTech = group === "tech";
        const work = !["leadership", "sales", "operations"].includes(group); // these teams don't carry clients
        const workLabel = group === "all" ? "Working on" : isTech ? "Building" : "Clients";
        const cols = ["minmax(220px,1fr)", isTech && "230px", work && "minmax(0,2fr)"].filter(Boolean).join(" ");
        const titleOf = (p: { title: string; role: Role }) => {
          const t = p.title || ROLE_LABEL[p.role];
          const c = designationColor(t, p.role);
          return { t, style: c ? ({ ["--c" as string]: c } as React.CSSProperties) : undefined, cls: c ? " tint" : "" };
        };
        return (
          <div className="card ptbl" style={{ ["--cols" as string]: cols }}>
            <div className="pr th"><span>Name</span>{isTech && <span>Team</span>}{work && <span>{workLabel}</span>}</div>
            {list.length === 0 && (
              <div className="cb"><div className="empty">
                {q ? "Nobody matches your search." : `No one in ${teamName} yet.`}
                {!q && <> <button type="button" className="clr" onClick={() => open("person", null, { role: team.role })}>Add person</button></>}
              </div></div>
            )}
            {list.map((p) => {
              const { t, style, cls } = titleOf(p);
              const building = p.features.filter((f) => f.status !== "merged_prod");
              return (
                <div key={p.id} className="pr">
                  <span className="nm"><Avatar name={p.name} size="md" />
                    <span><PersonName name={p.name} /><small className={`ptitle${cls}${isTech ? " narrow" : ""}`} style={style}>{t}</small></span>
                  </span>
                  {isTech && <span className="c-role"><span className={`bd${cls || " t0"}`} style={style}>{t}</span></span>}
                  {work && (
                    <span className="c-cl lab" data-l={workLabel}>
                      <span className="tags">
                        {p.role === "tech"
                          ? (building.length ? building.map((f) => { const g = featureGroup(f.status); return <span key={f.id} className="tg tint" title={`${g.label} · ${STATUS_LABEL[f.status]}`} style={{ ["--c" as string]: FEATURE_GROUP_COLOR[g.key] } as React.CSSProperties}><span>{f.name}</span></span>; }) : <span className="muted">{p.focus || "—"}</span>)
                          : (p.clients.length ? <ClientMarks clients={p.clients} /> : <span className="muted">—</span>)}
                      </span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        );
      })()}
    </>
  );
}

/** The day a feature shipped: its shipped date, else the day it last moved, else when it was last edited. */
const shipDay = (f: { shipped_at: string | null; moved_on?: string | null; updated_at: string }) => f.shipped_at ?? f.moved_on ?? f.updated_at.slice(0, 10);
const MONTH_LONG = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });

/** Everything on prod, newest month first: client, name, product owner, devs and the day it shipped. */
function Shipped({ list, open, q }: { list: FeatureView[]; open: Opener; q: string }) {
  if (!list.length) return <div className="card"><div className="cb"><div className="empty">{q ? "No shipped feature matches your search." : "Nothing shipped yet."}</div></div></div>;
  const months = new Map<string, FeatureView[]>();
  for (const f of [...list].sort((a, b) => shipDay(b).localeCompare(shipDay(a)) || a.name.localeCompare(b.name))) {
    const k = shipDay(f).slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), f]);
  }
  return (
    <div className="ship">
      {[...months].map(([k, fs]) => (
        <section key={k} className="card ship-mo">
          <h3>{MONTH_LONG.format(new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, 1))}<em>{fs.length}</em></h3>
          {fs.map((f) => (
            <button key={f.id} type="button" className="ship-row" onClick={() => open("feature", f.id)}>
              {f.client ? <Logo name={f.client.name} src={logoSrc(f.client)} /> : <Logo name="Platform"><Icon name="puzzle" /></Logo>}
              <span className="ship-main"><b>{f.name}</b><small>{f.client?.name ?? "CompUp platform"}</small></span>
              <span className="ship-who">
                {f.productOwner ? <span className="who-line"><Avatar name={f.productOwner.name} bare /><PersonName name={f.productOwner.name} as="span" text={firstName(f.productOwner.name)} /></span> : <span className="muted">No product owner</span>}
                {f.owners.length > 0 && <Avatars names={f.owners.map((o) => o.name)} max={4} />}
              </span>
              <span className="ship-day">{shortDate(shipDay(f))}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

export function Features({ board, q, match, open, onSearch, onMove }: { board: Board; q: string; match: Match; open: Opener; onSearch: (v: string) => void; onMove: Mover }) {
  const drag = useDrag();
  // Moves in the last 7 days: the weekly tracker plus anything moved on the board since.
  const since = localDate(-7);
  const recent = (f: { moved_on?: string | null }) => !!f.moved_on && f.moved_on >= since;
  const [tab, setTab] = useState<"board" | "shipped">("board");
  // On prod keeps the last 14 days on the board; older shipped work lives in the Shipped tab.
  const cutoff = localDate(-13);
  const archived = (f: { status: FeatureStatus } & Parameters<typeof shipDay>[0]) => f.status === "merged_prod" && shipDay(f) < cutoff;
  const list = board.features.filter((f) =>
    match(f.name, f.client?.name, f.owners.map((o) => o.name), f.productOwner?.name, f.latest_update, STATUS_LABEL[f.status]));
  const onBoard = list.filter((f) => !archived(f));
  const shipped = list.filter((f) => f.status === "merged_prod");
  const older = shipped.filter(archived).length;
  const inGroup = (key: string) => board.features.filter((f) => featureGroup(f.status).key === key && !archived(f)).length;
  const movedCount = board.features.filter(recent).length;
  return (
    <>
      <PageHead label="Delivery" title="Features."
        sub={`${inGroup("build")} building, ${inGroup("demo")} on demo, ${inGroup("ready")} ready for prod, ${inGroup("prod")} shipped in the last 14 days${movedCount ? `. ${movedCount} moved in the last 7 days` : ""}`}>
        <Search q={q} onSearch={onSearch} label="Search features" />
        <button type="button" className="btn pri addbtn" onClick={() => open("feature", null)}><Icon name="plus" />Add feature</button>
      </PageHead>
      <div className="ptabs">
        <div className="seg" role="group" aria-label="Features view">
          <button type="button" aria-pressed={tab === "board"} onClick={() => setTab("board")}>Board<em>{onBoard.length}</em></button>
          <button type="button" aria-pressed={tab === "shipped"} onClick={() => setTab("shipped")}>Shipped<em>{shipped.length}</em></button>
        </div>
      </div>
      {tab === "shipped" ? <Shipped list={shipped} open={open} q={q} /> : (
      <div className="board" style={{ ["--n" as string]: FEATURE_GROUPS.length, ["--gap" as string]: "12px" }}>
        {FEATURE_GROUPS.map((g) => {
          const fs = onBoard.filter((f) => g.statuses.includes(f.status))
            .sort((x, y) => (y.moved_on ?? "").localeCompare(x.moved_on ?? "") || x.name.localeCompare(y.name));
          return (
            <div key={g.key} {...drag.column(g.key, (id) => { const f = board.features.find((x) => x.id === id); if (f && !g.statuses.includes(f.status)) onMove(id, g.drop); })}>
              <div className="colh" style={{ ["--c" as string]: TONE_COLOR[GROUP_TONE[g.key]] }}>
                <h3>{g.label}</h3><span className="cnt">{fs.length}</span>
              </div>
              {fs.length === 0 && <div className="empty">{g.key === "prod" ? "Nothing shipped in the last 14 days" : "Nothing here"}</div>}
              {fs.map((f) => {
                const moved = recent(f);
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
                          <dd>{f.productOwner ? <span className="who-line"><Avatar name={f.productOwner.name} bare /><PersonName name={f.productOwner.name} as="span" text={firstName(f.productOwner.name)} /></span> : <span className="muted">Not set</span>}</dd>
                          <dt>Devs</dt>
                          <dd>{f.owners.length ? <Avatars names={f.owners.map((o) => o.name)} max={4} /> : <span className="muted">None yet</span>}</dd>
                        </dl>
                      ) : <p className="fnone">No owners yet</p>}
                    </button>
                    <MoveTo value={f.status} options={FEATURE_STATUSES} labels={STATUS_LABEL} name={f.name} onChange={(to) => onMove(f.id, to)} />
                  </div>
                );
              })}
              {g.key === "prod" && older > 0 && (
                <button type="button" className="ship-more" onClick={() => setTab("shipped")}>+ {older} shipped earlier · see Shipped</button>
              )}
            </div>
          );
        })}
      </div>
      )}
      {board.features.length === 0 && <p className="note">No features yet. Add one to start the board.</p>}
    </>
  );
}
