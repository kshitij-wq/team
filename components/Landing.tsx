"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { Access } from "@/lib/auth";
import { BrandMark, Logo } from "./ui";

export type LandingStats = { live: number; going: number; shipping: number };
export type LandingClient = { id: string; name: string; logo: string | null };

/** Five real clients for the animation, a fresh random pick each visit; clients with a logo first. */
function pickClients(all: LandingClient[]): LandingClient[] {
  const shuffle = (xs: LandingClient[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  return [...shuffle(all.filter((c) => c.logo)), ...shuffle(all.filter((c) => !c.logo))].slice(0, 5);
}

/** Count up to `to` once, quickly; people who prefer less motion see the number straight away. */
function useCountUp(to: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 1400);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return n;
}

const STAGES = ["Onboarding", "Integration", "UAT", "Prod refresh", "Live"];

/** The animation: real clients move through the stages and light up green when they go live. Decorative only. */
function Pipeline({ stats, clients }: { stats: LandingStats | null; clients: LandingClient[] | null }) {
  // Picked once, when the clients first arrive, so live updates don't reshuffle the lanes mid-animation.
  const [chips, setChips] = useState<LandingClient[]>([]);
  useEffect(() => { if (!chips.length && clients?.length) setChips(pickClients(clients)); }, [clients, chips.length]);
  const live = useCountUp(stats?.live ?? 0);
  const going = useCountUp(stats?.going ?? 0);
  const shipping = useCountUp(stats?.shipping ?? 0);
  return (
    <div className="pipe" aria-hidden="true">
      <div className="pipe-head">{STAGES.map((s) => <span key={s}>{s}</span>)}</div>
      <div className="pipe-lanes">
        {[0, 1, 2, 3, 4].map((k) => {
          const c = chips[k];
          return (
            <div key={k} className="pipe-lane">
              {c && <div className="pipe-chip" style={{ ["--d" as string]: `${-k * 2.3}s`, ["--k" as string]: (k * 3) % 5 } as CSSProperties}><Logo name={c.name} src={c.logo} /><b>{c.name}</b></div>}
            </div>
          );
        })}
      </div>
      {stats && (
        <div className="pipe-stats">
          <span><i className="pulse" /><b>{live}</b> live now</span>
          <span><b>{going}</b> going live</span>
          <span><b>{shipping}</b> features in flight</span>
        </div>
      )}
    </div>
  );
}

/**
 * The front door: the product on the left, two doors on the right. Editors take the wheel (email and password,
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
      : `Your password is right, but ${access.email} isn't on Lineup's editors list. Add it to the editors table in Supabase, or use Just looking.`);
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
        <div className="land-glow" aria-hidden="true" />
        <div className="land-art-in">
          <div className="land-mark"><BrandMark />Lineup</div>
          <div className="land-copy">
            <h1>Every client’s road to <em>cycle live.</em></h1>
            <p>Clients, products, people and features in one place, for the whole CompUp team: where each client stands, who owns it, and what ships next.</p>
          </div>
          <Pipeline stats={stats} clients={clients} />
        </div>
      </section>

      <main className="land-side">
        <div className="land-logo"><BrandMark dark /><b>CompUp</b></div>
        <div className="land-box">
          <h2>{editing ? "Sign in to edit" : "Welcome to Lineup"}</h2>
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
                <span className="door-t"><b>Take the wheel</b><small>Editors · sign in to make changes</small></span><i aria-hidden="true">→</i>
              </button>
              <button type="button" className="door door-view" onClick={onView}>
                <span className="door-t"><b>Just looking</b><small>View everything · no sign-in</small></span><i aria-hidden="true">→</i>
              </button>
            </div>
          )}
        </div>
        <p className="land-foot">Powered by <b>CompUp</b></p>
      </main>
    </div>
  );
}
