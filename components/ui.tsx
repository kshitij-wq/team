import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { initials, logoSrc, TONE_COLOR, type Tone } from "@/lib/format";

export function Tag({ tone = 0, children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`bd t${tone}`}>{children}</span>;
}

/** Each person's colour, by name. Filled in by the app from the people on the board. */
export const PeopleColors = createContext<Map<string, string>>(new Map());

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

export function Square() {
  return <i className="sq" />;
}

export function Icon({ name }: { name: "search" | "cal" | "plus" | "x" | "layers" | "chev" }) {
  const paths: Record<string, ReactNode> = {
    search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
    cal: (<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>),
    plus: <path d="M12 5v14M5 12h14" />,
    x: <path d="M18 6 6 18M6 6l12 12" />,
    chev: <path d="m9 6 6 6-6 6" />,
    layers: (<><path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 17 9 5 9-5" /></>),
  };
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

/** A small trend line: the last point is marked in the tone's colour. */
export function Spark({ values, tone }: { values: number[]; tone: Tone }) {
  if (values.length < 2) return null;
  const w = 76, h = 26, mx = Math.max(...values), mn = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - mn) / (mx - mn || 1)) * h]);
  const last = pts[pts.length - 1];
  return (
    <svg className="sp" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline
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

export function PersonSelect({ value, people, onChange, label, empty = "No one yet" }: {
  value: string | null | undefined; people: { id: string; name: string }[]; onChange: (id: string | null) => void; label: string; empty?: string;
}) {
  const person = people.find((p) => p.id === value);
  return (
    <span className="psel">
      {person
        ? <span className="psel-v"><Avatar name={person.name} bare /><PersonName name={person.name} as="span" text={firstName(person.name)} /></span>
        : <span className="psel-v muted">{empty}</span>}
      <select value={value ?? ""} aria-label={label} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{empty}</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </span>
  );
}
