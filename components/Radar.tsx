"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { personColors } from "@/lib/colors";
import { BrandMark, CanEdit, PeopleColors } from "./ui";
import { Landing } from "./Landing";
import { useAccess } from "@/lib/auth";
import { useRadar } from "@/lib/store";
import { PRODUCT_LABEL, STATUS_LABEL, clientCount, localDate, logoSrc, relativeTime } from "@/lib/format";
import type { FeatureStatus, ProductTrack, Stage, TrackPatch } from "@/lib/types";
import { STAGES, inFlightFeature, isInProgressStage, isLiveStage } from "@/lib/types";
import { daysLate, isDone } from "@/lib/threads";
import { ClientPage } from "./ClientPage";
import { Delivery } from "./Delivery";
import type { SaveStages } from "./StagePicker";
import { Overview } from "./Overview";
import { Features, People } from "./Boards";
import { ClientList } from "./ClientList";
import type { ClientPatch } from "@/lib/store";
import { Drawer, type Panel, type TaskPreset } from "./Drawer";

const ENTRY_KEY = "lineup-entry";

export type Opener = (kind: "client" | "person" | "feature", id: string | null, preset?: TaskPreset) => void;

const VIEWS = ["overview", "list", "delivery", "products", "people", "features"] as const;
const VIEW_LABEL: Record<(typeof VIEWS)[number], string> = {
  overview: "Overview", list: "Client list", delivery: "Delivery", products: "Products", people: "People", features: "Features",
};
type View = (typeof VIEWS)[number] | "client";

/** The page in the address: one of the views, or `#client/<id>` for one client's page. */
function viewFromHash(): { view: View; id: string | null } {
  // "#delivery?f=risk" keeps a page's filters in the link; the part before "?" is the page.
  const h = typeof window !== "undefined" ? decodeURIComponent(window.location.hash.slice(1)).split("?")[0] : "";
  if (h.startsWith("client/")) return { view: "client", id: h.slice(7) };
  const v = (h === "clients" ? "list" : h) as View; // the old board link now opens the client list
  return { view: VIEWS.includes(v as (typeof VIEWS)[number]) ? v : "overview", id: null };
}

export default function Radar() {
  const { board, mode, state, error, connected, lastSync, actions, refresh } = useRadar();
  const [view, setView] = useState<View>("overview");
  const [pageId, setPageId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [toast, setToast] = useState<{ msg: string; err?: boolean; undo?: () => void } | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    const sync = () => {
      const at = viewFromHash();
      setView((was) => { if (at.view === "client" || was === "client") window.scrollTo(0, 0); return at.view; });
      setPageId(at.id);
      setPanel(null);
      setQ(""); // a search typed on one page shouldn't silently hide rows on the next
    };
    sync();
    window.addEventListener("hashchange", sync);
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => {
      window.removeEventListener("hashchange", sync);
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 6000 : 3200); // longer when it can be undone
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanel(null);
      const tag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (e.key === "/" && !["input", "textarea", "select"].includes(tag)) {
        const box = document.querySelector<HTMLInputElement>("main input[type=search]");
        if (box) { e.preventDefault(); box.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = panel ? "hidden" : "";
  }, [panel]);

  const access = useAccess();
  // Front door: editors sign in; anyone can choose to just look (remembered for this browser tab).
  const [entry, setEntry] = useState<"view" | "door" | "edit-door">("door");
  useEffect(() => { if (sessionStorage.getItem(ENTRY_KEY) === "view") setEntry("view"); }, []);
  const enterView = () => { sessionStorage.setItem(ENTRY_KEY, "view"); setEntry("view"); };
  const toDoor = (editing: boolean) => { sessionStorage.removeItem(ENTRY_KEY); setEntry(editing ? "edit-door" : "door"); };
  // Coming in through the landing page (either door) always opens on the Overview, at the top.
  const atDoor = access.ready && !access.canEdit && entry !== "view";
  const wasAtDoor = useRef(false);
  useEffect(() => {
    if (atDoor) { wasAtDoor.current = true; return; }
    if (!wasAtDoor.current) return;
    wasAtDoor.current = false;
    if (window.location.hash !== "#overview") window.location.hash = "overview";
    window.scrollTo(0, 0);
  }, [atDoor]);
  const colors = useMemo(() => personColors(board?.people ?? [], board?.clients), [board?.people, board?.clients]);

  const term = q.trim().toLowerCase();
  const match = useCallback(
    (...xs: unknown[]) => !term || xs.flat().filter(Boolean).join(" ").toLowerCase().includes(term),
    [term],
  );
  // A client opens its own page; everything else opens in the side panel.
  const openPanel = (p: Panel) => (p.kind === "client" && p.id ? (window.location.hash = `client/${p.id}`) : setPanel(p));
  const open: Opener = (kind, id, preset) => openPanel({ kind, id, preset });

  const saveClient = async (id: string, patch: ClientPatch) => {
    const name = board?.clients.find((c) => c.id === id)?.name ?? "Client";
    try {
      await actions.updateClient(id, patch);
      setToast({ msg: `${name} saved` });
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : "Couldn't save. Try again.", err: true });
    }
  };

  const saveTrack = async (row: ProductTrack, patch: TrackPatch) => {
    const name = board?.clients.find((c) => c.id === row.client_id)?.name ?? "Client";
    try {
      // The product's thread; else the same stage running for the whole client becomes this product's (never the same stage
      // twice); else a new thread named after the product, carrying what the row showed.
      const { id, product, ...shown } = row;
      const stage = patch.stage ?? row.stage;
      const whole = id ? undefined : board?.clients.find((c) => c.id === row.client_id)?.threads.find((t) => !isDone(t) && !t.product && !t.name.trim() && t.stage === stage);
      await actions.saveThread(id ? { id, ...patch } : whole ? { id: whole.id, ...patch, product, name: PRODUCT_LABEL[product] } : { ...shown, ...patch, product, name: PRODUCT_LABEL[product] });
      setToast({ msg: `${name} · ${PRODUCT_LABEL[row.product]} saved` });
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : "Couldn't save. Try again.", err: true });
    }
  };

  // The Client list's stage picker: add the newly ticked stages, change dates and labels, finish the unticked ones (or drop
  // them if they hadn't started), then make the client's own stage the furthest one running (or `idle` with none).
  const saveStages: SaveStages = async (c, entries, idle) => {
    const today = localDate(0);
    const open = c.threads.filter((t) => !isDone(t));
    try {
      for (const e of entries) {
        const t = e.id ? open.find((x) => x.id === e.id) : undefined;
        const end = e.end || null;
        if (t) {
          if (t.started_on !== e.start || t.go_live !== end || t.name !== e.name || t.product !== e.product)
            await actions.saveThread({ id: t.id, started_on: e.start, go_live: end, name: e.name, product: e.product });
        } else {
          await actions.saveThread({ client_id: c.id, stage: e.stage, name: e.name, product: e.product, started_on: e.start, go_live: end,
            product_owner_id: c.product_owner_id, csm_id: c.csm_id ?? null });
        }
      }
      for (const t of open.filter((x) => !entries.some((e) => e.id === x.id))) {
        if (t.started_on >= today) await actions.deleteThread(t.id);
        else await actions.saveThread({ id: t.id, done_on: today });
      }
      const ran = entries.map((e) => e.stage).filter((s): s is Stage => s !== "other");
      const head = ran.length ? STAGES[Math.max(...ran.map((s) => STAGES.indexOf(s)))] : idle;
      if (head !== c.stage) await actions.updateClient(c.id, { stage: head });
      setToast({ msg: `${c.name}: stages saved` });
      return true;
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : "Couldn't save. Try again.", err: true });
      return false;
    }
  };

  const move = async (id: string, to: FeatureStatus) => {
    const name = board?.features.find((f) => f.id === id)?.name;
    try {
      await actions.moveFeature(id, to);
      setToast({ msg: `${name ?? "Moved"} → ${STATUS_LABEL[to]}${to === "merged_prod" ? " · now in Shipped" : ""}` });
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : "Couldn't move it. Try again.", err: true });
    }
  };


  let status = "Loading";
  let statusClass = "";
  if (mode === "demo") status = "Demo data";
  else if (state === "error") { status = "Offline"; statusClass = "err"; }
  else if (state === "ready") {
    const ago = relativeTime(lastSync ? new Date(lastSync).toISOString() : null);
    status = connected ? `Live · ${ago}` : `Loaded ${ago}`;
    statusClass = connected ? "on" : "";
  }

  // Nothing until we know who this is (avoids a flash of the wrong door), then the landing page unless editing or just looking.
  if (!access.ready) return null;
  if (!access.canEdit && entry !== "view") {
    const stats = board && {
      live: clientCount(board.clients.filter((c) => isLiveStage(c.stage))),
      going: clientCount(board.clients.filter((c) => isInProgressStage(c.stage))),
      shipping: board.features.filter((f) => inFlightFeature(f.status)).length,
    };
    // Clients on the landing mat sit at their real stage, with the days they've been there (from the running stage).
    const today = localDate(0);
    const COL: Partial<Record<Stage, number>> = { onboarding: 1, integration: 2, uat: 3, prod_refresh: 4, cycle_live: 5, mid_year_cycle: 5, bonus_cycle: 5 };
    const clients = board && board.clients.filter((c) => COL[c.stage]).map((c) => {
      const t = c.threads.find((x) => !isDone(x) && x.stage === c.stage && x.started_on <= today);
      return { id: c.id, name: c.name, logo: logoSrc(c), col: COL[c.stage] as number,
        days: t ? Math.round((Date.parse(today) - Date.parse(t.started_on)) / 86_400_000) : null, late: t ? daysLate(t, today) : 0 };
    });
    return <Landing access={access} onView={enterView} stats={stats} clients={clients} startEditing={entry === "edit-door"} key={entry} />;
  }

  return (
    <CanEdit.Provider value={access.canEdit}>
    <PeopleColors.Provider value={colors}>
      <header className="gnav">
        <div className="wrap">
          <a className="brand" href="#overview">
            <BrandMark />
            Lineup
          </a>
          <nav className="nav" aria-label="Views">
            {VIEWS.map((v) => (
              <a key={v} href={`#${v}`} aria-current={view === v || (view === "client" && v === "list") ? "page" : undefined}>
                {VIEW_LABEL[v]}
              </a>
            ))}
          </nav>
          <div className="tools">
            <div className={`status ${statusClass}`} role="status"><span className="dot" /><span>{status}</span></div>
            {access.canEdit ? (
              <>
                <button className="btn sync" type="button" onClick={() => setPanel({ kind: "post", id: null })} disabled={!board}>Update</button>
                <button className="btn hdr-out" type="button" onClick={async () => { await access.signOut(); setPanel(null); toDoor(false); }}
                  title={access.email ? `Signed in as ${access.email}` : undefined}>Sign out</button>
              </>
            ) : access.ready && (
              <button className="btn sync" type="button" onClick={() => { setPanel(null); toDoor(true); }}>Sign in</button>
            )}
          </div>
        </div>
      </header>

      {mode === "demo" && (
        <div className="ribbon">
          <div className="wrap">
            <b>[ Demo data ]</b>
            <span>These clients and people are made up, and changes stay in this browser tab. Add your Supabase settings to save for everyone.</span>
          </div>
        </div>
      )}

      <main>
        <div className="wrap">
          {state === "loading" && !board && (
            <div className="skel" aria-label="Loading">
              <i style={{ width: "60%", height: 64 }} /><i style={{ width: "40%" }} /><i /><i /><i style={{ width: "80%" }} />
            </div>
          )}
          {state === "error" && !board && (
            <div className="errbox" role="alert">
              <h3>The board couldn&apos;t load</h3>
              <p>{error ?? "Supabase didn't answer."} Check the Supabase URL and key in your Vercel settings, and that the migration has been run.</p>
              <button className="btn pri" type="button" onClick={refresh}>Try again</button>
            </div>
          )}
          {board && view === "overview" && (
            <Overview board={board} q={q} match={match} open={open} onSearch={setQ} onPost={() => setPanel({ kind: "post", id: null })} />
          )}
          {board && view === "list" && <ClientList board={board} q={q} match={match} open={open} onSearch={setQ} save={saveClient} saveTrack={saveTrack} saveStages={saveStages} />}
          {board && view === "products" && <ClientList key="products" byProduct board={board} q={q} match={match} open={open} onSearch={setQ} save={saveClient} saveTrack={saveTrack} saveStages={saveStages} />}
          {board && view === "client" && pageId && <ClientPage board={board} id={pageId} onPanel={setPanel} actions={actions} saveStages={saveStages} onToast={(msg, o) => setToast({ msg, err: o?.err, undo: o?.undo })} />}
          {board && view === "delivery" && <Delivery board={board} q={q} match={match} onSearch={setQ} onPanel={setPanel} />}
          {board && view === "people" && <People board={board} q={q} match={match} open={open} onSearch={setQ} />}
          {board && view === "features" && <Features board={board} q={q} match={match} open={open} onSearch={setQ} onMove={move} />}
        </div>
      </main>


      {board && (
        <Drawer panel={panel} board={board} actions={actions} access={access} onClose={() => setPanel(null)}
          onToast={(msg, err) => setToast({ msg, err })} onOpen={openPanel} />
      )}
      {toast && (
        <div className={`toast${toast.err ? " err" : ""}`} role="status">
          {toast.msg}
          {toast.undo && <button type="button" className="toast-undo" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </PeopleColors.Provider>
    </CanEdit.Provider>
  );
}
