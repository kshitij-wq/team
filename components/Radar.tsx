"use client";

import { useCallback, useEffect, useState } from "react";
import { useRadar } from "@/lib/store";
import { relativeTime } from "@/lib/format";
import { Overview } from "./Overview";
import { Clients, Features, People } from "./Boards";
import { Drawer, type Panel } from "./Drawer";

export type Opener = (kind: "client" | "person" | "feature", id: string | null) => void;

const VIEWS = ["overview", "clients", "people", "features"] as const;
type View = (typeof VIEWS)[number];

function viewFromHash(): View {
  const v = (typeof window !== "undefined" ? window.location.hash.slice(1) : "") as View;
  return VIEWS.includes(v) ? v : "overview";
}

export default function Radar() {
  const { board, mode, state, error, connected, lastSync, actions, refresh } = useRadar();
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

  const term = q.trim().toLowerCase();
  const match = useCallback(
    (...xs: unknown[]) => !term || xs.flat().filter(Boolean).join(" ").toLowerCase().includes(term),
    [term],
  );
  const open: Opener = (kind, id) => setPanel({ kind, id });

  const counts = board
    ? { clients: board.clients.length, people: board.people.length, features: board.features.filter((f) => f.status !== "shipped").length }
    : { clients: 0, people: 0, features: 0 };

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
    <>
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
            CompUp Radar
          </a>
          <nav className="nav" aria-label="Views">
            {VIEWS.map((v) => (
              <a key={v} href={`#${v}`} aria-current={view === v ? "page" : undefined}>
                {v[0].toUpperCase() + v.slice(1)}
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
          {board && view === "clients" && <Clients board={board} q={q} match={match} open={open} onSearch={setQ} />}
          {board && view === "people" && <People board={board} q={q} match={match} open={open} onSearch={setQ} />}
          {board && view === "features" && <Features board={board} q={q} match={match} open={open} onSearch={setQ} />}
        </div>
      </main>

      <footer>
        <div className="wrap">
          <div className="big">CompUp Radar.</div>
          <div className="row">
            <span>[ Who&apos;s on what, live ]</span>
            <span>{mode === "live" ? "Saved to Supabase · updates in real time" : "Demo mode · nothing is saved"}</span>
          </div>
        </div>
      </footer>

      {board && (
        <Drawer panel={panel} board={board} actions={actions} onClose={() => setPanel(null)}
          onToast={(msg, err) => setToast({ msg, err })} onOpen={setPanel} />
      )}
      {toast && <div className={`toast${toast.err ? " err" : ""}`} role="status">{toast.msg}</div>}
    </>
  );
}
