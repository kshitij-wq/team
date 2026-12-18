"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { Access } from "@/lib/auth";
import { BrandMark, CountUp, Logo } from "./ui";

export type LandingStats = { live: number; going: number; shipping: number };
/** A client on the landing mat: where it is now (1 Onboarding … 4 Prod refresh, 5 Live), how many days it has been
 * there (from its running stage, if dated) and how many days late it is. */
export type LandingClient = { id: string; name: string; logo: string | null; col: number; days: number | null; late: number };

/** Five real clients at their real stage: one per stage where possible (logos first), a fresh pick each visit. */
function pickClients(all: LandingClient[]): LandingClient[] {
  const shuffle = (xs: LandingClient[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const pool = [...shuffle(all.filter((c) => c.logo)), ...shuffle(all.filter((c) => !c.logo))];
  const one = [1, 2, 3, 4, 5].map((k) => pool.find((c) => c.col === k)).filter((c): c is LandingClient => !!c);
  const rest = pool.filter((c) => !one.includes(c));
  // Furthest along at the top, live ones at the bottom: a stair down the mat.
  return [...one, ...rest].slice(0, 5).sort((a, b) => (a.col === 5 ? 1 : 0) - (b.col === 5 ? 1 : 0) || b.col - a.col);
}

const COLS = ["Onboarding", "Integration", "UAT", "Prod refresh", "Live"];

/** The cutting mat: real clients sit in their stage, with a measured line for the days they've been there. Decorative. */
function MatBoard({ stats, clients }: { stats: LandingStats | null; clients: LandingClient[] | null }) {
  // Picked once, when the clients first arrive, so live updates don't reshuffle the board.
  const [rows, setRows] = useState<LandingClient[]>([]);
  useEffect(() => { if (!rows.length && clients?.length) setRows(pickClients(clients)); }, [clients, rows.length]);
  return (
    <div className="mat-board" aria-hidden="true">
      <div className="mat-cols">{COLS.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="mat-rows">
        {rows.map((r, i) => (
          <div key={r.id} className="mat-row" style={{ ["--i" as string]: i } as CSSProperties}>
            {r.days != null && r.col < 5 && (
              <div className={`mat-dim${r.late ? " late" : ""}`} style={{ gridColumn: r.col }}><b>{r.late ? `${r.days} days · ${r.late} late` : `${r.days} days`}</b></div>
            )}
            {/* a live client sits at the right edge, its card reaching back over Prod refresh so the name fits */}
            <div className={`mat-chip${r.col === 5 ? " end" : ""}`} style={{ gridColumn: r.col < 5 ? `${r.col} / span 2` : "4 / span 2" }}>
              <Logo name={r.name} src={r.logo} /><b>{r.name}</b>{r.col === 5 && <i className="mat-live" />}
            </div>
          </div>
        ))}
      </div>
      {stats && (
        <div className="mat-stats">
          <span><b><CountUp value={stats.live} ms={1200} /></b>live</span>
          <span><b><CountUp value={stats.going} ms={1200} /></b>in progress</span>
          <span><b><CountUp value={stats.shipping} ms={1200} /></b>features in flight</span>
        </div>
      )}
    </div>
  );
}

/**
 * The front door: the product on the left, two doors on the right. Editors have the keys (email and password,
 * checked against the editors list); everyone else is just looking: straight in, view only.
 */
export function Landing({ access, onView, stats, clients, startEditing = false }: {
  access: Access; onView: () => void; stats: LandingStats | null; clients: LandingClient[] | null; startEditing?: boolean;
}) {
  const [editing, setEditing] = useState(startEditing);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tried = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (editing) emailRef.current?.focus(); }, [editing]);

  // A real account that isn't on the editors list can't edit: say so, and sign it out so it doesn't linger.
  useEffect(() => {
    if (!access.ready || !access.email || access.canEdit) return;
    if (tried.current) setErr(access.problem
      ? `Your password is right, but Lineup couldn't check the editors list (${access.problem}). Run the sign-in SQL in Supabase, then try again.`
      : `Your password is right, but ${access.email} isn't on Lineup's editors list. Add it to the editors table in Supabase, or pick “Just looking, thanks” to view.`);
    tried.current = false;
    setBusy(false);
    access.signOut();
  }, [access.ready, access.email, access.canEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    tried.current = true;
    try {
      await access.signIn(email, password);
      // Editors go straight in once their role is looked up; the effect above handles everyone else.
    } catch (x) {
      tried.current = false;
      setErr(x instanceof Error ? x.message : "Couldn't sign in. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="landing">
      <section className="land-art">
        <div className="mat-ruler top" aria-hidden="true">
          {[10, 20, 30, 40, 50, 60, 70].map((n) => <span key={n} style={{ left: `${(n / 80) * 100}%` }}>{n}</span>)}<span className="unit">days</span>
        </div>
        <div className="mat-ruler left" aria-hidden="true">
          {[10, 20, 30, 40, 50].map((n) => <span key={n} style={{ top: `${(n / 60) * 100}%` }}>{n}</span>)}
        </div>
        <div className="land-art-in">
          <p className="mat-word" aria-hidden="true">Lineup</p>
          <h1 className="mat-head">Every client’s road to <em>cycle live.</em></h1>
          <p className="mat-lede">Clients, products, people and features in one place, for the whole CompUp team: where each client stands, who owns it, and what ships next.</p>
          <MatBoard stats={stats} clients={clients} />
        </div>
      </section>

      <main className="land-side">
        <div className="land-logo"><BrandMark dark /><b>CompUp</b></div>
        <div className="land-box">
          <h2>{editing ? "Keys, please." : "Welcome to Lineup"}</h2>
          <p className="land-sub">{editing ? "Use your editor email and password." : "Pick how you want in."}</p>

          {editing ? (
            <form className="form land-form" onSubmit={submit}>
              <div className="field"><label htmlFor="s-email">Email</label>
                <input ref={emailRef} className="in" id="s-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@compup.io" /></div>
              <div className="field"><label htmlFor="s-pass">Password</label>
                <input className="in" id="s-pass" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
              {err && <p className="formerr" role="alert">{err}</p>}
              <button className="door door-edit" type="submit" disabled={busy}><span className="door-t"><b>{busy ? "Signing in…" : "Sign in"}</b></span><i aria-hidden="true">→</i></button>
              <button type="button" className="land-back" onClick={() => { setEditing(false); setErr(null); }}>← Back</button>
            </form>
          ) : (
            <div className="doors">
              <button type="button" className="door door-edit" onClick={() => setEditing(true)}>
                <span className="door-t"><b>I’ve got the keys</b><small>Editors · sign in to make changes</small></span><i aria-hidden="true">→</i>
              </button>
              <button type="button" className="door door-view" onClick={onView}>
                <span className="door-t"><b>Just looking, thanks</b><small>View everything · no sign-in</small></span><i aria-hidden="true">→</i>
              </button>
            </div>
          )}
        </div>
        <p className="land-foot">Powered by <b>CompUp</b></p>
      </main>
    </div>
  );
}
