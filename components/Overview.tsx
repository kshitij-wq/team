import type { Board, ClientView, Metric, Stage } from "@/lib/types";
import {
  GROUP_TONE, HEALTH_LABEL, HEALTH_TONE, KIND_LABEL, KIND_TONE, STAGE_LABEL, STAGE_TONE, STATUS_LABEL, STATUS_TONE, TONE_COLOR,
  daysFromToday, logoSrc, parseDate, plural, relativeTime, shortDate, type Tone,
} from "@/lib/format";
import { FEATURE_GROUPS, FEATURE_STATUSES, inFlightFeature, isInProgressStage, isLiveStage } from "@/lib/types";
import { Avatar, Avatars, Empty, Icon, Logo, PersonName, Spark, Tag } from "./ui";
import type { Opener } from "./Radar";
import { Insights } from "./Insights";

const inFlight = (c: ClientView) => isInProgressStage(c.stage);

function listNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** One plain sentence about what matters right now, built from the data. */
function summary(b: Board): string {
  const soon = b.clients.filter((c) => inFlight(c) && (daysFromToday(c.go_live) ?? 99) >= 0 && (daysFromToday(c.go_live) ?? 99) <= 14);
  const risk = b.clients.filter((c) => c.health === "risk");
  const parts: string[] = [];
  if (soon.length) parts.push(`${listNames(soon.map((c) => c.name))} ${soon.length === 1 ? "goes" : "go"} live in the next two weeks`);
  if (risk.length) parts.push(`${listNames(risk.map((c) => c.name))} ${risk.length === 1 ? "is" : "are"} at risk`);
  const lead = parts.length ? `${parts.join("; ")}. ` : "";
  const building = b.features.filter((f) => inFlightFeature(f.status)).length;
  return `${lead}${plural(b.people.length, "person", "people")} on the team, ${plural(building, "feature")} in flight.`;
}

export function Overview({ board, q, match, open, onPost, onSearch }: {
  board: Board; q: string; match: (...xs: unknown[]) => boolean; open: Opener; onPost: () => void; onSearch: (v: string) => void;
}) {
  const live = board.clients.filter((c) => isLiveStage(c.stage));
  const progress = board.clients.filter(inFlight);
  const soon = progress.filter((c) => { const d = daysFromToday(c.go_live); return d != null && d >= 0 && d <= 30; });
  const building = board.features.filter((f) => inFlightFeature(f.status));
  const blockers =
    board.people.filter((p) => p.status === "blocked").length +
    board.clients.filter((c) => c.health === "risk").length;

  const hist = board.metrics;
  const prev: Metric | undefined = hist.length > 1 ? hist[hist.length - 2] : undefined;
  const kpis: { label: string; value: number; key: keyof Omit<Metric, "day">; tone: Tone; go: string }[] = [
    { label: "Live clients", value: live.length, key: "live", tone: 4, go: "#list" },
    { label: "In progress", value: progress.length, key: "impl", tone: 2, go: "#list" },
    { label: "Features in flight", value: building.length, key: "building", tone: 1, go: "#features" },
    { label: "Blockers and risks", value: blockers, key: "blockers", tone: 5, go: "#features" },
  ];

  // Clients worth a look, each with why: at risk, late or going live soon, no owner, or moved this week.
  const weekAgo = Date.now() - 7 * 86_400_000;
  const movedThisWeek = new Map<string, string>();
  for (const a of board.activity) {
    if (!a.client_id || a.feature_id || a.source !== "system" || (parseDate(a.at) ?? 0) < weekAgo || movedThisWeek.has(a.client_id)) continue;
    const to = a.field === "stage" ? a.new_value : /went live$/.test(a.text) ? "cycle_live" : null;
    if (to || (!a.field && / moved (back )?to /.test(a.text))) movedThisWeek.set(a.client_id, to ? STAGE_LABEL[to as Stage] ?? to : "");
  }
  const attention = board.clients
    .filter((c) => match(c.name, c.team.map((p) => p.name), c.latest_update, c.productOwner?.name))
    .map((c) => {
      const reasons: { label: string; tone: Tone; rank: number }[] = [];
      const d = daysFromToday(c.go_live);
      if (c.health !== "good") reasons.push({ label: HEALTH_LABEL[c.health], tone: HEALTH_TONE[c.health], rank: c.health === "risk" ? 0 : 2 });
      if (inFlight(c) && d != null && d < 0) reasons.push({ label: `${plural(-d, "day")} past go-live`, tone: 5, rank: 1 });
      else if (inFlight(c) && d != null && d <= 30) reasons.push({ label: d === 0 ? "Goes live today" : `Goes live in ${plural(d, "day")}`, tone: 1, rank: 3 + d / 100 });
      if (inFlight(c) && !c.productOwner) reasons.push({ label: "No owner", tone: 6, rank: 4 });
      if (movedThisWeek.has(c.id)) reasons.push({ label: movedThisWeek.get(c.id) ? `Moved to ${movedThisWeek.get(c.id)} this week` : "Moved this week", tone: 0, rank: 5 });
      return { c, reasons };
    })
    .filter((x) => x.reasons.length)
    .sort((a, b) => Math.min(...a.reasons.map((r) => r.rank)) - Math.min(...b.reasons.map((r) => r.rank)) || a.c.name.localeCompare(b.c.name));

  const feed = board.activity.filter((a) => match(a.person?.name, a.text, a.client?.name, a.feature?.name)).slice(0, 40);

  const lo = -14, hi = 60, pct = (d: number) => ((d - lo) / (hi - lo)) * 100;
  const runway = board.clients
    .filter((c) => { const d = daysFromToday(c.go_live); return d != null && d >= lo && d <= hi && match(c.name); })
    .sort((a, b) => (daysFromToday(a.go_live) ?? 0) - (daysFromToday(b.go_live) ?? 0));

  const total = board.features.length || 1;
  const next = board.features
    .filter((f) => inFlightFeature(f.status) && match(f.name, f.client?.name, f.owners.map((o) => o.name)))
    .sort((a, b) => FEATURE_STATUSES.indexOf(b.status) - FEATURE_STATUSES.indexOf(a.status) || (parseDate(a.eta) ?? 9e15) - (parseDate(b.eta) ?? 9e15))
    .slice(0, 5);

  return (
    <>
      <div className="band">
        <div className="wrap">
          <div className="hero">
            <div>
              <span className="lbl">CompUp · team</span>
              <h1>
                {plural(live.length, "client")} live.
                <br />
                <span className="dim">{soon.length} going live in 30 days.</span>
              </h1>
            </div>
            <div className="side">
              <p>{summary(board)}</p>
              <label className="search">
                <Icon name="search" />
                <input className="in" type="search" placeholder="Search clients, people, features" aria-label="Search"
                  value={q} onChange={(e) => onSearch(e.target.value)} />
              </label>
            </div>
          </div>
          <div className="kpis">
            {kpis.map((k) => {
              const p = prev?.[k.key];
              const dl = p == null ? null : k.value - p;
              const good = dl != null && (dl > 0) !== (k.key === "blockers");
              return (
                <a key={k.label} className="kpi" href={k.go} style={{ textDecoration: "none" }}>
                  <span>{k.label}</span>
                  <strong>{k.value}</strong>
                  <div className="dl">
                    {dl == null ? "No earlier day yet" : dl === 0 ? "No change since yesterday" : (
                      <><Tag tone={good ? 4 : 5}>{dl > 0 ? "↑" : "↓"} {Math.abs(dl)}</Tag> vs yesterday</>
                    )}
                  </div>
                  <Spark values={hist.map((h) => h[k.key])} tone={k.tone} />
                </a>
              );
            })}
          </div>
        </div>
      </div>

      <section className="sec">
        <div className="sech">
          <h2>Needs attention.</h2>
          <div>
            <p>{attention.length ? `${plural(attention.length, "client")} at risk, going live soon, missing an owner or moved this week` : "Every client is on track"}</p>
            <div style={{ marginTop: 12 }}>
              <a className="more" href="#list">View all {board.clients.length} clients</a>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="tbl">
            <div className="tr att th">
              <span>Client</span><span>Stage</span><span className="c-why">Why</span>
              <span className="c-date">Go-live</span><span className="c-team">Team</span>
            </div>
            {attention.length === 0 && (
              <div className="cb"><Empty>{q ? "No client matches your search." : "Nothing needs attention: no client is at risk, going live in the next 30 days, missing an owner or moved this week."}</Empty></div>
            )}
            {attention.map(({ c, reasons }) => {
              const d = daysFromToday(c.go_live);
              return (
                <button key={c.id} type="button" className="tr att" onClick={() => open("client", c.id)}>
                  <span className="nm">
                    <Logo name={c.name} src={logoSrc(c)} />
                    <span>
                      <b title={c.name}>{c.name}</b>
                      <small>{c.productOwner ? `Implementation: ${c.productOwner.name}` : "No implementation owner"}</small>
                    </span>
                  </span>
                  <span><Tag tone={STAGE_TONE[c.stage]}>{STAGE_LABEL[c.stage]}</Tag></span>
                  <span className="c-why">{reasons.map((r) => <Tag key={r.label} tone={r.tone}>{r.label}</Tag>)}</span>
                  <span className="c-date dt">
                    <b>{shortDate(c.go_live)}</b>
                    <small>
                      {d == null ? "Not set" : isLiveStage(c.stage) ? (d <= 0 ? `Live ${-d}d` : "") : d >= 0 ? `in ${plural(d, "day")}` : `${-d} days late`}
                    </small>
                  </span>
                  <span className="c-team"><Avatars names={c.team.map((p) => p.name)} /></span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <Insights board={board} />

      <section className="sec">
        <div className="sech">
          <h2>This week.</h2>
          <p>What the team posted, what changed on the board, and where delivery stands.</p>
        </div>
        <div className="g2">
          <div className="card">
            <div className="ch">
              <div><h3>Activity</h3><p>{plural(board.activity.length, "update")}</p></div>
              <button type="button" className="btn pri addbtn" onClick={onPost}><Icon name="plus" />Post update</button>
            </div>
            <div className="feed">
              {feed.length === 0 && <div className="cb"><Empty>{q ? "No activity matches your search." : "Nothing posted yet."}</Empty></div>}
              {feed.map((a) => (
                <button key={a.id} type="button" className="ev"
                  onClick={() => (a.feature ? open("feature", a.feature.id) : a.client ? open("client", a.client.id) : a.person ? open("person", a.person.id) : undefined)}>
                  <Avatar name={a.person?.name ?? (a.source === "system" ? "Board" : "?")} size="md" />
                  <span>
                    <span className="who">
                      {a.person ? <PersonName name={a.person.name} /> : <b>{a.source === "system" ? "Board change" : "Someone"}</b>}
                      <small>{[a.client?.name, relativeTime(a.at)].filter(Boolean).join(" · ")}</small>
                    </span>
                    <p>{a.text}</p>
                    {a.kind !== "update" && <Tag tone={KIND_TONE[a.kind]}>{KIND_LABEL[a.kind]}</Tag>}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="ch">
              <div><h3>Delivery</h3><p>{plural(board.features.length, "feature")} tracked</p></div>
              <a className="more" href="#features">Board</a>
            </div>
            <div className="cb">
              <div className="stackbar">
                {FEATURE_GROUPS.map((g) => {
                  const n = board.features.filter((f) => g.statuses.includes(f.status)).length;
                  return n ? <i key={g.key} style={{ width: `${(n / total) * 100}%`, ["--c" as string]: TONE_COLOR[GROUP_TONE[g.key]] }} title={`${g.label}: ${n}`} /> : null;
                })}
              </div>
              <div className="legend">
                {FEATURE_GROUPS.map((g) => (
                  <div key={g.key}>
                    <b>{board.features.filter((f) => g.statuses.includes(f.status)).length}</b>
                    <span><i style={{ ["--c" as string]: TONE_COLOR[GROUP_TONE[g.key]] }} />{g.label}</span>
                  </div>
                ))}
              </div>
              {next.length > 0 && (
                <div className="next">
                  <h4>Up next</h4>
                  {next.map((f) => (
                    <button key={f.id} type="button" className="nx" onClick={() => open("feature", f.id)}>
                      {f.client ? <Logo name={f.client.name} src={logoSrc(f.client)} /> : <Logo name="Platform"><Icon name="layers" /></Logo>}
                      <span>
                        <b title={f.name}>{f.name}</b>
                        <small>{f.client?.name ?? "Platform"} · {f.owners[0]?.name ?? "Unassigned"}</small>
                      </span>
                      <Tag tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Tag>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="sech">
          <h2>Go-lives.</h2>
          <p>From two weeks ago to eight weeks out. The dashed line is today.</p>
        </div>
        <div className="card">
          <div className="rwl">
            {runway.length === 0 && <div className="cb"><Empty>No go-live dates in this window.</Empty></div>}
            {runway.map((c) => {
              const d = daysFromToday(c.go_live) ?? 0;
              const tone: Tone = c.health === "risk" ? 5 : STAGE_TONE[c.stage];
              const x = pct(d), t0 = pct(0);
              return (
                <div key={c.id} className="rw">
                  <button type="button" onClick={() => open("client", c.id)}>
                    <Logo name={c.name} src={logoSrc(c)} /><span>{c.name}</span>
                  </button>
                  <div className="trk" style={{ ["--c" as string]: TONE_COLOR[tone] }}>
                    <span className="today" style={{ left: `${t0}%` }} />
                    <span className="seg" style={{ left: `${Math.min(t0, x)}%`, width: `${Math.abs(x - t0)}%` }} />
                    <span className={`mk${x > 55 ? " r" : ""}`} style={{ left: `${x}%` }}>
                      <i />
                      <em>
                        {isLiveStage(c.stage) ? "Live · " : ""}{shortDate(c.go_live)}
                        {c.health === "risk" && <span className="rk"> · at risk</span>}
                      </em>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="ticks">
            <span />
            <div>
              {[[0, "Today"], [14, "+2 wk"], [28, "+4 wk"], [42, "+6 wk"], [56, "+8 wk"]].map(([d, l]) => (
                <span key={l} style={{ left: `${pct(d as number)}%` }}>{l}</span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
