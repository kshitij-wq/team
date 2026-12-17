import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Board, ClientView, Health, Product, Stage } from "@/lib/types";
import { HEALTHS, PRODUCTS, STAGES } from "@/lib/types";
import { HEALTH_COLOR, HEALTH_LABEL, PRODUCT_COLOR, PRODUCT_LABEL, PRODUCT_SHORT, STAGE_COLOR, STAGE_LABEL, localDate, logoSrc, monthColor, plural } from "@/lib/format";
import type { CSSProperties } from "react";
import type { ClientPatch } from "@/lib/store";
import { Icon, Logo, PersonSelect } from "./ui";
import type { Opener } from "./Radar";

type Saver = (id: string, patch: ClientPatch) => void;

/** Colours a value's text (and a tag's fill) through `.tint`. */
const tint = (c?: string) => (c ? ({ ["--c" as string]: c } as CSSProperties) : undefined);

/** Customer success first, then everyone else. */
const csmOptions = (board: Board) => [...board.people.filter((p) => p.role === "cs"), ...board.people.filter((p) => p.role !== "cs")];

/** A text or date field that saves when you leave it or press Enter, only if it changed. */
function SaveOnBlur({ value, onSave, type = "text", label, placeholder, maxLength, color }: {
  value: string; onSave: (v: string) => void; type?: "text" | "date"; label: string; placeholder?: string; maxLength?: number; color?: string;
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
    <input className={`cell${color ? " tint" : ""}`} style={tint(color)} type={type} value={draft} aria-label={label} placeholder={placeholder} maxLength={maxLength}
      onChange={(e) => setDraft(e.target.value)} onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); commit(); }} onKeyDown={onKey} />
  );
}

/** Tick products right in the row; each tick saves, and the client shows up on that product's tab. */
function ProductPicker({ name, value, onChange }: { name: string; value: Product[]; onChange: (v: Product[]) => void }) {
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
      <button ref={btn} type="button" className="cell lr-prods" aria-haspopup="true" aria-expanded={!!at} onClick={toggle}
        title={value.length ? value.map((k) => PRODUCT_LABEL[k]).join(", ") : undefined}>
        <span className="sr">Products for {name}: </span>
        {value.length ? value.map((k) => <span key={k} className="tg tint" style={tint(PRODUCT_COLOR[k])}>{PRODUCT_SHORT[k]}</span>) : <span className="muted">Add</span>}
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
  const live = c.stage === "cycle_live" || c.stage === "bonus_cycle";
  if (live) return "#15803D";
  if (c.stage === "cycle_closed") return undefined;
  const today = localDate(0);
  if (c.go_live < today) return "#BE123C";
  if (c.go_live <= localDate(30)) return "#B45309";
  return undefined;
}

function Row({ c, board, save, open, kids = 0, expanded, onToggle, sub }: {
  c: ClientView; board: Board; save: Saver; open: Opener; kids?: number; expanded?: boolean; onToggle?: () => void; sub?: boolean;
}) {
  return (
    <div className={`lr${sub ? " sub" : ""}`}>
      <div className="lr-first">
        {kids > 0 && (
          <button type="button" className="lr-tog" aria-expanded={!!expanded} onClick={onToggle}
            aria-label={`${expanded ? "Hide" : "Show"} ${c.name}'s ${kids} sub-clients`}><Icon name="chev" /></button>
        )}
        <button type="button" className="nm lr-name" onClick={() => open("client", c.id)} title="Open details">
          <Logo name={c.name} src={logoSrc(c)} />
          <span><b title={c.name}>{c.name}</b>{kids > 0 && <small>{kids} sub-clients</small>}</span>
        </button>
      </div>
      <div className="lab" data-l="Products">
        <ProductPicker name={c.name} value={c.products ?? []} onChange={(products) => save(c.id, { products })} />
      </div>
      <label className="lab" data-l="Stage">
        <span className="stage-sel">
          <select className="cell tint" style={tint(STAGE_COLOR[c.stage])} value={c.stage} aria-label={`Stage for ${c.name}`} onChange={(e) => save(c.id, { stage: e.target.value as Stage })}>
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
        </span>
      </label>
      <label className="lab" data-l="Health">
        <select className="cell tint" style={tint(HEALTH_COLOR[c.health])} value={c.health} aria-label={`Health for ${c.name}`} onChange={(e) => save(c.id, { health: e.target.value as Health })}>
          {HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}
        </select>
      </label>
      <label className="lab" data-l="Cycle month">
        <SaveOnBlur color={monthColor(c.cycle_month ?? "")} value={c.cycle_month ?? ""} label={`Cycle month for ${c.name}`} placeholder="e.g. May" maxLength={80} onSave={(v) => save(c.id, { cycle_month: v })} />
      </label>
      <label className="lab" data-l={c.stage === "cycle_live" ? "Went live" : "Go-live"}>
        <SaveOnBlur type="date" color={goLiveColor(c)} value={c.go_live ?? ""} label={`Go-live date for ${c.name}`} onSave={(v) => save(c.id, { go_live: v || null })} />
      </label>
      <label className="lab" data-l="Implementation owner">
        <PersonSelect value={c.product_owner_id} people={board.people} label={`Implementation owner for ${c.name}`}
          onChange={(id) => save(c.id, { product_owner_id: id })} />
      </label>
      <label className="lab" data-l="CSM">
        <PersonSelect value={c.csm_id} people={csmOptions(board)} label={`CSM for ${c.name}`} onChange={(id) => save(c.id, { csm_id: id })} />
      </label>
    </div>
  );
}

/** The Client list, or with `byProduct` the Products page: one tab per product, then the same table. */
export function ClientList({ board, q, match, open, onSearch, save, byProduct }: {
  board: Board; q: string; match: (...xs: unknown[]) => boolean; open: Opener; onSearch: (v: string) => void; save: Saver; byProduct?: boolean;
}) {
  const [product, setProduct] = useState<Product>(PRODUCTS[0]);
  const pool = byProduct ? board.clients.filter((c) => c.products?.includes(product)) : board.clients;
  const [stage, setStage] = useState<Stage | "all">("all");
  const [health, setHealth] = useState<"" | Health>("");
  const [owner, setOwner] = useState("");  // "" anyone, "none" no one yet
  const [csm, setCsm] = useState("");
  const [month, setMonth] = useState("");
  const person = (want: string, id: string | null | undefined) => !want || (want === "none" ? !id : id === want);
  const list = pool
    .filter((c) => (stage === "all" || c.stage === stage) && (!health || c.health === health) &&
      person(owner, c.product_owner_id) && person(csm, c.csm_id) && (!month || (c.cycle_month ?? "") === month) &&
      match(c.name, c.latest_update, c.team.map((p) => p.name), STAGE_LABEL[c.stage]))
    .sort((a, b) => a.name.localeCompare(b.name));
  const filtered = stage !== "all" || !!health || !!owner || !!csm || !!month;
  const clear = () => { setStage("all"); setHealth(""); setOwner(""); setCsm(""); setMonth(""); onSearch(""); };
  // Only people and months that some client actually has.
  const used = (ids: (string | null | undefined)[]) => board.people.filter((p) => ids.includes(p.id));
  const owners = used(board.clients.map((c) => c.product_owner_id));
  const csms = used(board.clients.map((c) => c.csm_id));
  const months = [...new Set(board.clients.map((c) => c.cycle_month ?? "").filter(Boolean))].sort();
  // Sub-clients sit under their group in the full list; a stage filter or search lists every match on its own.
  const grouped = !filtered && !q && !byProduct;
  const ids = new Set(board.clients.map((c) => c.id));
  const kidsOf = (id: string) => list.filter((c) => c.parent_id === id);
  const top = grouped ? list.filter((c) => !c.parent_id || !ids.has(c.parent_id)) : list;
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpenIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const filters: (Stage | "all")[] = ["all", ...STAGES.filter((s) => s !== "unsorted" && pool.some((c) => c.stage === s))];

  return (
    <>
      <div className="phd">
        {byProduct
          ? <div><span className="lbl">By product</span><h2>Products.</h2></div>
          : <div><span className="lbl">Every client</span><h2>Client list.</h2></div>}
        <div>
          <div className="acts">
            <label className="search">
              <Icon name="search" />
              <input className="in" type="search" placeholder="Search clients" aria-label="Search clients" value={q} onChange={(e) => onSearch(e.target.value)} />
            </label>
            <button type="button" className="btn pri addbtn" onClick={() => open("client", null)}><Icon name="plus" />Add client</button>
          </div>
        </div>
      </div>

      {byProduct && (
        <div className="row" style={{ marginBottom: 16 }}>
          <div className="seg" role="group" aria-label="Product">
            {PRODUCTS.map((k) => (
              <button key={k} type="button" aria-pressed={product === k} onClick={() => { setProduct(k); setStage("all"); }}>
                {PRODUCT_LABEL[k]}<em>{board.clients.filter((c) => c.products?.includes(k)).length}</em>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="row" style={{ marginBottom: 24 }}>
        <div className="seg" role="group" aria-label="Filter by stage">
          {filters.map((s) => (
            <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)}>
              {s === "all" ? "All" : STAGE_LABEL[s]}
              <em>{s === "all" ? pool.length : pool.filter((c) => c.stage === s).length}</em>
            </button>
          ))}
        </div>
      </div>

      <div className="filters" role="group" aria-label="Filter clients">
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
        <span className="fcount">{plural(list.length, "client")}</span>
      </div>

      <div className="card ltbl">
        <div className="lr th">
          <span>Client</span><span>Products</span><span>Stage</span><span>Health</span><span>Cycle month</span><span>Go-live</span><span>Implementation owner</span><span>CSM</span>
        </div>
        {list.length === 0 && <div className="cb"><div className="empty">{q ? "No clients match your search." : byProduct && !pool.length ? `No clients on ${PRODUCT_LABEL[product]} yet. Open a client and tick it under Products.` : "No clients match these filters."}</div></div>}
        {top.map((c) => {
          const kids = grouped ? kidsOf(c.id) : [];
          const on = openIds.has(c.id);
          return (
            <Fragment key={c.id}>
              <Row c={c} board={board} save={save} open={open} kids={kids.length} expanded={on} onToggle={() => toggle(c.id)} />
              {on && kids.map((k) => <Row key={k.id} c={k} board={board} save={save} open={open} sub />)}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
