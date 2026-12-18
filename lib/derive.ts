import { countToday } from "./sample";
import { localDate } from "./format";
import { stagesHealth } from "./threads";
import type { ActivityView, Board, ClientView, FeatureView, PersonView, Tables, TaskView, Thread } from "./types";

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
const byStart = (a: Thread, b: Thread) => a.started_on.localeCompare(b.started_on) || a.name.localeCompare(b.name);

/** Join the raw tables into the shapes the screens render. */
export function deriveBoard(t: Tables): Board {
  const day = localDate(0);
  const person = new Map(t.people.map((p) => [p.id, p]));
  const client = new Map(t.clients.map((c) => [c.id, c]));
  const feature = new Map(t.features.map((f) => [f.id, f]));

  const features: FeatureView[] = t.features
    .map((f) => ({
      ...f,
      client: f.client_id ? client.get(f.client_id) ?? null : null,
      productOwner: f.product_owner_id ? person.get(f.product_owner_id) ?? null : null,
      owners: t.feature_owners
        .filter((o) => o.feature_id === f.id)
        .map((o) => person.get(o.person_id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .sort(byName),
    }))
    .sort(byName);

  const clients: ClientView[] = t.clients
    .map((c) => {
      const owner = c.product_owner_id ? person.get(c.product_owner_id) ?? null : null;
      const members = t.client_people
        .filter((m) => m.client_id === c.id)
        .map((m) => person.get(m.person_id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .sort(byName);
      const csm = c.csm_id ? person.get(c.csm_id) ?? null : null;
      // Owner first, then the CSM, then everyone else on it (each once): the same people whose People row lists this client.
      const team = [owner, csm, ...members].filter((p, i, all): p is NonNullable<typeof p> => !!p && all.findIndex((x) => x?.id === p.id) === i);
      const threads = (t.threads ?? []).filter((x) => x.client_id === c.id).sort(byStart);
      // Health follows the running stages unless someone set it by hand (before the health migration: when it has a reason).
      const fromStages = stagesHealth(threads, day);
      const auto = c.health_auto ?? !c.health_reason;
      return { ...c, productOwner: owner, csm, team, features: features.filter((f) => f.client_id === c.id), threads,
        items: (t.client_items ?? []).filter((x) => x.client_id === c.id).sort((a, b) => b.created_at.localeCompare(a.created_at)),
        healthFromStages: fromStages, healthAuto: auto && fromStages != null, healthNow: auto && fromStages ? fromStages : c.health };
    })
    .sort(byName);

  const people: PersonView[] = t.people
    .map((p) => {
      const clientIds = new Set([
        ...t.client_people.filter((m) => m.person_id === p.id).map((m) => m.client_id),
        ...t.clients.filter((c) => c.product_owner_id === p.id || c.csm_id === p.id).map((c) => c.id),
      ]);
      const featureIds = new Set([
        ...t.feature_owners.filter((o) => o.person_id === p.id).map((o) => o.feature_id),
        ...t.features.filter((f) => f.product_owner_id === p.id).map((f) => f.id),
      ]);
      return {
        ...p,
        clients: t.clients.filter((c) => clientIds.has(c.id)).sort(byName),
        features: t.features.filter((f) => featureIds.has(f.id)).sort(byName),
      };
    })
    .sort(byName);

  const activity: ActivityView[] = [...t.activity]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((a) => ({
      ...a,
      person: a.person_id ? person.get(a.person_id) ?? null : null,
      client: a.client_id ? client.get(a.client_id) ?? null : null,
      feature: a.feature_id ? feature.get(a.feature_id) ?? null : null,
    }));

  // History from the database, with today's row always matching what's on screen.
  const today = countToday(t);
  const metrics = [...t.metrics_daily.filter((m) => m.day !== today.day), today].sort((a, b) =>
    a.day.localeCompare(b.day),
  );

  const tasks: TaskView[] = [...(t.tasks ?? [])]
    .sort((a, b) => b.day.localeCompare(a.day) || a.created_at.localeCompare(b.created_at))
    .map((x) => ({
      ...x,
      person: person.get(x.person_id) ?? null,
      client: x.client_id ? client.get(x.client_id) ?? null : null,
    }));

  return { clients, people, features, activity, metrics, tasks, tasksReady: t.tasks != null, threads: t.threads ?? null, items: t.client_items ?? null };
}
