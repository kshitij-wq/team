import { useContext, type CSSProperties, type ReactNode } from "react";
import type { Board, ClientView, Health, Priority, Stage } from "@/lib/types";
import { HEALTHS, PRIORITIES, PRODUCTS, STAGES, isInProgressStage } from "@/lib/types";
import { HEALTH_LABEL, PRIORITY_LABEL, PRODUCT_COLOR, PRODUCT_LABEL, STAGE_COLOR, STAGE_LABEL, clientCount, localDate, plural } from "@/lib/format";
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
function Card({ title, sub, hue, wide, children }: { title: string; sub: string; hue?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`card icard${wide ? " wide" : ""}`} style={hue ? ({ ["--ibar" as string]: both(hue) } as CSSProperties) : undefined}>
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
  const rows = [...by.values()].map((r) => ({ ...r, n: clientCount(r.list) })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const max = Math.max(1, ...rows.map((r) => r.n), clientCount(none));
  const shown = rows.slice(0, 7);
  const rest = rows.slice(7);
  return (
    <ul className="mlist">
      {shown.map((r) => <Meter key={r.name} label={<Who name={r.name} />} tip={r.name} n={r.n} max={max} clients={r.list} color={colors.get(r.name)} />)}
      {rest.length > 0 && <Meter label={`${plural(rest.length, "other")}`} n={clientCount(rest.flatMap((r) => r.list))} max={max} clients={rest.flatMap((r) => r.list)} color="#637381" />}
      {none.length > 0 && <Meter label={empty} n={clientCount(none)} max={max} clients={none} color="#94A3B8" labelStyle={{ color: "var(--ink3)" }} />}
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
  const stageRows = STAGES.map((s) => { const list = all.filter((c) => c.stage === s); return { s, list, n: clientCount(list) }; }).filter((r) => r.n || r.s !== "unsorted");
  const stageMax = Math.max(1, ...stageRows.map((r) => r.n));
  const health = HEALTHS.map((h) => { const list = all.filter((c) => c.healthNow === h); return { h, list, n: clientCount(list) }; });
  const prioRows = [...PRIORITIES.map((k) => ({ k: k as Priority | null, list: all.filter((c) => c.priority === k) })), { k: null, list: all.filter((c) => !c.priority) }]
    .map((x) => ({ ...x, n: clientCount(x.list) }));
  const topRisk = clientCount(all.filter((c) => (c.priority === "p0" || c.priority === "p1") && c.healthNow === "risk"));
  const productRows = PRODUCTS.map((k) => { const list = all.filter((c) => c.products?.includes(k)); return { k, list, n: clientCount(list) }; });
  const productMax = Math.max(1, ...productRows.map((r) => r.n));
  const noProduct = clientCount(all.filter((c) => !c.products?.length));

  // Go-lives in this month and the next five, from each client's go-live date.
  const today = localDate(0);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const list = all.filter((c) => isInProgressStage(c.stage) && c.go_live?.startsWith(key));
    return { key, label: MONTH.format(d), list, n: clientCount(list) };
  });
  const monthMax = Math.max(1, ...months.map((m) => m.n));
  const overdue = all.filter((c) => isInProgressStage(c.stage) && c.go_live && c.go_live < today);

  return (
    <section className="sec">
      <div className="sech">
        <h2>Insights</h2>
      </div>
      <div className="igrid">
        <Card title="Clients by stage" sub={`${plural(clientCount(all), "client")} in total`}>
          <ul className="mlist">
            {stageRows.map(({ s, list, n }) => (
              <Meter key={s} label={s === "unsorted" ? "Not placed yet" : STAGE_LABEL[s as Stage]} n={n} max={stageMax} clients={list} color={STAGE_COLOR[s as Stage]} />
            ))}
          </ul>
        </Card>

        <Card title="Health" sub={`${health[2].n} at risk, ${health[1].n} to watch`}>
          <div className="seg-bar" role="img" aria-label={health.map(({ h, n }) => `${HEALTH_LABEL[h]} ${n}`).join(", ")}>
            {health.filter(({ n }) => n).map(({ h, n }) => (
              <i key={h} style={{ ...v(HEALTH_BAR[h as Health]), flexGrow: n }} />
            ))}
          </div>
          <ul className="mlist">
            {health.map(({ h, list, n }) => (
              <Meter key={h} label={<><span className={`hicon h-${h}`} aria-hidden="true">{HEALTH_ICON[h]}</span>{HEALTH_LABEL[h]}</>} tip={HEALTH_LABEL[h]} n={n} max={Math.max(1, ...health.map((x) => x.n))} clients={list} color={HEALTH_BAR[h]} />
            ))}
          </ul>
        </Card>

        <Card title="Priority" sub={topRisk ? `${plural(topRisk, "P0 or P1 client")} at risk` : "No P0 or P1 client is at risk"}>
          <ul className="mlist">
            {prioRows.map(({ k, list, n }) => (
              <Meter key={k ?? "none"} label={k ? PRIORITY_LABEL[k] : "Not set"} n={n} max={Math.max(1, ...prioRows.map((x) => x.n))} clients={list}
                color={k === "p0" ? "#1F2937" : "#94A3B8"} />
            ))}
          </ul>
        </Card>

        <Card title="Product adoption" sub={noProduct ? `${plural(noProduct, "client")} with no product set yet` : "Clients using or about to use each product"}>
          <ul className="mlist">
            {productRows.map(({ k, list, n }) => (
              <Meter key={k} label={PRODUCT_LABEL[k]} n={n} max={productMax} clients={list} color={PRODUCT_COLOR[k]} />
            ))}
          </ul>
        </Card>

        <Card wide hue="#475569" title="Go-lives ahead" sub={overdue.length ? `${plural(clientCount(overdue), "client")} past the go-live date and not live` : "Clients not live yet, by go-live date: this month and the next five"}>
          <ol className="cols" aria-label="Go-lives by month">
            {months.map((m) => (
              <li key={m.key} className="col-i" tabIndex={m.n ? 0 : -1}>
                <span className="col-n">{m.n || ""}</span>
                <span className="col-b" aria-hidden="true"><i style={{ height: `${(m.n / monthMax) * 100}%` }} /></span>
                <span className="col-l">{m.label}</span>
                <Tip title={m.label} clients={m.list} />
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Implementation owners" sub="Clients each one owns">
          <Load clients={all} pick={(c) => c.productOwner} empty="No owner yet" />
        </Card>

        <Card title="CSMs" sub="Clients each CSM looks after">
          <Load clients={all} pick={(c) => c.csm} empty="No CSM yet (set in the Client list)" />
        </Card>
      </div>
    </section>
  );
}
