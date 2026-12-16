import { useEffect, useState } from "react";
import { STAGE_LABEL, STAGE_TONE, TONE_COLOR, longDate, span } from "@/lib/format";
import type { RadarActions } from "@/lib/store";
import { stageStops, timelineEvents, type EventGroup } from "@/lib/timeline";
import type { Board, ClientHistory, ClientView } from "@/lib/types";
import { PersonName, Tag } from "./ui";

const FILTERS: [EventGroup | "all", string][] = [["all", "All"], ["stage", "Stage changes"], ["work", "Tasks & updates"]];

/** A client's path through the stages, then everything that happened to it, newest first. */
export function ClientTimeline({ client, board, actions, onOpenTask }: {
  client: ClientView; board: Board; actions: RadarActions; onOpenTask: (id: string) => void;
}) {
  const [history, setHistory] = useState<ClientHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<EventGroup | "all">("all");
  const [all, setAll] = useState(false);

  // Reload whenever the board changes, so moves made elsewhere show up here too.
  useEffect(() => {
    let live = true;
    actions.loadHistory(client.id).then(
      (h) => { if (live) { setHistory(h); setError(null); } },
      (e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load the timeline."); },
    );
    return () => { live = false; };
  }, [client.id, board, actions]);

  if (!history) {
    return error ? <p className="formerr" role="alert">{error}</p> : <div className="skel" aria-label="Loading timeline"><i /><i style={{ width: "70%" }} /></div>;
  }

  const stops = stageStops(client, history.activity);
  const events = timelineEvents(client, history, board.people);
  const shown = events.filter((e) => filter === "all" || e.group === filter || (filter === "work" && e.group === "other"));
  const visible = all ? shown : shown.slice(0, 25);
  const now = stops.find((s) => s.current);

  return (
    <>
      <p className="tl-sum">
        {now ? `${STAGE_LABEL[now.stage]}${now.entered != null ? ` since ${longDate(now.entered)}, ${span(Date.now() - now.entered)}` : ""}` : ""}
        {` · ${events.length} ${events.length === 1 ? "event" : "events"}`}
      </p>
      <ol className="stops" aria-label="Time in each stage">
        {stops.map((s) => (
          <li key={s.stage} className={`stop${s.current ? " cur" : ""}${s.visited ? "" : " off"}`}
            style={{ ["--c" as string]: TONE_COLOR[STAGE_TONE[s.stage]] }}>
            <b>{STAGE_LABEL[s.stage]}</b>
            <small>{s.entered != null ? longDate(s.entered).replace(/ \d{4}$/, "") : s.visited ? "Before records" : "Not yet"}</small>
            <small>{s.current ? (s.entered != null ? `${span(s.spent)} so far` : "Now") : s.spent ? span(s.spent) : s.visited ? "" : "—"}</small>
          </li>
        ))}
      </ol>

      <div className="seg sm tl-f" role="group" aria-label="Show">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {l}<em>{k === "all" ? events.length : events.filter((e) => e.group === k || (k === "work" && e.group === "other")).length}</em>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty">{filter === "all" ? "Nothing recorded yet. Moves, changes and daily tasks show here." : "Nothing of this kind yet."}</div>
      ) : (
        <ol className="tl">
          {visible.map((e, i) => {
            const firstOfDay = i === 0 || visible[i - 1].day !== e.day;
            return (
              <li key={e.id} className={`te${firstOfDay ? " first" : ""}`} style={{ ["--c" as string]: TONE_COLOR[e.tone] }}>
                <div className="te-when">{firstOfDay && <b>{longDate(e.day)}</b>}<small>{e.time}</small></div>
                <div className="te-rail" aria-hidden="true"><i /></div>
                <div className="te-body">
                  <p className="te-h">
                    <span className="pill">{e.badge}</span>
                    <span>{e.who && <><PersonName name={e.who} />{" "}</>}{e.title}</span>
                  </p>
                  {e.change && (
                    <p className="chg">
                      <span>{e.change.label}</span>
                      {e.change.from && <s>{e.change.from}</s>}
                      {e.change.from && <span aria-label="to">→</span>}
                      <b>{e.change.to}</b>
                    </p>
                  )}
                  {e.quote && (
                    e.taskId
                      ? <button type="button" className="qt" onClick={() => onOpenTask(e.taskId as string)}>{e.quote}{e.status && <Tag tone={e.status.tone}>{e.status.label}</Tag>}</button>
                      : <p className="qt">“{e.quote}”</p>
                  )}
                  <p className="src">{e.source}{e.note ? ` · ${e.note}` : ""}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {!all && shown.length > visible.length && (
        <button type="button" className="btn" onClick={() => setAll(true)}>Show all {shown.length}</button>
      )}
    </>
  );
}
