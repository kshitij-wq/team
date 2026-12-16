"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { personColors } from "@/lib/colors";
import { PeopleColors } from "./ui";
import { useRadar } from "@/lib/store";
import { STAGE_LABEL, STATUS_LABEL, relativeTime } from "@/lib/format";
import type { FeatureStatus, Stage } from "@/lib/types";
import { Overview } from "./Overview";
import { Clients, Features, People } from "./Boards";
import { ClientList } from "./ClientList";
import type { ClientPatch } from "@/lib/store";
import { Drawer, type Panel, type TaskPreset } from "./Drawer";
import type { TaskPatch } from "@/lib/types";

export type Opener = (kind: "client" | "person" | "feature" | "task", id: string | null, preset?: TaskPreset) => void;

const VIEWS = ["overview", "list", "clients", "people", "features"] as const;
const VIEW_LABEL: Record<(typeof VIEWS)[number], string> = {
  overview: "Overview", clients: "Clients", list: "Client list", people: "People", features: "Features",
};
type View = (typeof VIEWS)[number];

function viewFromHash(): View {
  const v = (typeof window !== "undefined" ? window.location.hash.slice(1) : "") as View;
  return VIEWS.includes(v) ? v : "overview";
}

export default function Radar() {
  const { board, mode, state, error, connected, lastSync, actions, refresh, setTasksSince } = useRadar();
  const [view, setView] = useState<View>("overview");
  const [q, setQ] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    const sync = () => {
      setView(viewFromHash());
      setPanel(null);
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
    const t = setTimeout(() => setToast(null), 3200);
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

  const colors = useMemo(() => personColors(board?.people ?? []), [board?.people]);

  const term = q.trim().toLowerCase();
  const match = useCallback(
    (...xs: unknown[]) => !term || xs.flat().filter(Boolean).join(" ").toLowerCase().includes(term),
    [term],
  );
  const open: Opener = (kind, id, preset) => setPanel({ kind, id, preset });

  const saveTask = async (id: string, patch: TaskPatch) => {
    try {
      await actions.updateTask(id, patch);
      setToast({ msg: "Task saved" });
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : "Couldn't save the task. Try again.", err: true });
    }
  };

  const saveClient = async (id: string, patch: ClientPatch) => {
    const name = board?.clients.find((c) => c.id === id)?.name ?? "Client";
    try {
      await actions.updateClient(id, patch);
      setToast({ msg: `${name} saved` });
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : "Couldn't save. Try again.", err: true });
    }
  };

  const move = async (kind: "client" | "feature", id: string, to: string) => {
    const name = kind === "client" ? board?.clients.find((c) => c.id === id)?.name : board?.features.find((f) => f.id === id)?.name;
    const label = kind === "client" ? STAGE_LABEL[to as Stage] : STATUS_LABEL[to as FeatureStatus];
    try {
      if (kind === "client") await actions.moveClient(id, to as Stage);
      else await actions.moveFeature(id, to as FeatureStatus);
      setToast({ msg: `${name ?? "Moved"} → ${label}` });
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : "Couldn't move it. Try again.", err: true });
    }
  };

  const counts = board
    ? { clients: board.clients.length, list: board.clients.length, people: board.people.length, features: board.features.filter((f) => f.status !== "shipped").length }
    : { clients: 0, list: 0, people: 0, features: 0 };

  let status = "Loading";
  let statusClass = "";
  if (mode === "demo") status = "Demo data";
  else if (state === "error") { status = "Offline"; statusClass = "err"; }
  else if (state === "ready") {
    const ago = relativeTime(lastSync ? new Date(lastSync).toISOString() : null);
    status = connected ? `Live · ${ago}` : `Loaded ${ago}`;
    statusClass = connected ? "on" : "";
  }

  return (
    <PeopleColors.Provider value={colors}>
      <header className="gnav">
        <div className="wrap">
          <a className="brand" href="#overview">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <defs><clipPath id="lc"><circle cx="38" cy="65" r="24" /></clipPath></defs>
              <rect width="100" height="100" rx="22" fill="#10223C" />
              <circle cx="38" cy="65" r="24" fill="#F0B941" />
              <path d="M45 11H85V38A20 20 0 0 1 45 38Z" fill="#EB6632" />
              <path d="M45 11H85V38A20 20 0 0 1 45 38Z" fill="#fff" clipPath="url(#lc)" />
            </svg>
            CompUp Team
          </a>
          <nav className="nav" aria-label="Views">
            {VIEWS.map((v) => (
              <a key={v} href={`#${v}`} aria-current={view === v ? "page" : undefined}>
                {VIEW_LABEL[v]}
                {v !== "overview" && <i> {counts[v]}</i>}
              </a>
            ))}
          </nav>
          <div className="tools">
            <div className={`status ${statusClass}`} role="status"><span className="dot" /><span>{status}</span></div>
            <button className="btn sync" type="button" onClick={() => setPanel({ kind: "update", id: null })} disabled={!board}>Post update</button>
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
            <Overview board={board} q={q} match={match} open={open} onSearch={setQ} onPost={() => setPanel({ kind: "update", id: null })} />
          )}
          {board && view === "clients" && <Clients board={board} q={q} match={match} open={open} onSearch={setQ} onMove={move} />}
          {board && view === "list" && <ClientList board={board} q={q} match={match} open={open} onSearch={setQ} save={saveClient} />}
          {board && view === "people" && <People board={board} q={q} match={match} open={open} onSearch={setQ} onTask={saveTask} setTasksSince={setTasksSince} />}
          {board && view === "features" && <Features board={board} q={q} match={match} open={open} onSearch={setQ} onMove={move} />}
        </div>
      </main>


      {board && (
        <Drawer panel={panel} board={board} actions={actions} onClose={() => setPanel(null)}
          onToast={(msg, err) => setToast({ msg, err })} onOpen={setPanel} />
      )}
      {toast && <div className={`toast${toast.err ? " err" : ""}`} role="status">{toast.msg}</div>}
    </PeopleColors.Provider>
  );
}
