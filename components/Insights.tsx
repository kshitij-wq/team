import { useContext, type CSSProperties, type ReactNode } from "react";
import type { Board, ClientView, Health, Stage } from "@/lib/types";
import { HEALTHS, PRODUCTS, STAGES } from "@/lib/types";
import { HEALTH_LABEL, PRODUCT_LABEL, STAGE_LABEL, localDate, plural } from "@/lib/format";
import { PeopleColors, usePersonStyle } from "./ui";

/** A colour that is a little lighter in dark mode, so bars don't sink into the black. */
const both = (c: string) => `light-dark(${c}, color-mix(in srgb, ${c} 75%, #fff))`;
const v = (c: string) => ({ ["--c" as string]: both(c) }) as CSSProperties;

/** The clients behind a figure, shown on hover or keyboard focus. */
function Tip({ title, clients }: { title: string; clients: ClientView[] }) {
  if (!clients.length) return null;
  const names = clients.map((c) => c.name).sort((a, b) => a.localeCompare(b));
  return (
    <span className="itip" role="tooltip">
      <b>{title}</b>
      {names.slice(0, 12).map((n) => <span key={n}>{n}</span>)}
      {names.length > 12 && <span className="muted">and {names.length - 12} more</span>}
    </span>
  );
}

/** One row of a meter list: a name, a bar against the largest row, the figure. */
function Meter({ label, n, max, clients, color, labelStyle, tip }: {
  label: ReactNode; n: number; max: number; clients: ClientView[]; color?: string; labelStyle?: CSSProperties; tip?: string;
}) {
  return (
    <li className="mrow" tabIndex={clients.length ? 0 : -1} style={color ? v(color) : undefined}>
      <span className="mname" style={labelStyle}>{label}</span>
      <span className="mbar" aria-hidden="true"><i style={{ width: `${max ? Math.max((n / max) * 100, n ? 3 : 0) : 0}%` }} /></span>
      <span className="mnum">{n}</span>
      <Tip title={tip ?? (typeof label === "string" ? label : "")} clients={clients} />
    </li>
  );
}

/** One hue per card: ranked bars within a card share it, so a bar's name, not its colour, says what it is. */
function Card({ title, sub, hue, children }: { title: string; sub: string; hue?: string; children: ReactNode }) {
  return (
    <div className="card icard" style={hue ? ({ ["--ibar" as string]: both(hue) } as CSSProperties) : undefined}>
      <div className="ich"><h3>{title}</h3><p>{sub}</p></div>
      {children}
    </div>
  );
}

/** A person's name in their own colour, for the load lists. */
function Who({ name }: { name: string }) {
  return <span className="pname" style={usePersonStyle(name)}>{name}</span>;
}

/** Clients per person for one role (implementation owner or CSM): busiest first, the rest folded into one line.
 * Each bar is in that person's own colour, the same as their name everywhere in Lineup. */
function Load({ clients, pick, empty }: { clients: ClientView[]; pick: (c: ClientView) => { id: string; name: string } | null; empty: string }) {
  const by = new Map<string, { name: string; list: ClientView[] }>();
  const none: ClientView[] = [];
  for (const c of clients) {
    const p = pick(c);
    if (!p) { none.push(c); continue; }
    const e = by.get(p.id) ?? { name: p.name, list: [] };
    e.list.push(c); by.set(p.id, e);
  }
  const colors = useContext(PeopleColors);
  const rows = [...by.values()].sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name));
  const max = Math.max(1, ...rows.map((r) => r.list.length), none.length);
  const shown = rows.slice(0, 7);
  const rest = rows.slice(7);
  return (
    <ul className="mlist">
      {shown.map((r) => <Meter key={r.name} label={<Who name={r.name} />} tip={r.name} n={r.list.length} max={max} clients={r.list} color={colors.get(r.name)} />)}
      {rest.length > 0 && <Meter label={`${plural(rest.length, "other")}`} n={rest.reduce((s, r) => s + r.list.length, 0)} max={max} clients={rest.flatMap((r) => r.list)} color="#637381" />}
      {none.length > 0 && <Meter label={empty} n={none.length} max={max} clients={none} color="#BE123C" labelStyle={{ color: "var(--coralink)" }} />}
    </ul>
  );
}

/** Status colours for the health chart (distinct at a glance), always shown with a shape and a word. */
const HEALTH_BAR: Record<Health, string> = { good: "#0aac23", watch: "#e8a10e", risk: "#dc3c3d" };
const HEALTH_ICON: Record<Health, string> = { good: "✓", watch: "!", risk: "✕" };

const MONTH = new Intl.DateTimeFormat("en", { month: "short" });

/** The Overview's charts: where clients stand, how healthy they are, what they use, when they go live and who carries them. */
export function Insights({ board }: { board: Board }) {
  const all = board.clients;
  const active = all.filter((c) => c.stage !== "cycle_closed");
  const stageRows = STAGES.map((s) => ({ s, list: all.filter((c) => c.stage === s) })).filter((r) => r.list.length || r.s !== "unsorted");
  const stageMax = Math.max(1, ...stageRows.map((r) => r.list.length));
  const health = HEALTHS.map((h) => ({ h, list: all.filter((c) => c.health === h) }));
  const productRows = PRODUCTS.map((k) => ({ k, list: all.filter((c) => c.products?.includes(k)) }));
  const productMax = Math.max(1, ...productRows.map((r) => r.list.length));
  const noProduct = all.filter((c) => !c.products?.length).length;

  // Go-lives in this month and the next five, from each client's go-live date.
  const today = localDate(0);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { key, label: MONTH.format(d), list: all.filter((c) => c.go_live?.startsWith(key)) };
  });
  const monthMax = Math.max(1, ...months.map((m) => m.list.length));
  const overdue = all.filter((c) => c.go_live && c.go_live < today && !["cycle_live", "bonus_cycle", "cycle_closed"].includes(c.stage));

  return (
    <section className="sec">
      <div className="sech">
        <h2>Insights.</h2>
        <p>Where every client stands, how healthy they are, what they use, when they go live and who carries them. Hover a bar to see the clients.</p>
      </div>
      <div className="igrid">
        <Card hue="#1D4ED8" title="Clients by stage" sub={`${plural(all.length, "client")} in total`}>
          <ul className="mlist">
            {stageRows.map(({ s, list }) => (
              <Meter key={s} label={s === "unsorted" ? "Not placed yet" : STAGE_LABEL[s as Stage]} n={list.length} max={stageMax} clients={list} />
            ))}
          </ul>
        </Card>

        <Card title="Health" sub={`${health[2].list.length} at risk, ${health[1].list.length} to watch`}>
          <div className="seg-bar" role="img" aria-label={health.map(({ h, list }) => `${HEALTH_LABEL[h]} ${list.length}`).join(", ")}>
            {health.filter(({ list }) => list.length).map(({ h, list }) => (
              <i key={h} style={{ ...v(HEALTH_BAR[h as Health]), flexGrow: list.length }} />
            ))}
          </div>
          <ul className="mlist">
            {health.map(({ h, list }) => (
              <Meter key={h} label={<><span className={`hicon h-${h}`} aria-hidden="true">{HEALTH_ICON[h]}</span>{HEALTH_LABEL[h]}</>} tip={HEALTH_LABEL[h]} n={list.length} max={Math.max(1, ...health.map((x) => x.list.length))} clients={list} color={HEALTH_BAR[h]} />
            ))}
          </ul>
        </Card>

        <Card hue="#7E22CE" title="Product adoption" sub={noProduct ? `${plural(noProduct, "client")} with no product set yet` : "Clients using or about to use each product"}>
          <ul className="mlist">
            {productRows.map(({ k, list }) => (
              <Meter key={k} label={PRODUCT_LABEL[k]} n={list.length} max={productMax} clients={list} />
            ))}
          </ul>
        </Card>

        <Card hue="#0F766E" title="Go-lives ahead" sub={overdue.length ? `${plural(overdue.length, "client")} past the go-live date and not live` : "By go-live date, this month and the next five"}>
          <ol className="cols" aria-label="Go-lives by month">
            {months.map((m) => (
              <li key={m.key} className="col-i" tabIndex={m.list.length ? 0 : -1}>
                <span className="col-n">{m.list.length || ""}</span>
                <span className="col-b" aria-hidden="true"><i style={{ height: `${(m.list.length / monthMax) * 100}%` }} /></span>
                <span className="col-l">{m.label}</span>
                <Tip title={m.label} clients={m.list} />
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Implementation owners" sub={`Active clients each one owns (${plural(active.length, "client")}, closed cycles left out)`}>
          <Load clients={active} pick={(c) => c.productOwner} empty="No owner yet" />
        </Card>

        <Card title="CSMs" sub="Active clients each CSM looks after">
          <Load clients={active} pick={(c) => c.csm} empty="No CSM yet" />
        </Card>
      </div>
    </section>
  );
}
