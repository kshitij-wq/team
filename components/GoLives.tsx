import { useState, type CSSProperties } from "react";
import type { ClientView } from "@/lib/types";
import { isLiveStage } from "@/lib/types";
import { HEALTH_COLOR, HEALTH_LABEL, HEALTH_TONE, STAGE_COLOR, STAGE_LABEL, STAGE_TONE, clientCount, cycleMonths, localDate, logoSrc, shortDate } from "@/lib/format";
import { Empty, Icon, Logo, Tag } from "./ui";
import type { Opener } from "./Radar";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * When a client goes live, as month marks: its go-live date if it has one (that day), otherwise its cycle month(s)
 * ("May & October" gives two). Most live clients have a cycle month but no go-live date.
 */
type Mark = { m: number; day?: number; date?: string };
function marks(c: ClientView): Mark[] {
  if (c.go_live) return [{ m: Number(c.go_live.slice(5, 7)) - 1, day: Number(c.go_live.slice(8, 10)), date: c.go_live }];
  return cycleMonths(c.cycle_month).map((m) => ({ m }));
}
/** The year chart starts two months back, so recent go-lives show and the next ten months follow ("Oct → Sep ’27"). */
const startOf = (today: string) => Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 - 2;
/** A mark's place on that chart in months from its start (0-12; dated marks outside it are pinned to an end). */
function pos(k: Mark, start: number): number {
  if (!k.date) return (((k.m - (start % 12)) % 12) + 12) % 12 + 0.5; // a cycle month comes round every year
  const y = Number(k.date.slice(0, 4));
  const i = y * 12 + k.m - start;
  return Math.min(12, Math.max(0, i + ((k.day ?? 1) - 0.5) / daysIn(k.m, y)));
}
const firstMonth = (c: ClientView, start: number) => Math.min(...marks(c).map((k) => pos(k, start)), 99);
/** Marks by state: live filled navy, on the way outlined in its stage colour, past the date and not live red. */
const markColor = (c: ClientView, k?: Mark, today?: string) =>
  isLiveStage(c.stage) ? STAGE_COLOR.cycle_live : k?.date && today && k.date < today ? HEALTH_COLOR.risk : STAGE_COLOR[c.stage];
const label = (k: Mark) => (k.date ? shortDate(k.date) : MONTHS[k.m]); // shortDate adds the year when it isn't this one
const daysIn = (m: number, y: number) => new Date(y, m + 1, 0).getDate();

/** "Live" for clients in Cycle live, Mid-year cycle or Bonus cycle, otherwise the stage they're in on the way. */
const StateTag = ({ c }: { c: ClientView }) =>
  isLiveStage(c.stage) ? <Tag tone={3}>Live</Tag> : <Tag tone={STAGE_TONE[c.stage]}>{STAGE_LABEL[c.stage]}</Tag>;

/**
 * Go-lives for clients live now and on their way. Annual: every client on a Jan-Dec track, marked in the month
 * it goes live. Monthly: that month's cohort, on a track by week, then the list.
 */
export function GoLives({ clients, open, q }: { clients: ClientView[]; open: Opener; q: string }) {
  const today = localDate(0);
  const year = Number(today.slice(0, 4)), thisMonth = Number(today.slice(5, 7)) - 1;
  const [mode, setMode] = useState<"year" | "month">("year");
  const [m, setM] = useState(thisMonth);
  const start = startOf(today);
  const placed = clients.filter((c) => marks(c).length).sort((a, b) => firstMonth(a, start) - firstMonth(b, start) || a.name.localeCompare(b.name));
  const unplaced = clients.filter((c) => !marks(c).length).sort((a, b) => a.name.localeCompare(b.name));
  const cohort = placed.filter((c) => marks(c).some((k) => k.m === m));
  const rows = mode === "year" ? placed : cohort;
  const liveN = clientCount(rows.filter((c) => isLiveStage(c.stage))), goingN = clientCount(rows.filter((c) => !isLiveStage(c.stage)));
  const where = mode === "year" ? "these 12 months" : MONTH_NAMES[m];

  return (
    <>
      <div className="gl2-bar">
        <div className="seg sm" role="group" aria-label="Go-lives view">
          <button type="button" aria-pressed={mode === "year"} onClick={() => setMode("year")}>Annual</button>
          <button type="button" aria-pressed={mode === "month"} onClick={() => { setMode("month"); setM(thisMonth); }}>Monthly</button>
        </div>
        {mode === "month" && (
          <div className="gl2-step">
            <button type="button" className="gl2-arrow prev" onClick={() => setM((x) => (x + 11) % 12)} aria-label="Previous month"><Icon name="chev" /></button>
            <b aria-live="polite">{MONTH_NAMES[m]}{m === thisMonth && <em>This month</em>}</b>
            <button type="button" className="gl2-arrow" onClick={() => setM((x) => (x + 1) % 12)} aria-label="Next month"><Icon name="chev" /></button>
          </div>
        )}
        <div className="gl2-key" aria-label="Key">
          <span><i className="live" />Live</span>
          <span><i />Going live</span>
          {mode === "month" && <span><i className="cyc" />Cycle month, no date</span>}
          <span><i className="today" />Today</span>
        </div>
      </div>

      <div className="card">
        {rows.length === 0
          ? <div className="cb"><Empty>{q ? "No client matches your search." : mode === "year" ? "No client has a go-live date or cycle month yet." : `No client goes live in ${MONTH_NAMES[m]}.`}</Empty></div>
          : (
            <>
              {mode === "year"
                ? <YearChart rows={rows} year={year} today={today} open={open} />
                : <MonthChart rows={rows} m={m} year={year} today={today} open={open} />}
              <div className="gl2-sum">{liveN} live · {goingN} going live in {where}{rows.length > 10 && <span className="gl2-more"> · showing 10 at a time, scroll the chart for the other {rows.length - 10}</span>}</div>
              {mode === "month" && <List rows={rows} m={m} year={year} open={open} />}
            </>
          )}
        {unplaced.length > 0 && (
          <div className="gl2-undated">
            <span>No go-live date or cycle month yet</span>
            <div>
              {unplaced.map((c) => (
                <button key={c.id} type="button" className="gl2-chip" onClick={() => open("client", c.id)}>
                  <Logo name={c.name} src={logoSrc(c)} />{c.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** A client's name, logo and health, opening the client. */
function Who({ c, open }: { c: ClientView; open: Opener }) {
  return (
    <button type="button" className="gl2-who" onClick={() => open("client", c.id)}>
      <Logo name={c.name} src={logoSrc(c)} />
      <span>{c.name}</span>
      {c.healthNow !== "good" && <Tag tone={HEALTH_TONE[c.healthNow]}>{HEALTH_LABEL[c.healthNow]}</Tag>}
    </button>
  );
}

/** Every client on a 12-month track from two months back: a mark on the go-live day, or in the middle of each cycle month. */
function YearChart({ rows, today, open }: { rows: ClientView[]; year: number; today: string; open: Opener }) {
  const start = startOf(today);
  const at = (k: Mark) => (pos(k, start) / 12) * 100;
  const now = (pos({ m: Number(today.slice(5, 7)) - 1, day: Number(today.slice(8, 10)), date: today }, start) / 12) * 100;
  const ticks = Array.from({ length: 12 }, (_, i) => { const m = (start + i) % 12; const y = Math.floor((start + i) / 12); return { i, m, label: m === 0 ? `${MONTHS[m]} ’${String(y).slice(2)}` : MONTHS[m] }; });
  return (
    <>
      <div className="gl2">
        {rows.map((c) => (
          <div key={c.id} className="gl2-row">
            <Who c={c} open={open} />
            <div className="gl2-trk">
              {MONTHS.slice(1).map((_, i) => <span key={i} className="gl2-grid" style={{ left: `${((i + 1) / 12) * 100}%` }} />)}
              <span className="gl2-now" style={{ left: `${now}%` }} />
              {marks(c).map((k) => {
                const x = at(k);
                return (
                  <span key={`${k.m}-${k.day ?? ""}`} className={`gl2-mk${x > 70 ? " r" : ""}${isLiveStage(c.stage) ? " live" : ""}`}
                    style={{ left: `${x}%`, ["--c" as string]: markColor(c, k, today) } as CSSProperties}>
                    <i /><em>{label(k)}</em>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="gl2-ticks" aria-hidden="true">
        <span />
        <div>
          {ticks.map((t) => (
            <span key={t.i} className={t.i === 2 ? "now" : undefined} style={{ left: `${((t.i + 0.5) / 12) * 100}%` }}>{t.label}</span>
          ))}
        </div>
      </div>
    </>
  );
}

/** One month's cohort on a track by week: dated clients on their day, cycle-month clients as a band across the month. */
function MonthChart({ rows, m, year, today, open }: { rows: ClientView[]; m: number; year: number; today: string; open: Opener }) {
  const days = daysIn(m, year);
  const weeks: { start: number; end: number }[] = [];
  for (let s = 1; s <= days; s += 7) weeks.push({ start: s, end: Math.min(s + 6, days) });
  const nowDay = Number(today.slice(5, 7)) - 1 === m ? Number(today.slice(8, 10)) : 0;
  const x = (day: number) => ((day - 0.5) / days) * 100;
  return (
    <>
      <div className="gl2">
        {rows.map((c) => {
          const k = marks(c).find((mk) => mk.m === m)!;
          return (
            <div key={c.id} className="gl2-row">
              <Who c={c} open={open} />
              <div className="gl2-trk">
                {weeks.slice(1).map((w) => <span key={w.start} className="gl2-grid" style={{ left: `${((w.start - 1) / days) * 100}%` }} />)}
                {nowDay > 0 && <span className="gl2-now" style={{ left: `${x(nowDay)}%` }} />}
                {k.day != null
                  ? (
                    <span className={`gl2-mk${x(k.day) > 70 ? " r" : ""}${isLiveStage(c.stage) ? " live" : ""}`} style={{ left: `${x(k.day)}%`, ["--c" as string]: markColor(c, k, today) } as CSSProperties}>
                      <i /><em>{label(k)}</em>
                    </span>
                  )
                  : <span className={`gl2-band${isLiveStage(c.stage) ? " live" : ""}`} style={{ ["--c" as string]: markColor(c) } as CSSProperties}><em>Cycle in {MONTHS[m]}</em></span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="gl2-ticks" aria-hidden="true">
        <span />
        <div className="weeks">
          {weeks.map((w, i) => (
            <span key={w.start} className={nowDay >= w.start && nowDay <= w.end ? "now" : undefined}
              style={{ left: `${(((w.start - 1 + w.end) / 2) / days) * 100}%` }}>
              <b className="wk-l">Week {i + 1}</b><b className="wk-s">W{i + 1}</b>
              <small>{w.start}–{w.end}</small>
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/** The cohort as a list: day badge (or the month), name, owner and CSM, live or the stage on the way. */
function List({ rows, m, year, open }: { rows: ClientView[]; m: number; year: number; open: Opener }) {
  return (
    <div className="gl2-list">
      {rows.map((c) => {
        const k = marks(c).find((mk) => mk.m === m)!;
        return (
          <button key={c.id} type="button" className="gl2-item" onClick={() => open("client", c.id)} style={{ ["--c" as string]: markColor(c) } as CSSProperties}>
            <span className={`gl2-day${isLiveStage(c.stage) ? " live" : ""}`}>
              {k.day != null ? <><b>{k.day}</b><small>{MONTHS[m]}{k.date && !k.date.startsWith(`${year}-`) ? ` ${k.date.slice(2, 4)}` : ""}</small></> : <><b className="mo">{MONTHS[m]}</b><small>cycle</small></>}
            </span>
            <Logo name={c.name} src={logoSrc(c)} />
            <span className="gl2-it-main">
              <b>{c.name}</b>
              <small>{[c.productOwner && `Implementation: ${c.productOwner.name}`, c.csm && `CSM: ${c.csm.name}`, c.cycle_month && `Cycle: ${c.cycle_month}`].filter(Boolean).join(" · ") || "No owner or CSM yet"}</small>
            </span>
            <span className="gl2-it-tags">
              <StateTag c={c} />
              {c.healthNow !== "good" && <Tag tone={HEALTH_TONE[c.healthNow]}>{HEALTH_LABEL[c.healthNow]}</Tag>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
