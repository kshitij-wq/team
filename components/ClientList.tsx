import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Board, ClientView, Health, Priority, Product, ProductTrack, Stage, TrackPatch } from "@/lib/types";
import { HEALTHS, PRIORITIES, PRODUCTS, STAGES, isLiveStage } from "@/lib/types";
import { HEALTH_COLOR, HEALTH_LABEL, PRIORITY_COLOR, PRIORITY_LABEL, PRODUCT_COLOR, PRODUCT_LABEL, PRODUCT_SHORT, STAGE_COLOR, STAGE_LABEL, daysFromToday, localDate, clientCount, logoSrc, monthColor, plural, shortDate } from "@/lib/format";
import type { CSSProperties } from "react";
import type { ClientPatch } from "@/lib/store";
import { Icon, Logo, PersonSelect, useCanEdit } from "./ui";
import type { Opener } from "./Radar";
import { StageCell, type SaveStages } from "./StagePicker";
import { HEALTH_RULE, isRunning } from "@/lib/threads";

/** Every stage a client is running (it counts under each), or its one stage when none has dates yet. */
const stagesOf = (c: ClientView, today: string): Stage[] => {
  const run = c.threads.filter((t) => isRunning(t, today) && t.stage !== "other").map((t) => t.stage as Stage);
  return run.length ? run : [c.stage];
};

type Saver = (id: string, patch: ClientPatch) => void;

/** Colours a value's text (and a tag's fill) through `.tint`. */
const tint = (c?: string) => (c ? ({ ["--c" as string]: c } as CSSProperties) : undefined);

/** Customer success first, then everyone else. */
const csmOptions = (board: Board) => [...board.people.filter((p) => p.role === "cs"), ...board.people.filter((p) => p.role !== "cs")];

/** A text or date field that saves when you leave it or press Enter, only if it changed. */
function SaveOnBlur({ value, onSave, type = "text", label, placeholder, maxLength, color, disabled }: {
  value: string; onSave: (v: string) => void; type?: "text" | "date"; label: string; placeholder?: string; maxLength?: number; color?: string; disabled?: boolean;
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
    <input className={`cell${color ? " tint" : ""}`} style={tint(color)} type={type} value={draft} aria-label={label} placeholder={disabled ? "" : placeholder} maxLength={maxLength} disabled={disabled}
      title={type === "text" && draft ? draft : undefined} data-empty={draft ? undefined : ""}
      onChange={(e) => setDraft(e.target.value)} onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); commit(); }} onKeyDown={onKey} />
  );
}

/** Tick products right in the row; each tick saves, and the client shows up on that product's tab. */
function ProductPicker({ name, value, onChange, disabled }: { name: string; value: Product[]; onChange: (v: Product[]) => void; disabled?: boolean }) {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const place = () => {
    const r = btn.current!.getBoundingClientRect();
    const h = 214; // five 40px rows plus padding; opens upward when there's no room below
    const top = r.bottom + 4 + h > window.innerHeight && r.top - 4 - h > 0 ? r.top - 4 - h : r.bottom + 4;
    return { top, left: Math.max(8, Math.min(r.left, window.innerWidth - 278)) };
  };
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.type === "mousedown" && (menu.current?.contains(e.target as Node) || btn.current?.contains(e.target as Node))) return;
      setAt(null);
      if (e instanceof KeyboardEvent) btn.current?.focus();
    };
    // The table scrolls and clips, so the menu is placed on the page and follows its button when anything scrolls.
    const follow = () => setAt(place());
    window.addEventListener("mousedown", close); window.addEventListener("keydown", close);
    window.addEventListener("scroll", follow, true); window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("mousedown", close); window.removeEventListener("keydown", close);
      window.removeEventListener("scroll", follow, true); window.removeEventListener("resize", follow);
    };
  }, [!!at]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => {
    setAt(at ? null : place());
  };
  const flip = (k: Product) => onChange(value.includes(k) ? value.filter((x) => x !== k) : PRODUCTS.filter((p) => p === k || value.includes(p)));
  return (
    <>
      <button ref={btn} type="button" className="cell lr-prods" aria-haspopup="true" aria-expanded={!!at} onClick={toggle} disabled={disabled}
        title={value.length ? value.map((k) => PRODUCT_LABEL[k]).join(", ") : undefined}>
        <span className="sr">Products for {name}: {value.map((k) => PRODUCT_LABEL[k]).join(", ")}</span>
        {/* One line whatever the count: the first product, then "+2"; hover or open it for the full list. */}
        {value.length
          ? <><span className="tg tint" style={tint(PRODUCT_COLOR[value[0]])} aria-hidden="true">{PRODUCT_SHORT[value[0]]}</span>
              {value.length > 1 && <span className="tg pmore" aria-hidden="true">+{value.length - 1}</span>}</>
          : <span className="muted">{disabled ? "—" : "Add"}</span>}
      </button>
      {at && (
        <div ref={menu} className="pmenu" role="group" aria-label={`Products for ${name}`} style={{ top: at.top, left: at.left }}>
          {PRODUCTS.map((k) => (
            <label key={k} className="pmenu-i">
              <input type="checkbox" checked={value.includes(k)} onChange={() => flip(k)} />
              <i style={tint(PRODUCT_COLOR[k])} aria-hidden="true" />{PRODUCT_LABEL[k]}
            </label>
          ))}
        </div>
      )}
    </>
  );
}

/** Go-live dates: red when passed and not live, amber within 30 days, green once live. */
function goLiveColor(c: ClientView): string | undefined {
  if (!c.go_live) return undefined;
  if (isLiveStage(c.stage)) return "#15803D";
  if (c.stage === "cycle_closed") return undefined;
  if (c.go_live < localDate(0)) return "#BE123C";
  if (c.go_live <= localDate(30)) return "#B45309";
  return undefined;
}

/** A go-live date as text ("13 Jan", "in 26 days" or "5 days late" under it); click to change it. */
function DateCell({ c, value, onSave, label, disabled }: { c: ClientView; value: string; onSave: (v: string) => void; label: string; disabled?: boolean }) {
  const [editing, setEditing] = useState(false);
  const left = daysFromToday(value);
  const settled = isLiveStage(c.stage) || c.stage === "cycle_closed";
  const color = goLiveColor(c);
  const rel = !value || settled || left == null ? "" : left > 0 ? `in ${plural(left, "day")}` : left === 0 ? "today" : `${plural(-left, "day")} late`;
  if (editing) {
    return (
      <input className="cell" type="date" defaultValue={value} aria-label={label} autoFocus
        onBlur={(e) => { setEditing(false); if (e.target.value !== value) onSave(e.target.value); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditing(false); }} />
    );
  }
  return (
    <button type="button" className={`cell dcell${color ? " tint" : ""}`} style={tint(color)} aria-label={`${label}: ${value ? shortDate(value) : "not set"}${rel ? ` ${rel}` : ""}`} data-value={value} disabled={disabled} onClick={() => setEditing(true)}>
      {value ? <span>{shortDate(value)}</span> : <span className="muted">{disabled ? "—" : "Set date"}</span>}{rel && " "}
      {rel && <small className={left != null && left < 0 ? "late" : undefined}>{rel}</small>}
    </button>
  );
}

function Row({ c, board, save, kids = 0, expanded, onToggle, sub, product, onStages }: {
  c: ClientView; board: Board; save: Saver; kids?: number; expanded?: boolean; onToggle?: () => void; sub?: boolean; onStages: SaveStages;
  /** On the Products page: the row is this product at this client, so no Priority or Products cells. */
  product?: Product;
}) {
  const ro = !useCanEdit();
  return (
    <div className={`lr${sub ? " sub" : ""}`}>
      <div className="lr-first">
        {kids > 0 && (
          <button type="button" className="lr-tog" aria-expanded={!!expanded} onClick={onToggle}
            aria-label={`${expanded ? "Hide" : "Show"} ${plural(kids, "sub-client")} of ${c.name}`}><Icon name="chev" /></button>
        )}
        <a className="nm lr-name" href={`#client/${c.id}`} title="Open the client's page">
          <Logo name={c.name} src={logoSrc(c)} />
          <span><b title={c.name}>{c.name}</b>{kids > 0 && <small>{plural(kids, "sub-client")}</small>}</span>
        </a>
      </div>
      {!product && (
        <label className="lab" data-l="Priority">
          <select className={`cell${c.priority ? " tint" : ""}`} style={tint(c.priority ? PRIORITY_COLOR[c.priority] : undefined)} value={c.priority ?? ""} disabled={ro}
            aria-label={`Priority for ${c.name}`} onChange={(e) => save(c.id, { priority: (e.target.value || null) as Priority | null })}>
            <option value="">—</option>
            {PRIORITIES.map((k) => <option key={k} value={k}>{PRIORITY_LABEL[k]}</option>)}
          </select>
        </label>
      )}
      {!product && (
        <div className="lab" data-l="Products">
          <ProductPicker name={c.name} value={c.products ?? []} disabled={ro} onChange={(products) => save(c.id, { products })} />
        </div>
      )}
      {product ? (
        <label className="lab" data-l="Stage">
          <span className="stage-sel">
            <select className="cell tint" style={tint(STAGE_COLOR[c.stage])} value={c.stage} disabled={ro} aria-label={`Stage for ${c.name} (${PRODUCT_LABEL[product]})`} onChange={(e) => save(c.id, { stage: e.target.value as Stage })}>
              {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
            </select>
          </span>
        </label>
      ) : (
        <div className="lab" data-l="Stages running"><StageCell c={c} onSave={onStages} /></div>
      )}
      <label className="lab" data-l="Health">
        {product ? (
          <select className="cell tint" style={tint(HEALTH_COLOR[c.health])} value={c.health} disabled={ro} aria-label={`Health for ${c.name} (${PRODUCT_LABEL[product]})`} onChange={(e) => save(c.id, { health: e.target.value as Health })}>
            {HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}
          </select>
        ) : (
          // From the running stages ("auto"), or set by hand; the closed cell shows just the health, the open list says which.
          <select className="cell tint" style={tint(HEALTH_COLOR[c.healthNow])} value={c.healthAuto ? "auto" : c.health} disabled={ro}
            title={c.healthAuto ? HEALTH_RULE : c.health_reason ? `Set by hand: ${c.health_reason}` : "Set by hand"} aria-label={`Health for ${c.name}`}
            onChange={(e) => save(c.id, e.target.value === "auto" ? { health_auto: true } : { health: e.target.value as Health, health_auto: false })}>
            {c.healthFromStages
              ? <><optgroup label="From its stages"><option value="auto">{HEALTH_LABEL[c.healthFromStages]}</option></optgroup>
                  <optgroup label="Set by hand">{HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}</optgroup></>
              : HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}
          </select>
        )}
      </label>
      <label className="lab" data-l="Cycle month">
        <SaveOnBlur disabled={ro} color={monthColor(c.cycle_month ?? "")} value={c.cycle_month ?? ""} label={`Cycle month for ${c.name}`} placeholder="e.g. May" maxLength={80} onSave={(v) => save(c.id, { cycle_month: v })} />
      </label>
      <label className="lab" data-l={isLiveStage(c.stage) ? "Went live" : "Go-live"}>
        <DateCell c={c} disabled={ro} value={c.go_live ?? ""} label={`Go-live date for ${c.name}`} onSave={(v) => save(c.id, { go_live: v || null })} />
      </label>
      <label className="lab" data-l="Implementation owner">
        <PersonSelect disabled={ro} value={c.product_owner_id} people={board.people} label={`Implementation owner for ${c.name}`}
          onChange={(id) => save(c.id, { product_owner_id: id })} />
      </label>
      <label className="lab" data-l="CSM">
        <PersonSelect disabled={ro} value={c.csm_id} people={csmOptions(board)} label={`CSM for ${c.name}`} onChange={(id) => save(c.id, { csm_id: id })} />
      </label>
    </div>
  );
}

/** The Client list, or with `byProduct` the Products page: one tab per product, then the same table. */
/** One product at one client: its own row if it has been edited on the Products page, else the client's values. */
export function trackOf(board: Board, c: ClientView, product: Product): ProductTrack {
  // With more than one thread on a product, the open one changed last.
  const mine = c.threads.filter((t) => t.product === product)
    .sort((a, b) => Number(a.stage === "cycle_closed") - Number(b.stage === "cycle_closed") || (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
  return (mine[0] as ProductTrack | undefined) ?? {
    client_id: c.id, product, stage: c.stage, health: c.health, cycle_month: c.cycle_month ?? "", go_live: c.go_live,
    product_owner_id: c.product_owner_id, csm_id: c.csm_id ?? null,
  };
}

export function ClientList({ board, q, match, open, onSearch, save, saveTrack, saveStages, byProduct }: {
  board: Board; q: string; match: (...xs: unknown[]) => boolean; open: Opener; onSearch: (v: string) => void; save: Saver;
  saveTrack: (row: ProductTrack, patch: TrackPatch) => void; saveStages: SaveStages; byProduct?: boolean;
}) {
  const today = localDate(0);
  // On the Client list a client counts under every stage it runs; a Products row has its product's one stage.
  const inStage = (c: ClientView, s: Stage) => (byProduct ? c.stage === s : stagesOf(c, today).includes(s));
  const canEdit = useCanEdit();
  const [product, setProduct] = useState<Product>(PRODUCTS[0]);
  // Products page: each row is this product at a client, with the product's own stage, health, cycle, go-live and people.
  const pool: ClientView[] = byProduct
    ? board.clients.filter((c) => c.products?.includes(product)).map((c) => {
      const t = trackOf(board, c, product);
      return { ...c, stage: t.stage, health: t.health, cycle_month: t.cycle_month, go_live: t.go_live, product_owner_id: t.product_owner_id, csm_id: t.csm_id };
    })
    : board.clients;
  const rowSave: Saver = byProduct
    ? (id, patch) => { const c = board.clients.find((x) => x.id === id); if (c) saveTrack(trackOf(board, c, product), patch as TrackPatch); }
    : save;
  const [prio, setPrio] = useState<"" | "none" | Priority>("");
  const [stage, setStage] = useState<Stage | "all">("all");
  const [health, setHealth] = useState<"" | Health>("");
  const [owner, setOwner] = useState("");  // "" anyone, "none" no one yet
  const [csm, setCsm] = useState("");
  const [month, setMonth] = useState("");
  const [showFilters, setShowFilters] = useState(false); // phones: the filters fold behind one button
  const person = (want: string, id: string | null | undefined) => !want || (want === "none" ? !id : id === want);
  const list = pool
    .filter((c) => (stage === "all" || inStage(c, stage)) && (!health || (byProduct ? c.health : c.healthNow) === health) &&
      person(owner, c.product_owner_id) && person(csm, c.csm_id) && (!month || (c.cycle_month ?? "") === month) &&
      (!prio || (prio === "none" ? !c.priority : c.priority === prio)) &&
      match(c.name, c.latest_update, c.team.map((p) => p.name), STAGE_LABEL[c.stage]))
    .sort((a, b) => a.name.localeCompare(b.name));
  const filtered = stage !== "all" || !!health || !!owner || !!csm || !!month || !!prio;
  const clear = () => { setStage("all"); setHealth(""); setOwner(""); setCsm(""); setMonth(""); setPrio(""); onSearch(""); };
  // Only people and months that some client actually has.
  const used = (ids: (string | null | undefined)[]) => board.people.filter((p) => ids.includes(p.id));
  const src = byProduct ? pool : board.clients;
  const owners = used(src.map((c) => c.product_owner_id));
  const csms = used(src.map((c) => c.csm_id));
  const months = [...new Set(src.map((c) => c.cycle_month ?? "").filter(Boolean))].sort();
  // Sub-clients sit under their group in the full list; a stage filter or search lists every match on its own.
  const grouped = !filtered && !q && !byProduct;
  const ids = new Set(board.clients.map((c) => c.id));
  const kidsOf = (id: string) => list.filter((c) => c.parent_id === id);
  const top = grouped ? list.filter((c) => !c.parent_id || !ids.has(c.parent_id)) : list;
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpenIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const filters: (Stage | "all")[] = ["all", ...STAGES.filter((s) => s !== "unsorted" && pool.some((c) => inStage(c, s)))];

  return (
    <>
      <div className="phd">
        {byProduct
          ? <div><h2 role="heading" aria-level={1}>Products</h2></div>
          : <div><h2 role="heading" aria-level={1}>Client list</h2></div>}
        <div>
          <div className="acts">
            <label className="search">
              <Icon name="search" />
              <input className="in" type="search" placeholder="Search clients  ( / )" aria-label="Search clients" value={q} onChange={(e) => onSearch(e.target.value)} />
            </label>
            {canEdit && <button type="button" className="btn pri addbtn" onClick={() => open("client", null)}><Icon name="plus" />Add client</button>}
          </div>
        </div>
      </div>

      {byProduct && (
        <div className="row" style={{ marginBottom: 16 }}>
          <div className="seg" role="group" aria-label="Product">
            {PRODUCTS.map((k) => (
              <button key={k} type="button" aria-pressed={product === k} onClick={() => { setProduct(k); setStage("all"); }}>
                {PRODUCT_LABEL[k]}<em>{clientCount(board.clients.filter((c) => c.products?.includes(k)))}</em>
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" className="btn flt-toggle" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
        Filters{filtered ? ` (${[stage !== "all", health, owner, csm, month, prio].filter(Boolean).length})` : ""}
      </button>
      <div className={`flt-wrap${showFilters ? " open" : ""}`}>
      <div className="row" style={{ marginBottom: 24 }}>
        <div className="seg" role="group" aria-label="Filter by stage">
          {filters.map((s) => (
            <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)}>
              {s === "all" ? "All" : STAGE_LABEL[s]}
              <em>{clientCount(s === "all" ? pool : pool.filter((c) => inStage(c, s)))}</em>
            </button>
          ))}
        </div>
      </div>

      <div className="filters" role="group" aria-label="Filter clients">
        {!byProduct && (
          <label className="flt"><span>Priority</span>
            <select value={prio} onChange={(e) => setPrio(e.target.value as "" | "none" | Priority)}>
              <option value="">Any</option>
              {PRIORITIES.map((k) => <option key={k} value={k}>{PRIORITY_LABEL[k]}</option>)}
              <option value="none">Not set</option>
            </select>
          </label>
        )}
        <label className="flt"><span>Health</span>
          <select value={health} onChange={(e) => setHealth(e.target.value as "" | Health)}>
            <option value="">Any</option>
            {HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}
          </select>
        </label>
        <label className="flt"><span>Implementation owner</span>
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Anyone</option>
            <option value="none">No one yet</option>
            {owners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="flt"><span>CSM</span>
          <select value={csm} onChange={(e) => setCsm(e.target.value)}>
            <option value="">Anyone</option>
            <option value="none">No one yet</option>
            {csms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="flt"><span>Cycle month</span>
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Any</option>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        {(filtered || q) && <button type="button" className="clr" onClick={clear}>Clear filters</button>}
        {/* A group counts as one client, so say how many rows that is when they differ. */}
        <span className="fcount">{plural(clientCount(list), "client")}{list.length !== clientCount(list) ? ` · ${plural(list.length, "row")}` : ""}</span>
      </div>
      </div>

      <div className={`card ltbl${byProduct ? " byp" : ""}${canEdit ? "" : " ro"}`}>
        <div className="lr th">
          <span>Client</span>{!byProduct && <><span>Priority</span><span>Products</span></>}<span>{byProduct ? "Stage" : "Stages running"}</span><span>Health</span><span>Cycle month</span><span>Go-live</span><span>Implementation owner</span><span>CSM</span>
        </div>
        {list.length === 0 && <div className="cb"><div className="empty">{q ? "No clients match your search." : byProduct && !pool.length ? `No clients on ${PRODUCT_LABEL[product]} yet. Open a client and tick it under Products.` : "No clients match these filters."}</div></div>}
        {top.map((c) => {
          const kids = grouped ? kidsOf(c.id) : [];
          const on = openIds.has(c.id);
          return (
            <Fragment key={c.id}>
              <Row c={c} board={board} save={rowSave} onStages={saveStages} kids={kids.length} expanded={on} onToggle={() => toggle(c.id)} product={byProduct ? product : undefined} />
              {on && kids.map((k) => <Row key={k.id} c={k} board={board} save={rowSave} onStages={saveStages} sub />)}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
