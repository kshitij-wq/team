"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { Access } from "@/lib/auth";
import { clientCount, localDate, plural, shortDate } from "@/lib/format";
import { inFlightFeature, isInProgressStage, isLiveStage, type Board } from "@/lib/types";
import { BrandMark, CountUp, Logo, firstName } from "./ui";

export type LandingStats = { live: number; going: number; shipping: number };
export type LandingClient = { id: string; name: string; logo: string | null };

export type Fact = { icon: string; text: string };

/** Little true things about the board, for the card on the landing page. Only what anyone can already see. */
export function landingFacts(board: Board): Fact[] {
  const today = localDate(0);
  const facts: Fact[] = [];
  const wentLive = board.clients.filter((c) => isLiveStage(c.stage) && c.go_live && c.go_live <= today)
    .sort((a, b) => (b.go_live ?? "").localeCompare(a.go_live ?? ""))[0];
  if (wentLive) facts.push({ icon: "🎉", text: `${wentLive.name} went live on ${shortDate(wentLive.go_live)}.` });
  const next = board.clients.filter((c) => isInProgressStage(c.stage) && c.go_live && c.go_live >= today)
    .sort((a, b) => (a.go_live ?? "").localeCompare(b.go_live ?? ""))[0];
  if (next) facts.push({ icon: "🚀", text: `Next up: ${next.name} goes live on ${shortDate(next.go_live)}.` });
  const building = board.features.filter((f) => inFlightFeature(f.status)).length;
  if (building) facts.push({ icon: "🛠️", text: `${plural(building, "feature")} being built right now.` });
  const shipped = board.features.filter((f) => f.status === "merged_prod" && (f.shipped_at ?? "").slice(0, 7) === today.slice(0, 7)).length;
  if (shipped) facts.push({ icon: "📦", text: `${plural(shipped, "feature")} shipped this month.` });
  const load = new Map<string, number>();
  for (const c of board.clients) if (c.productOwner) load.set(c.productOwner.name, (load.get(c.productOwner.name) ?? 0) + 1);
  const top = [...load].sort((a, b) => b[1] - a[1])[0];
  if (top) facts.push({ icon: "🏆", text: `${firstName(top[0])} looks after the most clients: ${top[1]}.` });
  facts.push({ icon: "👋", text: `${plural(board.people.length, "person", "people")}, ${plural(clientCount(board.clients), "client")}, one board.` });
  return facts;
}

/** Hello for the time of day, in the visitor's own clock. */
function greeting(h: number) {
  if (h >= 5 && h < 12) return "Good morning ☀️";
  if (h >= 12 && h < 17) return "Good afternoon 🌤️";
  if (h >= 17 && h < 22) return "Good evening 🌙";
  return "Night owl mode 🦉";
}

/** One fact at a time, a new one every few seconds; hovering or focusing it holds it still. */
function FactCard({ facts }: { facts: Fact[] }) {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || facts.length < 2) return;
    const t = setInterval(() => setI((k) => (k + 1) % facts.length), 4200);
    return () => clearInterval(t);
  }, [held, facts.length]);
  if (!facts.length) return null;
  const f = facts[i % facts.length];
  return (
    <div className="land-fun" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} tabIndex={0}
      aria-roledescription="rotating facts" aria-label="Around CompUp">
      <span className="land-fun-ic" aria-hidden="true" key={`i${i}`}>{f.icon}</span>
      <span className="land-fun-t">
        <small>Around CompUp</small>
        <span key={i} className="land-fun-txt" aria-live="polite">{f.text}</span>
      </span>
      <span className="land-fun-dots" aria-hidden="true">{facts.map((_, k) => <i key={k} className={k === i % facts.length ? "on" : undefined} />)}</span>
    </div>
  );
}

/** Five real clients for the animation, a fresh random pick each visit; clients with a logo first. */
function pickClients(all: LandingClient[]): LandingClient[] {
  const shuffle = (xs: LandingClient[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  return [...shuffle(all.filter((c) => c.logo)), ...shuffle(all.filter((c) => !c.logo))].slice(0, 5);
}

const STAGES = ["Onboarding", "Integration", "UAT", "Prod refresh", "Live"];

/** The animation: real clients move through the stages and light up green when they go live. Decorative only. */
function Pipeline({ stats, clients }: { stats: LandingStats | null; clients: LandingClient[] | null }) {
  // Picked once, when the clients first arrive, so live updates don't reshuffle the lanes mid-animation.
  const [chips, setChips] = useState<LandingClient[]>([]);
  useEffect(() => { if (!chips.length && clients?.length) setChips(pickClients(clients)); }, [clients, chips.length]);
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
          <span><i className="pulse" /><b><CountUp value={stats.live} ms={1400} /></b> live now</span>
          <span><b><CountUp value={stats.going} ms={1400} /></b> going live</span>
          <span><b><CountUp value={stats.shipping} ms={1400} /></b> features in flight</span>
        </div>
      )}
    </div>
  );
}

/**
 * The front door: the product on the left, two doors on the right. Editors have the keys (email and password,
 * checked against the editors list); everyone else is just looking: straight in, view only.
 */
export function Landing({ access, onView, stats, clients, facts, startEditing = false }: {
  access: Access; onView: () => void; stats: LandingStats | null; clients: LandingClient[] | null; facts: Fact[]; startEditing?: boolean;
}) {
  const [hello] = useState(() => greeting(new Date().getHours()));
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
        <FactCard facts={facts} />
        <div className="land-box">
          {!editing && <p className="land-hello">{hello}</p>}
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
