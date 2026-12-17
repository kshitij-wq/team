import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Board, FeatureStatus, Health, Kind, PersonStatus, Product, Role, Stage, TaskStatus } from "@/lib/types";
import { FEATURE_STATUSES, HEALTHS, KINDS, PRODUCTS, STAGES, TASK_STATUSES } from "@/lib/types";
import {
  PRODUCT_LABEL,
  HEALTH_LABEL, HEALTH_TONE, KIND_LABEL, ROLE_LABEL, STAGE_LABEL, STAGE_TONE, STATUS_LABEL, STATUS_TONE, TASK_STATUS_LABEL, TASK_STATUS_TONE,
  localDate, logoSrc, longDate, relativeTime, shortDate,
} from "@/lib/format";
import { ClientTimeline } from "./Timeline";
import { PostChooser, StandupForm, TrackerForm } from "./Imports";
import type { RadarActions } from "@/lib/store";
import { Avatar, Avatars, Icon, Logo, PersonName, Square, Tag } from "./ui";

/** Values a new task starts with, e.g. the day and person of the list it was added from. */
export type TaskPreset = { day?: string; person_id?: string; client_id?: string; role?: Role };
export type Panel = { kind: "client" | "person" | "feature" | "update" | "task" | "post" | "standup" | "tracker"; id: string | null; preset?: TaskPreset };

const ROLE_OPTIONS: Role[] = ["product", "tech", "cs", "sales", "operations", "leadership", "other"];

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <div className="field"><label htmlFor={id}>{label}</label>{children}</div>;
}

/** Toggle chips for choosing several people or clients. */
function Picks({ options, value, onChange, label }: {
  options: { id: string; name: string }[]; value: string[]; onChange: (v: string[]) => void; label: string;
}) {
  if (!options.length) return <p className="note">Nothing to choose from yet.</p>;
  return (
    <div className="picks" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button key={o.id} type="button" className="pick" aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}>
            {o.name}
          </button>
        );
      })}
    </div>
  );
}

function useSubmit(onDone: (msg: string) => void) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      onDone(msg);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, run };
}

function Actions({ busy, err, isNew, saveLabel, onDelete, what }: {
  busy: boolean; err: string | null; isNew: boolean; saveLabel: string; onDelete?: () => Promise<void>; what: string;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      {err && <p className="formerr" role="alert">{err}</p>}
      <div className="row">
        <button className="btn pri" type="submit" disabled={busy}>{busy ? "Saving…" : saveLabel}</button>
        {!isNew && onDelete && !confirm && (
          <button className="btn danger" type="button" disabled={busy} onClick={() => setConfirm(true)}>Delete</button>
        )}
      </div>
      {confirm && onDelete && (
        <div className="confirm" role="alert">
          <span>Delete this {what} for everyone?</span>
          <button className="btn danger" type="button" disabled={busy} onClick={onDelete}>Yes, delete</button>
          <button className="btn" type="button" onClick={() => setConfirm(false)}>Keep it</button>
        </div>
      )}
    </>
  );
}

export function Drawer({ panel, board, actions, onClose, onToast, onOpen }: {
  panel: Panel | null; board: Board; actions: RadarActions; onClose: () => void;
  onToast: (msg: string, err?: boolean) => void; onOpen: (p: Panel) => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (panel) setTimeout(() => closeRef.current?.focus(), 60);
  }, [panel?.kind, panel?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = (msg: string) => {
    onToast(msg);
    onClose();
  };

  let body: ReactNode = null;
  let head: ReactNode = null;

  if (panel?.kind === "client") {
    const c = panel.id ? board.clients.find((x) => x.id === panel.id) : null;
    if (panel.id && !c) body = <p className="note">This client was removed.</p>;
    else {
      head = (
        <>
          <Logo name={c?.name || "New"} size="lg" src={logoSrc(c)} />
          <div className="tt">
            <h2>{c?.name || "New client"}</h2>
            <p>{c ? c.latest_update || "No update yet" : "Add a client and who works on it."}</p>
            {c && <div className="row"><Tag tone={STAGE_TONE[c.stage]}>{STAGE_LABEL[c.stage]}</Tag><Tag tone={HEALTH_TONE[c.health]}>{HEALTH_LABEL[c.health]}</Tag></div>}
          </div>
        </>
      );
      body = (
        <>
          {c && (
            <>
              <div className="dsec">
                <h4>Details</h4>
                <dl className="kv">
                  <dt>Go-live</dt><dd>{shortDate(c.go_live)}</dd>
                  <dt>Implementation owner</dt><dd>{c.productOwner ? <span className="who-line"><Avatar name={c.productOwner.name} bare /><PersonName name={c.productOwner.name} as="span" /></span> : "—"}</dd>
                  <dt>CSM</dt><dd>{c.csm ? <span className="who-line"><Avatar name={c.csm.name} bare /><PersonName name={c.csm.name} as="span" /></span> : "—"}</dd>
                  <dt>Cycle month</dt><dd>{c.cycle_month || "—"}</dd>
                  <dt>Products</dt><dd>{c.products?.length ? c.products.map((k) => PRODUCT_LABEL[k]).join(", ") : "—"}</dd>
                  {(() => {
                    const parent = board.clients.find((x) => x.id === c.parent_id);
                    const kids = board.clients.filter((x) => x.parent_id === c.id).map((x) => x.name).sort();
                    return parent ? <><dt>Part of</dt><dd>{parent.name}</dd></>
                      : kids.length ? <><dt>Sub-clients</dt><dd>{kids.join(", ")}</dd></> : null;
                  })()}
                  <dt>Team</dt><dd>{c.team.length ? <Avatars names={c.team.map((p) => p.name)} max={8} /> : "—"}</dd>
                  <dt>Updated</dt><dd>{relativeTime(c.updated_at)}</dd>
                </dl>
              </div>
              {c.features.length > 0 && (
                <div className="dsec">
                  <h4>Features</h4>
                  <div className="tags">
                    {c.features.map((f) => (
                      <button key={f.id} type="button" className="tg" onClick={() => onOpen({ kind: "feature", id: f.id })}>
                        <span>{f.name}</span><Tag tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Tag>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="dsec">
                <h4>Timeline</h4>
                <ClientTimeline client={c} board={board} actions={actions} onOpenTask={(id) => onOpen({ kind: "task", id })} />
              </div>
            </>
          )}
          <div className="dsec"><h4>{c ? "Edit" : "Details"}</h4><ClientForm key={c?.id ?? "new"} board={board} id={c?.id ?? null} actions={actions} onDone={done} /></div>
        </>
      );
    }
  }

  if (panel?.kind === "person") {
    const p = panel.id ? board.people.find((x) => x.id === panel.id) : null;
    if (panel.id && !p) body = <p className="note">This person was removed.</p>;
    else {
      head = (
        <>
          <Avatar name={p?.name || "New"} size="lg" />
          <div className="tt">
            <h2>{p?.name || "New person"}</h2>
            <p>{p ? p.title || ROLE_LABEL[p.role] : "Add someone to the team."}</p>
          </div>
        </>
      );
      body = (
        <>
          {p && (
            <>
              <div className="dsec">
                <h4>Working on</h4>
                <div className="tags">
                  {p.clients.length ? p.clients.map((c) => (
                    <button key={c.id} type="button" className="tg" onClick={() => onOpen({ kind: "client", id: c.id })}><Square /><span>{c.name}</span></button>
                  )) : <span className="muted">No clients</span>}
                </div>
              </div>
              <div className="dsec">
                <h4>Daily tasks</h4>
                <PersonTasks board={board} personId={p.id} onOpen={onOpen} />
              </div>
              <div className="dsec">
                <h4>Building</h4>
                <div className="tags">
                  {p.features.length ? p.features.map((f) => (
                    <button key={f.id} type="button" className="tg" onClick={() => onOpen({ kind: "feature", id: f.id })}><span>{f.name}</span></button>
                  )) : <span className="muted">No features</span>}
                </div>
              </div>
            </>
          )}
          <div className="dsec"><h4>{p ? "Edit" : "Details"}</h4><PersonForm key={p?.id ?? "new"} board={board} id={p?.id ?? null} role={panel.preset?.role} actions={actions} onDone={done} /></div>
        </>
      );
    }
  }

  if (panel?.kind === "feature") {
    const f = panel.id ? board.features.find((x) => x.id === panel.id) : null;
    if (panel.id && !f) body = <p className="note">This feature was removed.</p>;
    else {
      head = (
        <>
          <Logo name="F" size="lg"><Icon name="layers" /></Logo>
          <div className="tt">
            <h2>{f?.name || "New feature"}</h2>
            <p>{f ? f.latest_update || "No update yet" : "Track something the team is building."}</p>
            {f && (
              <div className="row">
                <Tag tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Tag>
                {f.client && <span className="tg"><Square /><span>{f.client.name}</span></span>}
              </div>
            )}
          </div>
        </>
      );
      body = (
        <>
          {f && (
            <div className="dsec">
              <h4>Details</h4>
              <dl className="kv">
                <dt>Product owner</dt><dd>{f.productOwner ? <span className="who-line"><Avatar name={f.productOwner.name} /><PersonName name={f.productOwner.name} as="span" /></span> : "—"}</dd>
                <dt>Devs</dt><dd>{f.owners.length ? <span className="who-list">{f.owners.map((o) => <span key={o.id} className="who-line"><Avatar name={o.name} /><PersonName name={o.name} as="span" /></span>)}</span> : "—"}</dd>
                <dt>Status</dt><dd>{STATUS_LABEL[f.status]}{f.prev_status && f.prev_status !== f.status ? <span className="muted"> · from {STATUS_LABEL[f.prev_status]}{f.moved_on ? ` on ${shortDate(f.moved_on)}` : ""}</span> : null}</dd>
                <dt>{f.status === "merged_prod" ? "On prod" : "ETA"}</dt><dd>{shortDate(f.status === "merged_prod" ? f.shipped_at : f.eta)}</dd>
                <dt>Updated</dt><dd>{relativeTime(f.updated_at)}</dd>
              </dl>
            </div>
          )}
          <div className="dsec"><h4>{f ? "Edit" : "Details"}</h4><FeatureForm key={f?.id ?? "new"} board={board} id={f?.id ?? null} actions={actions} onDone={done} /></div>
        </>
      );
    }
  }

  if (panel?.kind === "task") {
    const t = panel.id ? board.tasks.find((x) => x.id === panel.id) : null;
    if (panel.id && !t) body = <p className="note">This task was removed, or is older than the days loaded on the People page.</p>;
    else {
      head = (
        <div className="tt">
          <h2>{t ? "Edit task" : "Add tasks"}</h2>
          <p>{t ? `${t.person?.name ?? "Someone"} · ${longDate(t.day)}` : "What someone worked on, for which client and on which day."}</p>
        </div>
      );
      body = <TaskForm key={t?.id ?? "new"} board={board} id={t?.id ?? null} preset={panel.preset} actions={actions} onDone={done} />;
    }
  }

  const toMenu = () => onOpen({ kind: "post", id: null });
  if (panel?.kind === "post") {
    head = <div className="tt"><h2>Post an update</h2><p>What are you adding?</p></div>;
    body = <PostChooser onPick={(kind) => onOpen({ kind, id: null })} />;
  }
  if (panel?.kind === "standup") {
    head = <div className="tt"><h2>Daily standup</h2><p>Paste the standup from Slack. Every item becomes a daily task on the People page.</p></div>;
    body = <StandupForm board={board} actions={actions} onDone={done} onBack={toMenu} />;
  }
  if (panel?.kind === "tracker") {
    head = <div className="tt"><h2>Weekly feature tracker</h2><p>Update the Features board from the Product &amp; Engineering tracker.</p></div>;
    body = <TrackerForm board={board} actions={actions} onDone={done} onBack={toMenu} />;
  }
  if (panel?.kind === "update") {
    head = (
      <div className="tt">
        <h2>Post a note</h2>
        <p>Share a go-live, a release, a blocker or a status note. It shows in everyone&apos;s activity feed right away.</p>
      </div>
    );
    body = <><button type="button" className="back" onClick={toMenu}>← All update types</button><UpdateForm board={board} actions={actions} onDone={done} /></>;
  }

  return (
    <>
      <div className={`scrim${panel ? " on" : ""}`} onClick={onClose} />
      <div className={`drawer${panel ? " on" : ""}${panel && ["standup", "tracker"].includes(panel.kind) ? " wide" : ""}`} role="dialog" aria-modal="true" aria-label="Details" aria-hidden={!panel}>
        {panel && (
          <>
            <div className="dh">
              {head}
              <button ref={closeRef} className="dclose" type="button" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
            </div>
            <div className="db">{body}</div>
          </>
        )}
      </div>
    </>
  );
}

type FormProps = { board: Board; id: string | null; actions: RadarActions; onDone: (msg: string) => void };

function ClientForm({ board, id, actions, onDone }: FormProps) {
  const c = id ? board.clients.find((x) => x.id === id) : null;
  const [name, setName] = useState(c?.name ?? "");
  const [stage, setStage] = useState<Stage>(c?.stage ?? "unsorted");
  const [health, setHealth] = useState<Health>(c?.health ?? "good");
  const [goLive, setGoLive] = useState(c?.go_live ?? "");
  const [owner, setOwner] = useState(c?.product_owner_id ?? "");
  const [csm, setCsm] = useState(c?.csm_id ?? "");
  const [cycleMonth, setCycleMonth] = useState(c?.cycle_month ?? "");
  const [team, setTeam] = useState<string[]>(c ? c.team.filter((p) => p.id !== c.product_owner_id).map((p) => p.id) : []);
  const [update, setUpdate] = useState(c?.latest_update ?? "");
  const [website, setWebsite] = useState(c?.website ?? "");
  const [logoUrl, setLogoUrl] = useState(c?.logo_url ?? "");
  const [parent, setParent] = useState(c?.parent_id ?? "");
  const [products, setProducts] = useState<string[]>(c?.products ?? []);
  // One level only: a group can't sit inside another client, and a sub-client can't hold others.
  const hasKids = !!id && board.clients.some((x) => x.parent_id === id);
  const groups = board.clients.filter((x) => x.id !== id && !x.parent_id).sort((a, b) => a.name.localeCompare(b.name));
  const { busy, err, run } = useSubmit(onDone);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    run(() => actions.saveClient({
      website: website.trim(), logo_url: logoUrl.trim(), csm_id: csm || null, cycle_month: cycleMonth.trim(), parent_id: parent || null, products: products as Product[],
      id: id ?? undefined, name: name.trim(), stage, health, go_live: goLive || null,
      product_owner_id: owner || null, latest_update: update.trim(), team_ids: team,
    }), id ? "Client saved" : "Client added");
  };

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Client name" id="f-name"><input className="in" id="f-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
      {!hasKids && (
        <Field label="Part of (group)" id="f-parent">
          <select className="in" id="f-parent" value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">Not part of a group</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </Field>
      )}
      <div className="g">
        <Field label="Stage" id="f-stage"><select className="in" id="f-stage" value={stage} onChange={(e) => setStage(e.target.value as Stage)}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></Field>
        <Field label="Health" id="f-health"><select className="in" id="f-health" value={health} onChange={(e) => setHealth(e.target.value as Health)}>{HEALTHS.map((h) => <option key={h} value={h}>{HEALTH_LABEL[h]}</option>)}</select></Field>
      </div>
      <div className="g">
        <Field label={stage === "cycle_live" ? "Went live on" : "Go-live date"} id="f-golive"><input className="in" id="f-golive" type="date" value={goLive} onChange={(e) => setGoLive(e.target.value)} /></Field>
        <Field label="Implementation owner" id="f-owner">
          <select className="in" id="f-owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">No one yet</option>
            {board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      </div>
      <div className="g">
        <Field label="CSM" id="f-csm">
          <select className="in" id="f-csm" value={csm} onChange={(e) => setCsm(e.target.value)}>
            <option value="">No one yet</option>
            {[...board.people.filter((p) => p.role === "cs"), ...board.people.filter((p) => p.role !== "cs")]
              .map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Cycle month" id="f-cycle"><input className="in" id="f-cycle" maxLength={80} value={cycleMonth} onChange={(e) => setCycleMonth(e.target.value)} placeholder="e.g. May & October" /></Field>
      </div>
      <div className="field"><label>Products</label>
        <Picks label="Products" options={PRODUCTS.map((k) => ({ id: k, name: PRODUCT_LABEL[k] }))} value={products} onChange={setProducts} />
      </div>
      <div className="field"><label>Team working on it</label>
        <Picks label="Team" options={board.people.filter((p) => p.id !== owner)} value={team} onChange={setTeam} />
      </div>
      <Field label="Latest update" id="f-update"><textarea className="in" id="f-update" maxLength={500} style={{ height: 96 }} value={update} onChange={(e) => setUpdate(e.target.value)} /></Field>
      <div className="g">
        <Field label="Website (for the logo)" id="f-web"><input className="in" id="f-web" maxLength={200} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="e.g. cred.club" autoComplete="off" /></Field>
        <Field label="Logo image URL (optional)" id="f-logo"><input className="in" id="f-logo" type="url" maxLength={500} value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://…" autoComplete="off" /></Field>
      </div>
      <Actions busy={busy} err={err} isNew={!id} saveLabel={id ? "Save changes" : "Add client"} what="client"
        onDelete={id ? () => run(() => actions.deleteClient(id), "Client deleted") : undefined} />
    </form>
  );
}

function PersonForm({ board, id, role: startRole, actions, onDone }: FormProps & { role?: Role }) {
  const p = id ? board.people.find((x) => x.id === id) : null;
  const [name, setName] = useState(p?.name ?? "");
  const [role, setRole] = useState<Role>(p?.role ?? startRole ?? "tech");
  const [title, setTitle] = useState(p?.title ?? "");
  const status: PersonStatus = p?.status ?? "active"; // no longer edited: everyone listed is active
  const [focus, setFocus] = useState(p?.focus ?? "");
  const owned = new Set(board.clients.filter((c) => c.product_owner_id === id).map((c) => c.id));
  const [clients, setClients] = useState<string[]>(p ? p.clients.filter((c) => !owned.has(c.id)).map((c) => c.id) : []);
  const { busy, err, run } = useSubmit(onDone);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    run(() => actions.savePerson({ id: id ?? undefined, name: name.trim(), role, title: title.trim(), status, focus: focus.trim(), client_ids: clients }),
      id ? "Person saved" : "Person added");
  };

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Name" id="f-name"><input className="in" id="f-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
      <div className="g">
        <Field label="Team" id="f-role"><select className="in" id="f-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLE_OPTIONS.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
          <Field label="Title" id="f-title"><input className="in" id="f-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Frontend, Backend, QA, Integration" /></Field>
      </div>
      <Field label="Current focus" id="f-focus"><input className="in" id="f-focus" maxLength={200} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="What they're on this week" /></Field>
      <div className="field"><label>Clients they work on</label>
        <Picks label="Clients" options={board.clients.filter((c) => !owned.has(c.id))} value={clients} onChange={setClients} />
        {owned.size > 0 && <p className="note">Also implementation owner for {board.clients.filter((c) => owned.has(c.id)).map((c) => c.name).join(", ")}. Change that on the client.</p>}
      </div>
      <Actions busy={busy} err={err} isNew={!id} saveLabel={id ? "Save changes" : "Add person"} what="person"
        onDelete={id ? () => run(() => actions.deletePerson(id), "Person removed") : undefined} />
    </form>
  );
}

function FeatureForm({ board, id, actions, onDone }: FormProps) {
  const f = id ? board.features.find((x) => x.id === id) : null;
  const [name, setName] = useState(f?.name ?? "");
  const [status, setStatus] = useState<FeatureStatus>(f?.status ?? "not_picked");
  const [client, setClient] = useState(f?.client_id ?? "");
  const [eta, setEta] = useState(f?.eta ?? "");
  const [shipped, setShipped] = useState(f?.shipped_at ?? "");
  const [owners, setOwners] = useState<string[]>(f ? f.owners.map((o) => o.id) : []);
  const [po, setPo] = useState(f?.product_owner_id ?? "");
  const productPeople = board.people.filter((p) => p.role === "product");
  const otherPeople = board.people.filter((p) => p.role !== "product");
  // Engineers first in the devs list.
  const devOptions = [...board.people.filter((p) => p.role === "tech"), ...board.people.filter((p) => p.role !== "tech")].filter((p) => p.id !== po);
  const [update, setUpdate] = useState(f?.latest_update ?? "");
  const { busy, err, run } = useSubmit(onDone);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    run(() => actions.saveFeature({
      id: id ?? undefined, name: name.trim(), status, client_id: client || null, eta: eta || null,
      shipped_at: status === "merged_prod" ? shipped || localDate(0) : null, latest_update: update.trim(), owner_ids: owners.filter((o) => o !== po), product_owner_id: po || null,
    }), id ? "Feature saved" : "Feature added");
  };

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Feature" id="f-name"><input className="in" id="f-name" required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
      <div className="g">
        <Field label="Status" id="f-status"><select className="in" id="f-status" value={status} onChange={(e) => setStatus(e.target.value as FeatureStatus)}>{FEATURE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></Field>
        <Field label="Client" id="f-client">
          <select className="in" id="f-client" value={client} onChange={(e) => setClient(e.target.value)}>
            <option value="">Platform (no single client)</option>
            {board.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
      </div>
      <div className="g">
        <Field label="ETA" id="f-eta"><input className="in" id="f-eta" type="date" value={eta} onChange={(e) => setEta(e.target.value)} /></Field>
        {status === "merged_prod" && <Field label="Merged to prod on" id="f-shipped"><input className="in" id="f-shipped" type="date" value={shipped} onChange={(e) => setShipped(e.target.value)} /></Field>}
      </div>
      <Field label="Product owner" id="f-po">
        <select className="in" id="f-po" value={po} onChange={(e) => setPo(e.target.value)}>
          <option value="">No one yet</option>
          {productPeople.length > 0 && <optgroup label="Product">{productPeople.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
          {otherPeople.length > 0 && <optgroup label="Everyone else">{otherPeople.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
        </select>
      </Field>
      <div className="field"><label>Devs working on it</label><Picks label="Devs" options={devOptions} value={owners} onChange={setOwners} /></div>
      <Field label="Latest update" id="f-update"><textarea className="in" id="f-update" maxLength={500} style={{ height: 96 }} value={update} onChange={(e) => setUpdate(e.target.value)} /></Field>
      <Actions busy={busy} err={err} isNew={!id} saveLabel={id ? "Save changes" : "Add feature"} what="feature"
        onDelete={id ? () => run(() => actions.deleteFeature(id), "Feature deleted") : undefined} />
    </form>
  );
}

function UpdateForm({ board, actions, onDone }: Omit<FormProps, "id">) {
  const [who, setWho] = useState("");
  const [kind, setKind] = useState<Kind>("update");
  const [text, setText] = useState("");
  const [client, setClient] = useState("");
  const [feature, setFeature] = useState("");
  const { busy, err, run } = useSubmit(onDone);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    run(() => actions.postUpdate({ person_id: who || null, kind, text: text.trim(), client_id: client || null, feature_id: feature || null }), "Update posted");
  };

  return (
    <form className="form" onSubmit={submit}>
      <Field label="What happened" id="u-text"><textarea className="in" id="u-text" required maxLength={280} style={{ height: 110 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Kestrel signed off UAT round 2" /></Field>
      <div className="g">
        <Field label="Who" id="u-who"><select className="in" id="u-who" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose a person</option>{board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Type" id="u-kind"><select className="in" id="u-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Field>
      </div>
      <div className="g">
        <Field label="Client" id="u-client"><select className="in" id="u-client" value={client} onChange={(e) => setClient(e.target.value)}><option value="">None</option>{board.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Feature" id="u-feature"><select className="in" id="u-feature" value={feature} onChange={(e) => setFeature(e.target.value)}><option value="">None</option>{board.features.filter((f) => !client || f.client_id === client).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
      </div>
      <p className="note">{text.length}/280</p>
      <Actions busy={busy} err={err} isNew saveLabel="Post update" what="update" />
    </form>
  );
}

/** The last few days of one person's tasks, in their drawer. */
function PersonTasks({ board, personId, onOpen }: { board: Board; personId: string; onOpen: (p: Panel) => void }) {
  const tasks = board.tasks.filter((t) => t.person_id === personId).slice(0, 12);
  return (
    <div className="ptasks">
      {tasks.length === 0 && <p className="muted">No tasks in the last two months.</p>}
      {tasks.map((t, i) => (
        <button key={t.id} type="button" className="ptask" onClick={() => onOpen({ kind: "task", id: t.id })}>
          <small>{i === 0 || tasks[i - 1].day !== t.day ? longDate(t.day) : ""}</small>
          <span>{t.text}{t.client && <em> · {t.client.name}</em>}</span>
          <Tag tone={TASK_STATUS_TONE[t.status]}>{TASK_STATUS_LABEL[t.status]}</Tag>
        </button>
      ))}
      <div className="row">
        <button type="button" className="btn" onClick={() => onOpen({ kind: "task", id: null, preset: { person_id: personId } })}>Add tasks</button>
      </div>
    </div>
  );
}

function TaskForm({ board, id, preset, actions, onDone }: FormProps & { preset?: TaskPreset }) {
  const t = id ? board.tasks.find((x) => x.id === id) : null;
  const [day, setDay] = useState(t?.day ?? preset?.day ?? localDate(0));
  const [person, setPerson] = useState(t?.person_id ?? preset?.person_id ?? "");
  const [client, setClient] = useState(t?.client_id ?? preset?.client_id ?? "");
  const [status, setStatus] = useState<TaskStatus>(t?.status ?? "doing");
  const [text, setText] = useState(t?.text ?? "");
  const { busy, err, run } = useSubmit(onDone);
  const lines = text.split("\n").map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!person || !lines.length) return;
    run(() => actions.saveTasks({ id: id ?? undefined, day, person_id: person, client_id: client || null, status, texts: id ? [lines.join(" ")] : lines }),
      id ? "Task saved" : lines.length === 1 ? "Task added" : `${lines.length} tasks added`);
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="g">
        <Field label="Day" id="t-day"><input className="in" id="t-day" type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <Field label="Who" id="t-who">
          <select className="in" id="t-who" required value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Choose a person</option>
            {board.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      </div>
      <div className="g">
        <Field label="Client" id="t-client">
          <select className="in" id="t-client" value={client} onChange={(e) => setClient(e.target.value)}>
            <option value="">No client</option>
            {board.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Status" id="t-status">
          <select className="in" id="t-status" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
          </select>
        </Field>
      </div>
      {id ? (
        <Field label="Task" id="t-text"><input className="in" id="t-text" required maxLength={280} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      ) : (
        <Field label="Tasks, one per line" id="t-text">
          <textarea className="in" id="t-text" required style={{ height: 140 }} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={"LatentView bands update\nFixing FPI bands"} />
        </Field>
      )}
      {!id && lines.length > 1 && <p className="note">Adds {lines.length} tasks for the same person, client and day.</p>}
      {lines.some((l) => l.length > 280) && <p className="formerr">Each task can be up to 280 characters.</p>}
      <Actions busy={busy} err={err} isNew={!id} saveLabel={id ? "Save task" : lines.length > 1 ? `Add ${lines.length} tasks` : "Add task"} what="task"
        onDelete={id ? () => run(() => actions.deleteTask(id), "Task deleted") : undefined} />
    </form>
  );
}
