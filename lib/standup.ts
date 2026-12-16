import { clientMatcher, personMatcher } from "./match";
import type { Client, Person } from "./types";

export interface StandupRow {
  key: string;
  /** Who the task belongs to, when the name matched someone on the team. */
  person_id: string | null;
  /** The name as written, for people who aren't on the team yet. */
  personName: string;
  text: string;
  client_id: string | null;
}

const TIME = /^\s*(?:\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?|\[\d{1,2}:\d{2}[^\]]*\])\s*$/i;
const BULLET = /^\s*(?:[-*•◦▪‣·]|\d+[.)]|\[[ x]\])\s+/i;

/** Slack furniture and section headings that aren't tasks. */
function isNoise(line: string): boolean {
  const s = line.trim();
  if (!s) return true;
  if (TIME.test(s)) return true;
  if (/^\(edited\)$/i.test(s)) return true;
  if (/^(\d+\s+repl(y|ies)|view thread|last reply.*|new|today|yesterday|updates?|standup|eod|plan( for today)?)\s*:?$/i.test(s)) return true;
  if (/^(:[\w+-]+:\s*\d*\s*)+$/.test(s)) return true; // emoji reactions
  if (/:$/.test(s) && s.split(/\s+/).length <= 4) return true; // "Today's plan:"
  return false;
}

/**
 * Reads a standup pasted from Slack: a person's name on its own line (as Slack shows it, often with
 * the time) or before a colon, then their items one per line. Each item becomes a task, with the
 * client it mentions.
 */
export function parseStandup(text: string, people: Person[], clients: Client[]): StandupRow[] {
  const who = personMatcher(people);
  const findClient = clientMatcher(clients);
  const rows: StandupRow[] = [];
  let current: { id: string | null; name: string } | null = null;

  text.split(/\r?\n/).forEach((raw, i) => {
    let line = raw.replace(/\u00a0/g, " ").trim();
    if (!line) return;

    // "Kesava Reddy  11:53 AM", "Kesava Reddy:", "@Harshiv - LatentView bands update"
    const known = who.atStart(line);
    if (known) {
      const rest = known.rest.replace(/^\s*\([^)]*\)/, ""); // "Kshitij (you)"
      const sep = /^(?:\s*[:\-–—]\s*|\s+\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?\s*|\s*$)/i.exec(rest);
      if (sep) {
        current = { id: known.id, name: people.find((p) => p.id === known.id)?.name ?? known.name };
        line = rest.slice(sep[0].length).trim();
        if (!line) return;
      }
    } else {
      // Someone not on the team yet: "Rahul Sharma  11:53 AM"
      const unknown = /^@?([A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3})\s+\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?\s*$/i.exec(line);
      if (unknown) {
        current = { id: null, name: unknown[1] };
        return;
      }
    }

    line = line.replace(BULLET, "").trim();
    if (isNoise(line)) return;
    rows.push({
      key: `r${i}-${rows.length}`,
      person_id: current?.id ?? null,
      personName: current?.name ?? "",
      text: line.slice(0, 280),
      client_id: findClient(line),
    });
  });
  return rows;
}
