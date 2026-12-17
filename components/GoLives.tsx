import { useState, type CSSProperties } from "react";
import type { ClientView } from "@/lib/types";
import { HEALTH_LABEL, HEALTH_TONE, MONTH_COLORS, STAGE_LABEL, STAGE_TONE, cycleMonths, localDate, logoSrc } from "@/lib/format";
import { Empty, Icon, Logo, Tag } from "./ui";
import type { Opener } from "./Radar";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Where a month's middle sits on the track, in %. */
const mid = (m: number) => ((m + 0.5) / 12) * 100;

/**
 * Live clients, one row each, on a Jan-Dec track: a mark on every month their cycle runs ("May & October"
 * gets two), coloured by month. The dashed line is today. Soonest upcoming cycle first, so it never goes stale.
 */
export function GoLives({ clients, open, q }: { clients: ClientView[]; open: Opener; q: string }) {
  const thisMonth = Number(localDate(0).slice(5, 7)) - 1;
  const [mode, setMode] = useState<"year" | "month">("year");
  const [pick, setPick] = useState(thisMonth);
  const step = (d: number) => setPick((m) => (m + d + 12) % 12);
  return (
    <>
      <div className="gl2-bar">
        <div className="seg sm" role="group" aria-label="Go-lives view">
          <button type="button" aria-pressed={mode === "year"} onClick={() => setMode("year")}>Annual</button>
          <button type="button" aria-pressed={mode === "month"} onClick={() => { setMode("month"); setPick(thisMonth); }}>Monthly</button>
        </div>
        {mode === "month" && (
          <div className="gl2-step" style={{ ["--c" as string]: MONTH_COLORS[pick] } as CSSProperties}>
            <button type="button" className="gl2-arrow prev" onClick={() => step(-1)} aria-label="Previous month"><Icon name="chev" /></button>
            <b aria-live="polite">{MONTH_NAMES[pick]}{pick === thisMonth && <em>This month</em>}</b>
            <button type="button" className="gl2-arrow" onClick={() => step(1)} aria-label="Next month"><Icon name="chev" /></button>
          </div>
        )}
      </div>
      {!clients.length
        ? <div className="card"><div className="cb"><Empty>{q ? "No live client matches your search." : "No client is live right now."}</Empty></div></div>
        : mode === "year" ? <YearView clients={clients} open={open} /> : <MonthView clients={clients} open={open} month={pick} />}
    </>
  );
}

/** One month: the live clients whose cycle runs then. */
function MonthView({ clients, open, month }: { clients: ClientView[]; open: Opener; month: number }) {
  const list = clients.filter((c) => cycleMonths(c.cycle_month).includes(month)).sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) return <div className="card"><div className="cb"><Empty>No live client has its cycle in {MONTH_NAMES[month]}.</Empty></div></div>;
  return (
    <div className="card gl2-list">
      {list.map((c) => (
        <button key={c.id} type="button" className="gl2-item" onClick={() => open("client", c.id)}>
          <Logo name={c.name} src={logoSrc(c)} />
          <span className="gl2-it-main">
            <b>{c.name}</b>
            <small>{[c.cycle_month, c.productOwner && `Implementation: ${c.productOwner.name}`, c.csm && `CSM: ${c.csm.name}`].filter(Boolean).join(" · ")}</small>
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

/** The year: a row per live client on a Jan-Dec track. */
function YearView({ clients, open }: { clients: ClientView[]; open: Opener }) {
  const today = localDate(0);
  const month = Number(today.slice(5, 7)) - 1;
  const day = Number(today.slice(8, 10));
  const daysIn = new Date(Number(today.slice(0, 4)), month + 1, 0).getDate();
  const now = ((month + (day - 1) / daysIn) / 12) * 100;
  // Months until the next cycle, counting this month as 0; clients with no cycle month go last.
  const next = (c: ClientView) => Math.min(...cycleMonths(c.cycle_month).map((m) => (m - month + 12) % 12), 99);
  const rows = [...clients].sort((a, b) => next(a) - next(b) || a.name.localeCompare(b.name));

  return (
    <div className="card">
      <div className="gl2">
        {rows.map((c) => {
          const ms = cycleMonths(c.cycle_month);
          return (
            <div key={c.id} className="gl2-row">
              <button type="button" className="gl2-who" onClick={() => open("client", c.id)}>
                <Logo name={c.name} src={logoSrc(c)} />
                <span>{c.name}</span>
                {c.health !== "good" && <Tag tone={HEALTH_TONE[c.health]}>{HEALTH_LABEL[c.health]}</Tag>}
              </button>
              <div className="gl2-trk">
                <span className="gl2-now" style={{ left: `${now}%` }} />
                {ms.length === 0 && <span className="gl2-none">No cycle month yet</span>}
                {ms.map((m) => (
                  <span key={m} className={`gl2-mk${m >= 8 ? " r" : ""}`} style={{ left: `${mid(m)}%`, ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>
                    <i /><em>{m === month ? "This month" : MONTHS[m]}</em>
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="gl2-ticks" aria-hidden="true">
        <span />
        <div>
          {MONTHS.map((n, m) => (
            <span key={n} className={m === month ? "now" : undefined} style={{ left: `${mid(m)}%`, ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>{n}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
