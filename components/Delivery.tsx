import { useEffect, useState, type CSSProperties } from "react";
import type { Board, Thread } from "@/lib/types";
import { localDate, logoSrc } from "@/lib/format";
import {
  T_COLOR, T_LABEL, dayNum, daysLate, fmt, isPlanned, isRunning, isStale, liveT, noteAge, plural, slipDays, threadLabel, waitingDays, waitsFor, weight,
} from "@/lib/threads";
import type { Panel } from "./Drawer";
import { Icon, Logo } from "./ui";

const tint = (c: string) => ({ ["--c" as string]: c }) as CSSProperties;
const days = (n: number) => plural(n, "day");
type Filter = "risk" | "watch" | "waiting" | "stale" | "ending";
type Group = "health" | "owner" | "stage";

/** Every stage running at every client, worst first: the delivery head's Monday list. */
export function Delivery({ board, q, match, onSearch, onPanel }: {
  board: Board; q: string; match: (...xs: unknown[]) => boolean; onSearch: (v: string) => void; onPanel: (p: Panel) => void;
}) {
  const today = localDate(0);
  // Filters live in the link ("#delivery?f=risk&g=owner"), so a view can be bookmarked or shared.
  const param = (k: string) => new URLSearchParams(typeof window !== "undefined" ? window.location.hash.split("?")[1] ?? "" : "").get(k);
  const [filter, setFilter] = useState<Filter | null>(() => (["risk", "watch", "waiting", "stale", "ending"].includes(param("f") ?? "") ? param("f") as Filter : null));
  const [group, setGroup] = useState<Group>(() => (["owner", "stage"].includes(param("g") ?? "") ? param("g") as Group : "health"));
  useEffect(() => {
    const qs = new URLSearchParams();
    if (filter) qs.set("f", filter);
    if (group !== "health") qs.set("g", group);
    const next = `#delivery${qs.toString() ? `?${qs}` : ""}`;
    const at = window.location.hash;
    // Only while still on Delivery: a late run must not pull someone back from the page they just opened.
    // History.prototype, not window.history: Next patches the latter, stores the URL as its own and later writes it back over the next page's link.
    if (at.startsWith("#delivery") && at !== next) History.prototype.replaceState.call(window.history, window.history.state, "", next);
  }, [filter, group]);
  const [showAll, setShowAll] = useState(false);
  const all = board.threads ?? [];
  const client = (t: Thread) => board.clients.find((c) => c.id === t.client_id);
  const person = (id: string | null) => board.people.find((p) => p.id === id);
  const running = all.filter((t) => isRunning(t, today));
  const planned = all.filter((t) => !t.done_on && isPlanned(t, today)).length;
  const w = (t: Thread) => weight(t, all, today);
  const ending = (t: Thread) => !!t.go_live && !liveT(t.stage) && t.go_live >= today && dayNum(t.go_live) - dayNum(today) <= 14;
  const tests: Record<Filter, (t: Thread) => boolean> = {
    risk: (t) => w(t) >= 3, watch: (t) => w(t) === 2, waiting: (t) => t.waiting_on === "client" && waitingDays(t, today) >= 5,
    stale: (t) => isStale(t, today), ending,
  };
  const tiles: [Filter, string, string][] = [
    ["risk", "At risk", "late, at risk or can't finish in time"], ["watch", "Watch", "could slip"],
    ["waiting", "Waiting on client 5+ days", "chase today"], ["stale", "Note older than 7 days", "ask for one"], ["ending", "Ending in 14 days", "go-lives and sign-offs"],
  ];
  const list = running
    .filter((t) => (!filter || tests[filter](t)) && match(client(t)?.name, threadLabel(t), person(t.product_owner_id)?.name, t.next_step))
    .sort((a, b) => w(b) - w(a) || daysLate(b, today) - daysLate(a, today) || (a.go_live ?? "9").localeCompare(b.go_live ?? "9"));
  const clients = new Set(running.map((t) => t.client_id)).size;

  const groups: { key: string; title: string; dot?: string; rows: Thread[]; fold?: boolean }[] =
    group === "health" ? [
      { key: "risk", title: "At risk", dot: "#BE123C", rows: list.filter((t) => w(t) >= 3) },
      { key: "watch", title: "Watch", dot: "#B45309", rows: list.filter((t) => w(t) === 2) },
      { key: "ok", title: "On track", dot: "#15803D", rows: list.filter((t) => w(t) < 2), fold: !filter && !q },
    ] : group === "owner"
      ? [...new Set(list.map((t) => t.product_owner_id ?? ""))].map((id) => ({ key: id || "none", title: person(id)?.name ?? "No owner yet", rows: list.filter((t) => (t.product_owner_id ?? "") === id) }))
        .sort((a, b) => a.title.localeCompare(b.title))
      : [...new Set(list.map((t) => t.stage))].map((s) => ({ key: s, title: T_LABEL[s], dot: T_COLOR[s], rows: list.filter((t) => t.stage === s) }));

  return (
    <>
      <div className="phd">
        <div><h2 role="heading" aria-level={1}>Delivery</h2></div>
        <div>
          <p>{plural(running.length, "stage")} running at {plural(clients, "client")}{planned ? `, ${planned} planned` : ""}. Worst first, so the weekly review starts at the top.</p>
          <div className="acts">
            <label className="search">
              <Icon name="search" />
              <input className="in" type="search" placeholder="Client, stage, owner, next step  ( / )" aria-label="Search stages" value={q} onChange={(e) => onSearch(e.target.value)} />
            </label>
          </div>
        </div>
      </div>
      {board.threads == null && <div className="empty">Stages with dates need one database step: run the threads SQL in Supabase.</div>}

      <div className="dv-tiles" role="group" aria-label="Show only">
        {tiles.map(([k, label, sub]) => (
          <button key={k} type="button" className={`dv-tile ${k}`} aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)}>
            <span>{label}</span><b>{running.filter(tests[k]).length}</b><small>{sub}</small>
          </button>
        ))}
      </div>
      <div className="row dv-bar">
        <span className="lbl-s">Group by</span>
        <div className="seg sm" role="group" aria-label="Group by">
          {(["health", "owner", "stage"] as Group[]).map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>{g === "health" ? "Health" : g === "owner" ? "Owner" : "Stage"}</button>
          ))}
        </div>
        {(filter || q) && <button type="button" className="clr" onClick={() => { setFilter(null); onSearch(""); }}>Clear</button>}
        <span className="fcount">{plural(list.length, "stage")}</span>
      </div>

      {!list.length && <div className="empty">{running.length ? "Nothing matches." : "Nothing is running. Pick stages in the Client list."}</div>}
      {groups.filter((g) => g.rows.length).map((g) => (
        <section key={g.key} className="dv-g">
          <h3 role="heading" aria-level={2}>{g.dot && <i style={tint(g.dot)} />}{g.title} <span className="muted">{g.rows.length}</span></h3>
          {g.fold && !showAll ? (
            <div className="card dv-fold">
              <span>{plural(g.rows.length, "stage")} at {plural(new Set(g.rows.map((t) => t.client_id)).size, "client")} on track</span>
              <button type="button" className="more" onClick={() => setShowAll(true)}>Show all {g.rows.length}</button>
            </div>
          ) : (
            <div className="card dv-tbl">
              <table>
                <thead><tr><th scope="col" style={{ width: "27%" }}>Client · stage</th><th scope="col" style={{ width: "12%" }}>Owner</th><th scope="col" style={{ width: "13%" }}>Dates</th><th scope="col" style={{ width: "18%" }}>Where it stands</th><th scope="col" style={{ width: "19%" }}>Waiting on</th><th scope="col" style={{ width: "11%" }}>Last note</th></tr></thead>
                <tbody>
                  {g.rows.map((t) => {
                    const c = client(t);
                    const late = daysLate(t, today), slip = slipDays(t), dep = waitsFor(t, all), waited = waitingDays(t, today);
                    const left = t.go_live ? dayNum(t.go_live) - dayNum(today) : null;
                    const where = late ? [<b key="a" className="late">{days(late)} late</b>, t.end_moves ? `moved ${t.end_moves}× · first ${fmt(t.planned_end)}` : `was due ${fmt(t.go_live)}`]
                      : dep?.tooLate ? [<b key="a" className="late">Can&apos;t end by {fmt(t.go_live)}</b>, `waits for ${threadLabel(dep.dep)}`]
                        : dep ? [<b key="a">Waits for {threadLabel(dep.dep)}</b>, t.go_live ? `ends ${fmt(t.go_live)}` : ""]
                          : slip ? [<b key="a">End moved {t.end_moves}×</b>, `+${days(slip)} since the plan`]
                            : liveT(t.stage) ? [<b key="a">Live</b>, t.go_live ? `runs to ${fmt(t.go_live)}` : ""]
                              : left != null && left <= 14 ? [<b key="a">Ends in {days(left)}</b>, fmt(t.go_live)]
                                : [<b key="a">{t.go_live ? `Ends ${fmt(t.go_live)}` : "No end date"}</b>, ""];
                    return (
                      <tr key={t.id}>
                        <th scope="row">
                          <div className="dv-who">
                            {c && <Logo name={c.name} src={logoSrc(c)} />}
                            <div>
                              {c ? <a href={`#client/${c.id}`}>{c.name}</a> : <span>—</span>}
                              <button type="button" className="sc-chip" style={tint(T_COLOR[t.stage])} onClick={() => onPanel({ kind: "thread", id: t.id })}>{threadLabel(t)}</button>
                            </div>
                          </div>
                        </th>
                        <td data-l="Owner">{person(t.product_owner_id)?.name ?? <span className="muted">No one yet</span>}</td>
                        <td data-l="Dates">{fmt(t.started_on)} – {t.go_live ? fmt(t.go_live) : "…"}</td>
                        <td data-l="Where it stands">{where[0]}{where[1] && <small>{where[1]}</small>}</td>
                        <td data-l="Waiting on">
                          {t.waiting_on ? <span className={`wait ${t.waiting_on}`}>{t.waiting_on === "client" ? "Client" : "Us"}{waited ? ` · ${days(waited)}` : ""}</span> : <span className="muted">Nobody</span>}
                          {t.next_step && <small>{t.next_step}</small>}
                        </td>
                        <td data-l="Last note" className={isStale(t, today) ? "warn" : undefined}>{t.noted_at ? (noteAge(t, today) ? `${days(noteAge(t, today))} ago` : "Today") : "No note yet"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
