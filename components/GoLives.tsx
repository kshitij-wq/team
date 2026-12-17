import type { CSSProperties } from "react";
import type { ClientView } from "@/lib/types";
import { HEALTH_LABEL, MONTH_COLORS, STAGE_LABEL, cycleMonths, localDate, logoSrc } from "@/lib/format";
import { Empty, Logo } from "./ui";
import type { Opener } from "./Radar";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A live client's logo on the timeline; a ring marks Watch or At risk, and the name shows on hover. */
function Mark({ c, open }: { c: ClientView; open: Opener }) {
  const label = `${c.name} · ${STAGE_LABEL[c.stage]}${c.health !== "good" ? ` · ${HEALTH_LABEL[c.health]}` : ""}`;
  return (
    <button type="button" className={`gl-mark h-${c.health}`} onClick={() => open("client", c.id)} aria-label={label}>
      <Logo name={c.name} src={logoSrc(c)} />
      <span className="gl-tip" aria-hidden="true">{label}</span>
    </button>
  );
}

/**
 * The live clients on a year timeline: each sits in the month its cycle runs ("May & October" sits in both),
 * so it follows the data and never goes stale. This month is highlighted.
 */
export function GoLives({ clients, open, q }: { clients: ClientView[]; open: Opener; q: string }) {
  const now = Number(localDate(0).slice(5, 7)) - 1;
  const byMonth = MONTHS.map((_, m) => clients.filter((c) => cycleMonths(c.cycle_month).includes(m)));
  const undated = clients.filter((c) => !cycleMonths(c.cycle_month).length);
  const most = Math.max(1, ...byMonth.map((l) => l.length));
  if (!clients.length) {
    return <div className="card"><div className="cb"><Empty>{q ? "No live client matches your search." : "No client is live right now."}</Empty></div></div>;
  }
  return (
    <div className="card gl">
      <div className="gl-scroll">
        <ol className="gl-months" style={{ ["--rows" as string]: most } as CSSProperties}>
          {MONTHS.map((name, m) => (
            <li key={name} className={`gl-m${m === now ? " now" : ""}`} style={{ ["--c" as string]: MONTH_COLORS[m] } as CSSProperties}>
              <div className="gl-stack">
                {byMonth[m].map((c) => <Mark key={c.id} c={c} open={open} />)}
              </div>
              <span className="gl-axis" aria-hidden="true"><i /></span>
              <span className="gl-name">{name}{m === now && <em>Now</em>}</span>
              <span className="gl-n">{byMonth[m].length ? `${byMonth[m].length} live` : ""}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="gl-foot">
        {undated.length > 0 && (
          <div className="gl-undated">
            <span>No cycle month yet</span>
            <div className="gl-row">{undated.map((c) => <Mark key={c.id} c={c} open={open} />)}</div>
          </div>
        )}
        <div className="gl-key" aria-label="Key">
          <span><i className="h-watch" />Watch</span>
          <span><i className="h-risk" />At risk</span>
        </div>
      </div>
    </div>
  );
}
