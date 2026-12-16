import type { Client, Person } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Other ways people write some client names. Only used when a client with that name exists. */
const CLIENT_ALIASES: Record<string, string> = {
  "go digit": "Digit", godigit: "Digit", "physics wallah": "PW", fpi: "Future Pipe Industries",
  "latent view": "LatentView", vfs: "VFS Global", oxane: "Oxane Partners", "canara hsbc": "Canara HSBC Life Insurance",
};

/** Words that start client names but are too common to mean the client on their own. */
const COMMON = new Set(["spark", "tata", "life", "global", "international", "partners", "finance"]);

/**
 * Finds the client a piece of text is about: by full name, a known alias, a distinctive first word
 * ("Oxane" → Oxane Partners) or initials ("FPI" → Future Pipe Industries). The longest match wins,
 * and a word shared by two clients ("IIFL") matches neither.
 */
export function clientMatcher(clients: Pick<Client, "id" | "name">[]) {
  const terms = new Map<string, string | null>(); // term → client id, or null when ambiguous
  const add = (term: string, id: string) => {
    const t = norm(term);
    if (t.length < 2) return;
    terms.set(t, terms.has(t) && terms.get(t) !== id ? null : id);
  };
  const byName = new Map(clients.map((c) => [norm(c.name), c.id]));
  for (const c of clients) {
    add(c.name, c.id);
    const words = c.name.split(/\s+/);
    if (words.length > 1) {
      if (words[0].length >= 4 && !COMMON.has(words[0].toLowerCase())) add(words[0], c.id);
      const initials = words.map((w) => w[0]).join("");
      if (initials.length >= 3) add(initials, c.id);
    }
  }
  for (const [alias, name] of Object.entries(CLIENT_ALIASES)) {
    const id = byName.get(norm(name));
    if (id) terms.set(alias, id); // aliases are deliberate, so they win
  }
  // Full names always beat a partial word: a client literally called "RPG" still matches "RPG".
  for (const [name, id] of byName) terms.set(name, id);
  const list = [...terms.entries()].filter((e): e is [string, string] => !!e[1]).sort((a, b) => b[0].length - a[0].length);
  const patterns = list.map(([t, id]) => [new RegExp(`(^|[^a-z0-9])${escape(t)}([^a-z0-9]|$)`, "i"), id] as const);
  return (text: string | null | undefined): string | null => {
    const s = norm(text ?? "");
    if (!s) return null;
    for (const [re, id] of patterns) if (re.test(s)) return id;
    return null;
  };
}

/** Finds a person by full name, or by first name when only one person has it. */
export function personMatcher(people: Pick<Person, "id" | "name">[]) {
  const names = new Map<string, string | null>();
  const add = (n: string, id: string) => {
    const t = norm(n);
    if (t) names.set(t, names.has(t) && names.get(t) !== id ? null : id);
  };
  for (const p of people) add(p.name, p.id);
  for (const p of people) {
    const first = p.name.split(/\s+/)[0];
    if (first && first !== p.name && !people.some((o) => norm(o.name) === norm(first))) add(first, p.id);
  }
  const list = [...names.entries()].filter((e): e is [string, string] => !!e[1]).sort((a, b) => b[0].length - a[0].length);
  return {
    /** Exact name (or unique first name). */
    get: (text: string) => names.get(norm(text)) ?? null,
    /** A known name at the very start of a line, and the rest of the line. */
    atStart(line: string): { id: string; name: string; rest: string } | null {
      const s = line.replace(/^@/, "");
      for (const [n, id] of list) {
        if (s.toLowerCase().startsWith(n) && (s.length === n.length || /[^a-z0-9]/i.test(s[n.length]))) {
          return { id, name: s.slice(0, n.length), rest: s.slice(n.length) };
        }
      }
      return null;
    },
  };
}
