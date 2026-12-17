import { useState, type CSSProperties } from "react";
import type { ClientView } from "@/lib/types";
import { HEALTH_LABEL, HEALTH_TONE, MONTH_COLORS, STAGE_LABEL, STAGE_TONE, localDate, logoSrc, shortDate } from "@/lib/format";
import { Empty, Icon, Logo, Tag } from "./ui";
import type { Opener } from "./Radar";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ym = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
const byDate = (a: ClientView, b: ClientView) => (a.go_live ?? "").localeCompare(b.go_live ?? "") || a.name.localeCompare(b.name);

/** Where a date sits on a Jan-Dec track, in %. */
function yearPct(date: string): number {
  const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7)) - 1, d = Number(date.slice(8, 10));
  const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return ((Date.UTC(y, m, d) - start + 43_200_000) / (end - start)) * 100;
}

/**
 * Live clients by their go-live date. Annual: a row per client that went live in the year, a mark on the day.
 * Monthly: the clients that went live in one month. Live clients with no go-live date are listed below.
 */
export function GoLives({ clients, open, q }: { clients: ClientView[]; open: Opener; q: string }) {
  const today = localDate(0);
  const thisYear = Number(today.slice(0, 4)), thisMonth = Number(today.slice(5, 7)) - 1;
  const [mode, setMode] = useState<"year" | "month">("year");
  const [year, setYear] = useState(thisYear);
  const [at, setAt] = useState({ y: thisYear, m: thisMonth });
  const stepMonth = (d: number) => setAt(({ y, m }) => { const t = y * 12 + m + d; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; });
  const undated = clients.filter((c) => !c.go_live);
  const isNow = mode === "year" ? year === thisYear : at.y === thisYear && at.m === thisMonth;

  return (
    <>
      <div className="gl2-bar">
        <div className="seg sm" role="group" aria-label="Go-lives view">
          <button type="button" aria-pressed={mode === "year"} onClick={() => { setMode("year"); setYear(thisYear); }}>Annual</button>
          <button type="button" aria-pressed={mode === "month"} onClick={() => { setMode("month"); setAt({ y: thisYear, m: thisMonth }); }}>Monthly</button>
        </div>
        <div className="gl2-step" style={{ ["--c" as string]: mode === "month" ? MONTH_COLORS[at.m] : "#1D4ED8" } as CSSProperties}>
          <button type="button" className="gl2-arrow prev" onClick={() => (mode === "year" ? setYear((y) => y - 1) : stepMonth(-1))}
            aria-label={mode === "year" ? "Previous year" : "Previous month"}><Icon name="chev" /></button>
          <b aria-live="polite">{mode === "year" ? year : `${MONTH_NAMES[at.m]} ${at.y}`}{isNow && <em>{mode === "year" ? "This year" : "This month"}</em>}</b>
          <button type="button" className="gl2-arrow" onClick={() => (mode === "year" ? setYear((y) => y + 1) : stepMonth(1))}
            aria-label={mode === "year" ? "Next year" : "Next month"}><Icon name="chev" /></button>
        </div>
      </div>
      {!clients.length
        ? <div className="card"><div className="cb"><Empty>{q ? "No live client matches your search." : "No client is live right now."}</Empty></div></div>
        : (
          <div className="card">
            {mode === "year" ? <YearView clients={clients} open={open} year={year} /> : <MonthView clients={clients} open={open} y={at.y} m={at.m} />}
            {undated.length > 0 && (
              <div className="gl2-undated">
                <span>Live, no go-live date yet</span>
                <div>
                  {undated.sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                    <button key={c.id} type="button" className="gl2-chip" onClick={() => open("client", c.id)}>
                      <Logo name={c.name} src={logoSrc(c)} />{c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
    </>
  );
}

/** One month: the live clients that went live in it, by date. */
function MonthView({ clients, open, y, m }: { clients: ClientView[]; open: Opener; y: number; m: number }) {
  const list = clients.filter((c) => c.go_live?.startsWith(ym(y, m))).sort(byDate);
  if (!list.length) return <div className="cb"><Empty>No live client went live in {MONTH_NAMES[m]} {y}.</Empty></div>;
  return (
    <div className="gl2-list">
      {list.map((c) => (
        <button key={c.id} type="button" className="gl2-item" onClick={() => open("client", c.id)} style={{ ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>
          <span className="gl2-day"><b>{Number(c.go_live!.slice(8, 10))}</b><small>{MONTHS[m]}</small></span>
          <Logo name={c.name} src={logoSrc(c)} />
          <span className="gl2-it-main">
            <b>{c.name}</b>
            <small>{[c.productOwner && `Implementation: ${c.productOwner.name}`, c.csm && `CSM: ${c.csm.name}`, c.cycle_month && `Cycle: ${c.cycle_month}`].filter(Boolean).join(" · ") || "No owner or CSM yet"}</small>
          </span>
          <span className="gl2-it-tags">
            <Tag tone={STAGE_TONE[c.stage]}>{STAGE_LABEL[c.stage]}</Tag>
            {c.health !== "good" && <Tag tone={HEALTH_TONE[c.health]}>{HEALTH_LABEL[c.health]}</Tag>}
          </span>
        </button>
      ))}
    </div>
  );
}

/** One year: a row per live client that went live in it, on a Jan-Dec track; the dashed line is today. */
function YearView({ clients, open, year }: { clients: ClientView[]; open: Opener; year: number }) {
  const today = localDate(0);
  const rows = clients.filter((c) => c.go_live?.startsWith(`${year}-`)).sort(byDate);
  const other = clients.filter((c) => c.go_live && !c.go_live.startsWith(`${year}-`)).length;
  const thisYear = Number(today.slice(0, 4)), thisMonth = Number(today.slice(5, 7)) - 1;
  return (
    <>
      {rows.length === 0
        ? <div className="cb"><Empty>No live client went live in {year}.</Empty></div>
        : (
          <div className="gl2">
            {rows.map((c) => {
              const m = Number(c.go_live!.slice(5, 7)) - 1;
              const x = yearPct(c.go_live!);
              return (
                <div key={c.id} className="gl2-row">
                  <button type="button" className="gl2-who" onClick={() => open("client", c.id)}>
                    <Logo name={c.name} src={logoSrc(c)} />
                    <span>{c.name}</span>
                    {c.health !== "good" && <Tag tone={HEALTH_TONE[c.health]}>{HEALTH_LABEL[c.health]}</Tag>}
                  </button>
                  <div className="gl2-trk">
                    {year === thisYear && <span className="gl2-now" style={{ left: `${yearPct(today)}%` }} />}
                    <span className={`gl2-mk${x > 70 ? " r" : ""}`} style={{ left: `${x}%`, ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>
                      <i /><em>{shortDate(c.go_live)}</em>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      <div className="gl2-ticks" aria-hidden="true">
        <span>{other > 0 ? `${other} went live in other years` : ""}</span>
        <div>
          {MONTHS.map((n, m) => (
            <span key={n} className={year === thisYear && m === thisMonth ? "now" : undefined}
              style={{ left: `${((m + 0.5) / 12) * 100}%`, ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>{n}</span>
          ))}
        </div>
      </div>
    </>
  );
}
