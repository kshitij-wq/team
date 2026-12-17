import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { initials, logoSrc, TONE_COLOR, type Tone } from "@/lib/format";

export function Tag({ tone = 0, children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`bd t${tone}`}>{children}</span>;
}

/** Each person's colour, by name. Filled in by the app from the people on the board. */
export const PeopleColors = createContext<Map<string, string>>(new Map());
/** False for viewers: anyone with the link can look, only signed-in editors see the buttons that change things. */
export const CanEdit = createContext(true);
export const useCanEdit = () => useContext(CanEdit);

/** The colour for a person's name, as a style that sets `--pc`; empty for anyone who isn't on the team. */
export function usePersonStyle(name: string | null | undefined): CSSProperties | undefined {
  const color = useContext(PeopleColors).get(name ?? "");
  return color ? ({ ["--pc" as string]: color } as CSSProperties) : undefined;
}

export function Avatar({ name, size, bare }: { name: string; size?: "md" | "lg"; bare?: boolean }) {
  const style = usePersonStyle(name);
  return (
    <span className={`av${size ? ` ${size}` : ""}${style ? " c" : ""}`} style={style} title={bare ? undefined : name} aria-hidden={bare || undefined}>
      {initials(name)}
    </span>
  );
}

/** A person's name in their colour. */
export function PersonName({ name, as: Tag = "b", className = "", text }: { name: string; as?: "b" | "span"; className?: string; text?: string }) {
  const style = usePersonStyle(name);
  return <Tag className={`${className}${style ? " pname" : ""}`.trim() || undefined} style={style} title={text && text !== name ? name : undefined}>{text ?? name}</Tag>;
}

/** Overlapping avatars; hovering them lists everyone, including those behind the "+N". */
export function Avatars({ names, max = 4 }: { names: string[]; max?: number }) {
  return (
    <span className="avs" role="img" aria-label={names.length ? `Team: ${names.join(", ")}` : "No one yet"}>
      {names.slice(0, max).map((n) => (
        <Avatar key={n} name={n} bare />
      ))}
      {names.length > max && <em aria-hidden="true">+{names.length - max}</em>}
      {names.length > 0 && (
        <span className="avs-tip" aria-hidden="true">
          <b>{names.length === 1 ? "1 person" : `${names.length} people`}</b>
          {names.map((n) => <TipName key={n} name={n} />)}
        </span>
      )}
    </span>
  );
}

function TipName({ name }: { name: string }) {
  return <span style={usePersonStyle(name)}><i aria-hidden="true" />{name}</span>;
}

/** A client's logo, or its initials when there is no logo or it fails to load. */
export function Logo({ name, size, src, children }: { name: string; size?: "lg"; src?: string | null; children?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed && !children) {
    return (
      <span className={`logo img${size ? ` ${size}` : ""}`}>
        <img src={src} alt={`${name} logo`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      </span>
    );
  }
  return <span className={`logo${size ? ` ${size}` : ""}`}>{children ?? initials(name)}</span>;
}

/** A client's logo, small; hovering it shows the client's name. */
export function ClientMark({ name, src }: { name: string; src?: string | null }) {
  return (
    <span className="cmark" role="img" aria-label={`Client: ${name}`}>
      <Logo name={name} src={src} />
      <span className="cmark-tip" aria-hidden="true">{name}</span>
    </span>
  );
}

/** A row of client logos: the first few, then "+N" listing the rest on hover. */
export function ClientMarks({ clients, max = 7 }: { clients: { id: string; name: string; website?: string | null; logo_url?: string | null }[]; max?: number }) {
  const shown = clients.length > max ? clients.slice(0, max - 1) : clients;
  const rest = clients.slice(shown.length);
  return (
    <span className="cmarks">
      {shown.map((c) => <ClientMark key={c.id} name={c.name} src={logoSrc(c)} />)}
      {rest.length > 0 && (
        <span className="cmore" role="img" aria-label={`and ${rest.map((c) => c.name).join(", ")}`}>
          +{rest.length}
          <span className="avs-tip" aria-hidden="true">
            <b>{rest.length} more</b>
            {rest.map((c) => <span key={c.id}>{c.name}</span>)}
          </span>
        </span>
      )}
    </span>
  );
}

/** The CompUp tile: white (Lineup's logo on dark backgrounds) or `dark`, CompUp's own navy app icon. */
export function BrandMark({ dark = false }: { dark?: boolean }) {
  const id = dark ? "lcd" : "lc";
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><clipPath id={id}><circle cx="38" cy="65" r="24" /></clipPath></defs>
      <rect width="100" height="100" rx="22" fill={dark ? "#10223C" : "#fff"} />
      <circle cx="38" cy="65" r="24" fill="#F0B941" />
      <path d="M45 11H85V38A20 20 0 0 1 45 38Z" fill="#EB6632" />
      <path d="M45 11H85V38A20 20 0 0 1 45 38Z" fill={dark ? "#fff" : "#10223C"} clipPath={`url(#${id})`} />
    </svg>
  );
}

export function Square() {
  return <i className="sq" />;
}

export function Icon({ name }: { name: "search" | "cal" | "plus" | "x" | "puzzle" | "chev" }) {
  const paths: Record<string, ReactNode> = {
    search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
    cal: (<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>),
    plus: <path d="M12 5v14M5 12h14" />,
    x: <path d="M18 6 6 18M6 6l12 12" />,
    chev: <path d="m9 6 6 6-6 6" />,
    // A feature that isn't tied to a client (CompUp platform work).
    puzzle: <path d="M19.44 7.85c-.05.32.06.65.29.88l1.57 1.57a2.41 2.41 0 0 1 0 3.41l-1.61 1.61a.98.98 0 0 1-.84.28c-.47-.07-.8-.48-.97-.93a2.5 2.5 0 1 0-3.21 3.21c.45.17.86.5.93.97a.98.98 0 0 1-.28.84l-1.61 1.61a2.41 2.41 0 0 1-3.41 0l-1.57-1.57a1.03 1.03 0 0 0-.88-.29c-.49.07-.84.5-1.02.97a2.5 2.5 0 1 1-3.24-3.24c.46-.18.89-.53.97-1.02a1.03 1.03 0 0 0-.29-.88l-1.57-1.57a2.41 2.41 0 0 1 0-3.41L4.23 8.77c.24-.24.58-.35.92-.3.51.08.88.53 1.07 1.01a2.5 2.5 0 1 0 3.26-3.26c-.48-.2-.93-.56-1.01-1.07-.05-.34.06-.68.3-.92l1.53-1.53a2.41 2.41 0 0 1 3.41 0l1.57 1.57c.23.23.56.34.88.29.49-.07.84-.5 1.02-.97a2.5 2.5 0 1 1 3.24 3.24c-.46.18-.89.53-.97 1.02Z" />,
  };
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

/** A small trend line: the last point is marked in the tone's colour. */
/**
 * A number that counts up from zero when it first shows (it feels freshly fetched), then ticks from the old value
 * to any new one. Screen readers get the final value; people who prefer less motion see it straight away.
 */
export function CountUp({ value, ms = 1100 }: { value: number; ms?: number }) {
  const [n, setN] = useState(0);
  const shown = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { shown.current = value; setN(value); return; }
    const from = shown.current, start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      shown.current = Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3)));
      setN(shown.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <><span aria-hidden="true">{n}</span><span className="sr">{value}</span></>;
}

export function Spark({ values, tone }: { values: number[]; tone: Tone }) {
  if (values.length < 2) return null;
  const w = 76, h = 26, mx = Math.max(...values), mn = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - mn) / (mx - mn || 1)) * h]);
  const last = pts[pts.length - 1];
  return (
    <svg className="sp" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline pathLength={1}
        points={pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}
        fill="none" stroke="currentColor" strokeOpacity=".4" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"
      />
      <circle cx={last[0]} cy={last[1]} r="3" fill={TONE_COLOR[tone]} stroke="var(--band)" strokeWidth="1.5" />
    </svg>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

/** Pick a person, shown as their avatar and coloured name. The native select sits on top, so click, keyboard and screen readers work as usual. */
/** "Kesava Reddy" → "Kesava"; keeps short first parts like "J Prasath" whole. */
export const firstName = (n: string) => { const [a] = n.split(" "); return a.length > 2 ? a : n; };

export function PersonSelect({ value, people, onChange, label, empty = "No one yet", disabled }: {
  value: string | null | undefined; people: { id: string; name: string }[]; onChange: (id: string | null) => void; label: string; empty?: string; disabled?: boolean;
}) {
  const person = people.find((p) => p.id === value);
  const color = useContext(PeopleColors).get(person?.name ?? "");
  return (
    <span className={`psel${color ? " tint" : ""}`} style={color ? ({ ["--c" as string]: color } as CSSProperties) : undefined}>
      {person
        ? <span className="psel-v"><Avatar name={person.name} bare /><PersonName name={person.name} as="span" text={firstName(person.name)} /></span>
        : <span className="psel-v muted">{empty}</span>}
      <select value={value ?? ""} aria-label={label} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{empty}</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </span>
  );
}
