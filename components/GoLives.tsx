import { useState, type CSSProperties } from "react";
import type { ClientView } from "@/lib/types";
import { isLiveStage } from "@/lib/types";
import { HEALTH_LABEL, HEALTH_TONE, MONTH_COLORS, STAGE_LABEL, STAGE_TONE, localDate, logoSrc, shortDate } from "@/lib/format";
import { Empty, Icon, Logo, Tag } from "./ui";
import type { Opener } from "./Radar";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ym = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
const byDate = (a: ClientView, b: ClientView) => (a.go_live ?? "").localeCompare(b.go_live ?? "") || a.name.localeCompare(b.name);
const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/** A span of time on a track: where a date sits in it (%), and the labels along the bottom. */
type Span = { weeks?: boolean; from: number; to: number; lines: number[]; ticks: { at: number; label: string; short?: string; sub?: string; color: string; now?: boolean }[] };
const pct = (s: Span, d: string) => ((utc(d) + 43_200_000 - s.from) / (s.to - s.from)) * 100; // the middle of the day

function yearSpan(y: number, today: string): Span {
  const from = Date.UTC(y, 0, 1), to = Date.UTC(y + 1, 0, 1), now = today.startsWith(`${y}-`) ? Number(today.slice(5, 7)) - 1 : -1;
  const lines = MONTHS.slice(1).map((_, i) => ((Date.UTC(y, i + 1, 1) - from) / (to - from)) * 100);
  return { from, to, lines, ticks: MONTHS.map((label, m) => ({ at: ((Date.UTC(y, m, 1) - from + (Date.UTC(y, m + 1, 1) - Date.UTC(y, m, 1)) / 2) / (to - from)) * 100, label, color: MONTH_COLORS[m], now: m === now })) };
}

/** A month split into weeks of 7 days: 1–7, 8–14, 15–21, 22–28, 29–end. */
function monthSpan(y: number, m: number, today: string): Span {
  const from = Date.UTC(y, m, 1), to = Date.UTC(y, m + 1, 1), days = (to - from) / 86_400_000;
  const nowDay = today.startsWith(ym(y, m)) ? Number(today.slice(8, 10)) : 0;
  const ticks = [], lines = [];
  for (let start = 1, w = 1; start <= days; start += 7, w++) {
    if (start > 1) lines.push(((start - 1) / days) * 100);
    const end = Math.min(start + 6, days);
    ticks.push({ at: (((start - 1 + end) / 2) / days) * 100, label: `Week ${w}`, short: `W${w}`, sub: `${start}–${end}`, color: MONTH_COLORS[m], now: nowDay >= start && nowDay <= end });
  }
  return { weeks: true, from, to, lines, ticks };
}

/** "Live" for clients in Cycle live or Bonus cycle, otherwise the stage they're in on the way. */
const StateTag = ({ c }: { c: ClientView }) =>
  isLiveStage(c.stage) ? <Tag tone={4}>Live</Tag> : <Tag tone={STAGE_TONE[c.stage]}>{STAGE_LABEL[c.stage]}</Tag>;

/**
 * Go-lives by go-live date, for clients live now and clients on their way (Onboarding to Prod refresh).
 * Annual: a chart of the year by month, then the list. Monthly: a chart of the month by week, then the list.
 */
export function GoLives({ clients, open, q }: { clients: ClientView[]; open: Opener; q: string }) {
  const today = localDate(0);
  const thisYear = Number(today.slice(0, 4)), thisMonth = Number(today.slice(5, 7)) - 1;
  const [mode, setMode] = useState<"year" | "month">("year");
  const [year, setYear] = useState(thisYear);
  const [at, setAt] = useState({ y: thisYear, m: thisMonth });
  const stepMonth = (d: number) => setAt(({ y, m }) => { const t = y * 12 + m + d; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; });
  const isNow = mode === "year" ? year === thisYear : at.y === thisYear && at.m === thisMonth;

  const prefix = mode === "year" ? `${year}-` : ym(at.y, at.m);
  const shown = clients.filter((c) => c.go_live?.startsWith(prefix)).sort(byDate);
  const span = mode === "year" ? yearSpan(year, today) : monthSpan(at.y, at.m, today);
  const period = mode === "year" ? String(year) : `${MONTH_NAMES[at.m]} ${at.y}`;
  const undated = clients.filter((c) => !c.go_live && isLiveStage(c.stage)).sort((a, b) => a.name.localeCompare(b.name));
  const liveN = shown.filter((c) => isLiveStage(c.stage)).length;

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
          <b aria-live="polite">{period}{isNow && <em>{mode === "year" ? "This year" : "This month"}</em>}</b>
          <button type="button" className="gl2-arrow" onClick={() => (mode === "year" ? setYear((y) => y + 1) : stepMonth(1))}
            aria-label={mode === "year" ? "Next year" : "Next month"}><Icon name="chev" /></button>
        </div>
        <div className="gl2-key" aria-label="Key">
          <span><i className="live" />Live</span>
          <span><i />Going live</span>
          <span><i className="today" />Today</span>
        </div>
      </div>

      <div className="card">
        {shown.length === 0
          ? <div className="cb"><Empty>{q ? "No client matches your search." : `No client went live or is due to go live in ${period}.`}</Empty></div>
          : (
            <>
              <Chart rows={shown} span={span} today={today} open={open} />
              <div className="gl2-sum">{liveN} live · {shown.length - liveN} going live in {period}</div>
              <List rows={shown} open={open} />
            </>
          )}
        {undated.length > 0 && (
          <div className="gl2-undated">
            <span>Live, no go-live date yet</span>
            <div>
              {undated.map((c) => (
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

/** A row per client on the span's track: a mark on its go-live day (filled once live), the dashed line is today. */
function Chart({ rows, span, today, open }: { rows: ClientView[]; span: Span; today: string; open: Opener }) {
  const t = utc(today);
  const nowX = t >= span.from && t < span.to ? pct(span, today) : null;
  return (
    <>
      <div className="gl2">
        {rows.map((c) => {
          const x = pct(span, c.go_live!);
          const m = Number(c.go_live!.slice(5, 7)) - 1;
          return (
            <div key={c.id} className="gl2-row">
              <button type="button" className="gl2-who" onClick={() => open("client", c.id)}>
                <Logo name={c.name} src={logoSrc(c)} />
                <span>{c.name}</span>
                {c.health !== "good" && <Tag tone={HEALTH_TONE[c.health]}>{HEALTH_LABEL[c.health]}</Tag>}
              </button>
              <div className="gl2-trk">
                {span.lines.map((l) => <span key={l} className="gl2-grid" style={{ left: `${l}%` }} />)}
                {nowX != null && <span className="gl2-now" style={{ left: `${nowX}%` }} />}
                <span className={`gl2-mk${x > 70 ? " r" : ""}${isLiveStage(c.stage) ? " live" : ""}`} style={{ left: `${x}%`, ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>
                  <i /><em>{shortDate(c.go_live)}</em>
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="gl2-ticks" aria-hidden="true">
        <span />
        <div className={span.weeks ? "weeks" : undefined}>
          {span.ticks.map((k) => (
            <span key={k.label} className={k.now ? "now" : undefined} style={{ left: `${k.at}%`, ["--c" as string]: k.color } as CSSProperties}>
              {k.short ? <><b className="wk-l">{k.label}</b><b className="wk-s">{k.short}</b></> : k.label}
              {k.sub && <small>{k.sub}</small>}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/** The same clients as a list, by date: day badge, name, owner and CSM, live or the stage on the way. */
function List({ rows, open }: { rows: ClientView[]; open: Opener }) {
  return (
    <div className="gl2-list">
      {rows.map((c) => {
        const m = Number(c.go_live!.slice(5, 7)) - 1;
        return (
          <button key={c.id} type="button" className="gl2-item" onClick={() => open("client", c.id)} style={{ ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>
            <span className={`gl2-day${isLiveStage(c.stage) ? " live" : ""}`}><b>{Number(c.go_live!.slice(8, 10))}</b><small>{MONTHS[m]}</small></span>
            <Logo name={c.name} src={logoSrc(c)} />
            <span className="gl2-it-main">
              <b>{c.name}</b>
              <small>{[c.productOwner && `Implementation: ${c.productOwner.name}`, c.csm && `CSM: ${c.csm.name}`].filter(Boolean).join(" · ") || "No owner or CSM yet"}</small>
            </span>
            <span className="gl2-it-tags">
              <StateTag c={c} />
              {c.health !== "good" && <Tag tone={HEALTH_TONE[c.health]}>{HEALTH_LABEL[c.health]}</Tag>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
