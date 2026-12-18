"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deriveBoard } from "./derive";
import { STAGE_LABEL, STATUS_LABEL, localDate } from "./format";
import { sampleTables } from "./sample";
import { getSupabase } from "./supabase";
import type { TrackerRow } from "./tracker";

export type NewTask = { day: string; person_id: string; client_id: string | null; status: TaskStatus; text: string };
import type {
  Activity, ActivityInput, Client, ClientHistory, ClientInput, FeatureInput, FeatureStatus, Kind, PersonInput, Stage, Tables,
  TaskInput, TaskPatch, TaskStatus, Thread, ThreadInput, ClientItem, ItemInput,
} from "./types";
import { threadLabel } from "./threads";

/** Fields the client list edits in place. */
export type ClientPatch = Partial<Pick<Client, "stage" | "health" | "go_live" | "product_owner_id" | "latest_update" | "csm_id" | "cycle_month" | "products" | "priority" | "health_reason" | "health_auto">>;

export type Mode = "demo" | "live";
export type LoadState = "loading" | "ready" | "error";

export interface RadarActions {
  saveClient(input: ClientInput): Promise<string>;
  deleteClient(id: string): Promise<void>;
  updateClient(id: string, patch: ClientPatch): Promise<void>;
  moveFeature(id: string, status: FeatureStatus): Promise<void>;
  /** Add a thread (no id: needs client_id and name) or change some of its fields. */
  saveThread(input: ThreadInput): Promise<string>;
  deleteThread(id: string): Promise<void>;
  /** Add an ask, risk, issue, decision or action (no id: needs client_id, kind and text), or change one. */
  saveItem(input: ItemInput): Promise<string>;
  deleteItem(id: string): Promise<void>;
  savePerson(input: PersonInput): Promise<string>;
  deletePerson(id: string): Promise<void>;
  saveFeature(input: FeatureInput): Promise<string>;
  deleteFeature(id: string): Promise<void>;
  postUpdate(input: ActivityInput): Promise<void>;
  deleteUpdate(id: string): Promise<void>;
  saveTasks(input: TaskInput): Promise<void>;
  /** Many tasks at once, e.g. from a pasted standup. */
  addTasks(rows: NewTask[]): Promise<void>;
  /** Apply a week of the Product & Engineering tracker. */
  importTracker(rows: TrackerRow[], movedOn: string): Promise<void>;
  updateTask(id: string, patch: TaskPatch): Promise<void>;
  deleteTask(id: string): Promise<void>;
  /** Every change and task recorded for one client, for its timeline. */
  loadHistory(clientId: string): Promise<ClientHistory>;
}

/** Turn a Supabase/PostgREST error into a sentence for the person who clicked. */
function friendly(error: { code?: string; message?: string } | null, what: string): Error {
  if (!error) return new Error(`Couldn't save the ${what}.`);
  if (error.code === "23505") return new Error(`A ${what} with that name already exists.`);
  if (error.code === "23514") return new Error(`Some of the ${what} details are too long or not allowed.`);
  if (error.code === "42501") return new Error("View only: sign in with an editor account to make changes.");
  return new Error(`Couldn't save the ${what}: ${error.message ?? "unknown error"}.`);
}

/** Picking a product owner before the column exists gets a clear next step. */
function featureError(error: { code?: string; message?: string }): Error {
  if (error.code === "PGRST204" || /product_owner_id/.test(error.message ?? ""))
    return new Error("Product owners need one database step: run the feature product owner migration in Supabase, then try again.");
  return friendly(error, "feature");
}

const COLS = {
  people: "id,name,role,title,status,focus,updated_at,created_at",
  clients: "*", // includes website and logo_url once that migration has run
  features: "*", // includes product_owner_id once the feature owner migration has run
  activity: "*", // includes field, old_value and new_value once the timeline migration has run
};

/** PostgREST answers with one of these when a table doesn't exist yet. */
const missingTable = (e: { code?: string } | null) => !!e && ["PGRST205", "42P01"].includes(e.code ?? "");

/** Supabase returns at most 1000 rows a request, so read in pages. */
async function fetchPaged<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await page(from, from + 999);
    if (r.error) return { data: null, error: r.error };
    rows.push(...(r.data ?? []));
    if (!r.data || r.data.length < 1000) return { data: rows, error: null };
  }
}

async function fetchAll(sb: SupabaseClient): Promise<Tables> {
  const [people, clients, clientPeople, features, featureOwners, activity, metrics, tracks, items] = await Promise.all([
    sb.from("people").select(COLS.people),
    sb.from("clients").select(COLS.clients),
    sb.from("client_people").select("client_id,person_id"),
    sb.from("features").select(COLS.features),
    sb.from("feature_owners").select("feature_id,person_id"),
    sb.from("activity").select(COLS.activity).order("at", { ascending: false }).limit(80),
    sb.from("metrics_daily").select("day,live,impl,building,blockers").order("day", { ascending: false }).limit(30),
    fetchPaged<Thread>((from, to) => sb.from("threads").select("*").order("started_on").order("id").range(from, to)),
    fetchPaged<ClientItem>((from, to) => sb.from("client_items").select("*").order("created_at").order("id").range(from, to)),
  ]);
  if (items.error && !missingTable(items.error)) throw new Error(items.error.message);
  if (tracks.error && !missingTable(tracks.error)) throw new Error(tracks.error.message);
  const failed = [people, clients, clientPeople, features, featureOwners, activity, metrics].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return {
    people: people.data ?? [],
    clients: clients.data ?? [],
    client_people: clientPeople.data ?? [],
    features: features.data ?? [],
    feature_owners: featureOwners.data ?? [],
    activity: activity.data ?? [],
    metrics_daily: metrics.data ?? [],
    tasks: null, // Daily tasks are hidden, so they aren't loaded (the table and its data stay)
    threads: tracks.data, // null until the threads migration has run
    client_items: items.data, // null until the parallel stages migration has run
  } as unknown as Tables;
}

/** Going live without a date sets today, like a client does. */
const liveDate = (input: ThreadInput, prev?: Thread): ThreadInput =>
  input.stage === "cycle_live" && prev?.stage !== "cycle_live" && !(input.go_live ?? prev?.go_live) ? { ...input, go_live: localDate(0) } : input;

/** A thread after a change, with the history the database trigger keeps (stage moves, first end date, end date
 * moves, since when it waits). */
function nextThread(prev: Thread | undefined, input: ThreadInput, id: string): Thread {
  const now = new Date().toISOString();
  const row: Thread = {
    client_id: "", name: "", product: null, stage: "onboarding", health: "good", started_on: localDate(0), go_live: null, cycle_month: "",
    product_owner_id: null, csm_id: null, next_step: "", waiting_on: "", checklist: [], stage_log: [], done_on: null, after_id: null,
    created_at: now, noted_at: null, last_note: "",
    ...prev, ...input, id, updated_at: now,
  };
  row.stage_log = !prev ? [{ stage: row.stage, on: row.started_on }]
    : prev.stage !== row.stage ? [...prev.stage_log, { stage: row.stage, on: localDate(0) }] : prev.stage_log;
  row.planned_end = prev ? prev.planned_end ?? row.go_live : row.go_live;
  row.end_moves = (prev?.end_moves ?? 0) + (prev?.go_live && row.go_live !== prev.go_live ? 1 : 0);
  row.waiting_since = !row.waiting_on ? null : prev && prev.waiting_on === row.waiting_on ? prev.waiting_since ?? null : localDate(0);
  return row;
}
const putThread = (list: Thread[] | null, row: Thread) => [...(list ?? []).filter((x) => x.id !== row.id), row];

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);

export function useRadar() {
  const sb = getSupabase();
  const mode: Mode = sb ? "live" : "demo";
  const [tables, setTables] = useState<Tables | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef<Tables | null>(null);
  current.current = tables;
  // Daily tasks are loaded from this day on; the People filters move it back when someone asks for older days.
  const [tasksSince, setTasksSinceState] = useState(() => localDate(-62));
  const since = useRef(tasksSince);
  since.current = tasksSince;

  const live = useRef(false); // realtime connected
  const synced = useRef(0);    // when the data was last loaded
  const refresh = useCallback(async () => {
    if (!sb) return;
    try {
      const t = await fetchAll(sb);
      setTables(t);
      setState("ready");
      setError(null);
      setLastSync(Date.now());
      synced.current = Date.now();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState((s) => (s === "loading" ? "error" : s));
    }
  }, [sb]);

  // After a save: with live updates connected, wait for the database's change events and refetch once (they arrive
  // within a moment and reset this same timer); without them, refetch straight away.
  const settle = useCallback(async () => {
    if (!live.current) return refresh();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 250);
  }, [refresh]);

  // First load, realtime subscription and refetch on focus.
  useEffect(() => {
    if (!sb) {
      setTables(sampleTables());
      setState("ready");
      setLastSync(Date.now());
      return;
    }
    refresh();
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(refresh, 250);
    };
    const channel = sb
      .channel("radar-board")
      .on("postgres_changes", { event: "*", schema: "public" }, schedule)
      .subscribe((status) => { live.current = status === "SUBSCRIBED"; setConnected(live.current); });
    // Back on the tab: live updates already kept the data current, so refetch only if they dropped or it's over a minute old.
    const onVisible = () => document.visibilityState === "visible" && (!live.current || Date.now() - synced.current > 60_000) && schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
      sb.removeChannel(channel);
    };
  }, [sb, refresh]);

  /** Load daily tasks from an earlier day; only ever widens the window. */
  const setTasksSince = useCallback((day: string) => {
    if (day < since.current) {
      since.current = day;
      setTasksSinceState(day);
      refresh();
    }
  }, [refresh]);

  /** Demo mode: apply a change locally, mirroring what the database triggers would log. */
  const demo = useCallback((fn: (t: Tables) => Tables) => {
    setTables((t) => (t ? fn(structuredClone(t)) : t));
    setLastSync(Date.now());
  }, []);

  const systemNote = (kind: Kind, text: string, client_id: string | null, feature_id: string | null = null,
    change?: Pick<Activity, "field" | "old_value" | "new_value">): Activity => ({
    id: uid(), at: new Date().toISOString(), person_id: null, kind, text, client_id, feature_id, source: "system", ...change,
  });
  /** The entry the database trigger logs when a client changes stage. */
  const stageNote = (name: string, id: string, from: Stage | null, to: Stage) =>
    systemNote(to === "cycle_live" ? "golive" : "milestone",
      from == null ? `${name} added as a client${to === "unsorted" ? "" : ` (${STAGE_LABEL[to]})`}`
        : to === "unsorted" ? `${name} moved back to Clients` : `${name} moved to ${STAGE_LABEL[to]}`,
      id, null, { field: "stage", old_value: from, new_value: to });

  const actions: RadarActions = useMemo(() => {
    if (!sb) {
      return {
        async saveClient(input) {
          const id = input.id ?? uid();
          if (current.current?.clients.some((c) => c.id !== id && c.name.toLowerCase() === input.name.toLowerCase()))
            throw new Error("A client with that name already exists.");
          demo((t) => {
            const prev = t.clients.find((c) => c.id === id);
            const row = { id, name: input.name, stage: input.stage, health: input.health, go_live: input.go_live,
              product_owner_id: input.product_owner_id, latest_update: input.latest_update, updated_at: new Date().toISOString(),
              website: input.website ?? "", logo_url: input.logo_url ?? "", csm_id: input.csm_id ?? null, cycle_month: input.cycle_month ?? "", parent_id: input.parent_id ?? null, products: input.products ?? [],
              priority: input.priority ?? null, health_reason: input.health_reason ?? "", health_auto: input.health_auto ?? prev?.health_auto ?? true };
            t.clients = prev ? t.clients.map((c) => (c.id === id ? row : c)) : [...t.clients, row];
            t.client_people = t.client_people.filter((m) => m.client_id !== id)
              .concat(input.team_ids.filter((p) => p !== input.product_owner_id).map((person_id) => ({ client_id: id, person_id })));
            if (!prev) t.activity.unshift(stageNote(row.name, id, null, row.stage));
            else {
              if (prev.stage !== row.stage) t.activity.unshift(stageNote(row.name, id, prev.stage, row.stage));
              if (prev.health !== row.health)
                t.activity.unshift(systemNote(row.health === "risk" ? "blocker" : "update",
                  row.health === "risk" ? `${row.name} flagged at risk` : row.health === "watch" ? `${row.name} marked to watch` : `${row.name} back to healthy`,
                  id, null, { field: "health", old_value: prev.health, new_value: row.health }));
            }
            return t;
          });
          return id;
        },
        async saveThread(input) {
          const id = input.id ?? uid();
          demo((t) => {
            const prev = t.threads?.find((x) => x.id === id);
            const row = nextThread(prev, liveDate(input, prev), id);
            t.threads = putThread(t.threads, row);
            const client = t.clients.find((c) => c.id === row.client_id)?.name ?? "";
            const who = `${client}: ${threadLabel(row)}`;
            const live = ["cycle_live", "mid_year_cycle", "bonus_cycle"].includes(row.stage);
            const note = (kind: Kind, text: string, change?: Pick<Activity, "field" | "old_value" | "new_value">) =>
              t.activity.unshift({ ...systemNote(kind, text, row.client_id, null, change), thread_id: id });
            const waits = (w: string) => (w === "client" ? "is waiting on the client" : w === "us" ? "is waiting on us" : "is not waiting on anyone");
            if (!prev) {
              note(live ? "golive" : "milestone", `${who} started`);
              if (row.waiting_on) note("update", `${who} ${waits(row.waiting_on)}`, { field: "waiting", old_value: "", new_value: row.waiting_on });
            } else {
              if (prev.stage !== row.stage) note(live ? "golive" : "milestone", `${client}: ${row.name || STAGE_LABEL[prev.stage as Stage] || "Thread"} is now in ${STAGE_LABEL[row.stage as Stage] ?? "Something else"}`);
              if (!prev.done_on && row.done_on) note("milestone", `${who} done`);
              if (prev.health !== row.health) note(row.health === "risk" ? "blocker" : "update", `${who} is ${row.health === "risk" ? "at risk" : row.health === "watch" ? "one to watch" : "back on track"}`);
              if (prev.waiting_on !== row.waiting_on) note("update", `${who} ${waits(row.waiting_on)}`, { field: "waiting", old_value: prev.waiting_on, new_value: row.waiting_on });
            }
            return t;
          });
          return id;
        },
        async deleteThread(id) {
          demo((t) => ({ ...t, threads: (t.threads ?? []).filter((x) => x.id !== id).map((x) => (x.after_id === id ? { ...x, after_id: null } : x)),
            activity: t.activity.map((a) => (a.thread_id === id ? { ...a, thread_id: null } : a)),
            client_items: (t.client_items ?? []).map((x) => (x.thread_id === id ? { ...x, thread_id: null } : x)) }));
        },
        async saveItem(input) {
          const id = input.id ?? uid();
          demo((t) => {
            const list = t.client_items ?? [];
            const prev = list.find((x) => x.id === id);
            const row: ClientItem = { client_id: "", thread_id: null, kind: "risk", text: "", severity: "", person_id: null, status: "open", answer: "",
              created_at: new Date().toISOString(), resolved_at: null, ...prev, ...input, id };
            t.client_items = prev ? list.map((x) => (x.id === id ? row : x)) : [...list, row];
            return t;
          });
          return id;
        },
        async deleteItem(id) {
          demo((t) => ({ ...t, client_items: (t.client_items ?? []).filter((x) => x.id !== id) }));
        },
        async updateClient(id, patch) {
          demo((t) => {
            const c = t.clients.find((x) => x.id === id);
            if (!c) return t;
            const prev = { ...c };
            Object.assign(c, patch);
            if (patch.stage === "cycle_live" && !c.go_live) c.go_live = localDate(0);
            c.updated_at = new Date().toISOString();
            if (patch.stage && patch.stage !== prev.stage) t.activity.unshift(stageNote(c.name, id, prev.stage, patch.stage));
            if (patch.health && patch.health !== prev.health)
              t.activity.unshift(systemNote(patch.health === "risk" ? "blocker" : "update",
                patch.health === "risk" ? `${c.name} flagged at risk` : patch.health === "watch" ? `${c.name} marked to watch` : `${c.name} back to healthy`,
                id, null, { field: "health", old_value: prev.health, new_value: patch.health }));
            return t;
          });
        },
        async moveFeature(id, status) {
          demo((t) => {
            const f = t.features.find((x) => x.id === id);
            if (!f || f.status === status) return t;
            f.prev_status = f.status;
            f.moved_on = localDate(0);
            f.status = status;
            if (status === "merged_prod" && !f.shipped_at) f.shipped_at = localDate(0);
            f.updated_at = new Date().toISOString();
            t.activity.unshift(systemNote(status === "merged_prod" ? "ship" : "update",
              `${f.name}: ${STATUS_LABEL[f.prev_status]} → ${STATUS_LABEL[status]}`, f.client_id, id));
            return t;
          });
        },
        async deleteClient(id) {
          demo((t) => ({ ...t, clients: t.clients.filter((c) => c.id !== id), client_people: t.client_people.filter((m) => m.client_id !== id),
            threads: (t.threads ?? []).filter((x) => x.client_id !== id),
            features: t.features.map((f) => (f.client_id === id ? { ...f, client_id: null } : f)) }));
        },
        async savePerson(input) {
          const id = input.id ?? uid();
          if (current.current?.people.some((p) => p.id !== id && p.name.toLowerCase() === input.name.toLowerCase()))
            throw new Error("A person with that name already exists.");
          demo((t) => {
            const row = { id, name: input.name, role: input.role, title: input.title, status: input.status, focus: input.focus, updated_at: new Date().toISOString() };
            t.people = t.people.some((p) => p.id === id) ? t.people.map((p) => (p.id === id ? row : p)) : [...t.people, row];
            if (input.client_ids) t.client_people = t.client_people.filter((m) => m.person_id !== id).concat(input.client_ids.map((client_id) => ({ client_id, person_id: id })));
            return t;
          });
          return id;
        },
        async deletePerson(id) {
          demo((t) => ({ ...t, people: t.people.filter((p) => p.id !== id), client_people: t.client_people.filter((m) => m.person_id !== id),
            feature_owners: t.feature_owners.filter((o) => o.person_id !== id),
            clients: t.clients.map((c) => (c.product_owner_id === id ? { ...c, product_owner_id: null } : c)) }));
        },
        async saveFeature(input) {
          const id = input.id ?? uid();
          demo((t) => {
            const prev = t.features.find((f) => f.id === id);
            const row = { id, name: input.name, status: input.status, client_id: input.client_id, eta: input.eta,
              shipped_at: input.shipped_at, latest_update: input.latest_update, updated_at: new Date().toISOString(),
              product_owner_id: input.product_owner_id };
            t.features = prev ? t.features.map((f) => (f.id === id ? row : f)) : [...t.features, row];
            t.feature_owners = t.feature_owners.filter((o) => o.feature_id !== id).concat(input.owner_ids.map((person_id) => ({ feature_id: id, person_id })));
            if (!prev) t.activity.unshift(systemNote("update", `New feature: ${row.name} (${STATUS_LABEL[row.status]})`, row.client_id, id));
            else if (prev.status !== row.status) {
              Object.assign(t.features.find((f) => f.id === id) ?? {}, { prev_status: prev.status, moved_on: localDate(0) });
              t.activity.unshift(systemNote(row.status === "merged_prod" ? "ship" : "update",
                `${row.name}: ${STATUS_LABEL[prev.status]} → ${STATUS_LABEL[row.status]}`, row.client_id, id));
            }
            return t;
          });
          return id;
        },
        async deleteFeature(id) {
          demo((t) => ({ ...t, features: t.features.filter((f) => f.id !== id), feature_owners: t.feature_owners.filter((o) => o.feature_id !== id) }));
        },
        async postUpdate(input) {
          const at = new Date().toISOString();
          demo((t) => ({ ...t, activity: [{ id: uid(), at, source: "manual", ...input }, ...t.activity],
            // the database copies a thread's newest note onto it
            threads: t.threads && t.threads.map((x) => (x.id === input.thread_id ? { ...x, noted_at: at, last_note: input.text.slice(0, 280) } : x)) }));
        },
        async deleteUpdate(id) {
          demo((t) => ({ ...t, activity: t.activity.filter((a) => a.id !== id) }));
        },
        async saveTasks(input) {
          const now = new Date().toISOString();
          demo((t) => {
            const tasks = t.tasks ?? [];
            if (input.id) {
              t.tasks = tasks.map((x) => (x.id === input.id ? { ...x, day: input.day, person_id: input.person_id, client_id: input.client_id,
                status: input.status, text: input.texts[0] ?? x.text, updated_at: now } : x));
            } else {
              t.tasks = [...input.texts.map((text) => ({ id: uid(), day: input.day, person_id: input.person_id, client_id: input.client_id,
                status: input.status, text, source: "manual" as const, created_at: now, updated_at: now })), ...tasks];
            }
            return t;
          });
        },
        async addTasks(rows) {
          const now = new Date().toISOString();
          demo((t) => ({ ...t, tasks: [...rows.map((r) => ({ ...r, id: uid(), source: "slack" as const, created_at: now, updated_at: now })), ...(t.tasks ?? [])] }));
        },
        async importTracker(rows, movedOn) {
          demo((t) => {
            for (const r of rows) {
              if (!r.status) continue;
              let f = t.features.find((x) => x.name.toLowerCase() === r.name.toLowerCase());
              if (!f) {
                f = { id: uid(), name: r.name, status: r.status, client_id: r.client_id, eta: null, shipped_at: null, latest_update: r.notes, updated_at: new Date().toISOString() };
                t.features.push(f);
                t.activity.unshift(systemNote("update", `New feature: ${r.name} (${STATUS_LABEL[r.status]})`, r.client_id, f.id));
              } else if (f.status !== r.status) {
                t.activity.unshift(systemNote(r.status === "merged_prod" ? "ship" : "update", `${f.name}: ${STATUS_LABEL[f.status]} → ${STATUS_LABEL[r.status]}`, f.client_id, f.id));
              }
              Object.assign(f, { status: r.status, prev_status: r.prev_status, moved_on: movedOn, client_id: r.client_id ?? f.client_id, latest_update: r.notes || f.latest_update });
              for (const person_id of r.devIds) if (!t.feature_owners.some((o) => o.feature_id === f!.id && o.person_id === person_id)) t.feature_owners.push({ feature_id: f.id, person_id });
            }
            return t;
          });
        },
        async updateTask(id, patch) {
          demo((t) => ({ ...t, tasks: (t.tasks ?? []).map((x) => (x.id === id ? { ...x, ...patch, updated_at: new Date().toISOString() } : x)) }));
        },
        async deleteTask(id) {
          demo((t) => ({ ...t, tasks: (t.tasks ?? []).filter((x) => x.id !== id) }));
        },
        async loadHistory(clientId) {
          const t = current.current;
          return {
            activity: (t?.activity ?? []).filter((a) => a.client_id === clientId),
            tasks: (t?.tasks ?? []).filter((x) => x.client_id === clientId),
          };
        },
      };
    }

    const replaceLinks = async (table: "client_people" | "feature_owners", key: string, id: string, rows: Record<string, string>[]) => {
      const del = await sb.from(table).delete().eq(key, id);
      if (del.error) throw friendly(del.error, "team");
      if (rows.length) {
        const ins = await sb.from(table).insert(rows);
        if (ins.error) throw friendly(ins.error, "team");
      }
    };

    return {
      async saveClient(input) {
        const row: Record<string, unknown> = { name: input.name, stage: input.stage, health: input.health, go_live: input.go_live,
          product_owner_id: input.product_owner_id, latest_update: input.latest_update };
        // website and logo_url exist only after the logo migration; don't send them before that.
        if (current.current?.clients.some((c) => "website" in c)) {
          row.website = input.website ?? "";
          row.logo_url = input.logo_url ?? "";
        }
        // csm_id and cycle_month exist only after the client tracker migration.
        if (current.current?.clients.some((c) => "csm_id" in c)) {
          row.csm_id = input.csm_id ?? null;
          row.cycle_month = input.cycle_month ?? "";
        }
        // parent_id exists only after the sub-client migration.
        if (current.current?.clients.some((c) => "parent_id" in c)) row.parent_id = input.parent_id ?? null;
        // products exists only after the products migration.
        if (current.current?.clients.some((c) => "products" in c)) row.products = input.products ?? [];
        // priority exists only after the priority migration.
        if (current.current?.clients.some((c) => "priority" in c)) row.priority = input.priority ?? null;
        // health_reason exists only after the health reason migration; health_auto only after the health migration.
        if (current.current?.clients.some((c) => "health_reason" in c)) row.health_reason = input.health_reason ?? "";
        if (current.current?.clients.some((c) => "health_auto" in c) && input.health_auto !== undefined) row.health_auto = input.health_auto;
        let id = input.id;
        if (id) {
          const r = await sb.from("clients").update(row).eq("id", id);
          if (r.error) throw friendly(r.error, "client");
        } else {
          const r = await sb.from("clients").insert(row).select("id").single();
          if (r.error) throw friendly(r.error, "client");
          id = r.data.id as string;
        }
        await replaceLinks("client_people", "client_id", id,
          input.team_ids.filter((p) => p !== input.product_owner_id).map((person_id) => ({ client_id: id as string, person_id })));
        await settle();
        return id;
      },
      async updateClient(id, patch) {
        const cur = current.current?.clients.find((c) => c.id === id);
        if (!cur) return;
        const p: ClientPatch = { ...patch };
        if (p.stage === "cycle_live" && !cur.go_live && p.go_live === undefined) p.go_live = localDate(0);
        // Before the health migration there is no health_auto column: a hand-set health then needs a reason to stick.
        if (p.health_auto !== undefined && !("health_auto" in cur)) {
          if (p.health_auto) throw new Error("Health from stages needs one database step: run the health SQL in Supabase, then try again.");
          delete p.health_auto;
        }
        setTables((t) => (t ? { ...t, clients: t.clients.map((c) => (c.id === id ? { ...c, ...p } : c)) } : t));
        const r = await sb.from("clients").update(p).eq("id", id);
        await settle();
        if (r.error) throw friendly(r.error, "client");
      },
      async saveThread(input) {
        const list = current.current?.threads;
        if (list == null) throw new Error("Threads need one database step: run the threads SQL in Supabase, then try again.");
        const { id, ...rest } = input;
        const prev = id ? list.find((x) => x.id === id) : undefined;
        if (id && !prev) throw new Error("This thread was removed.");
        const data = liveDate(rest, prev);
        if (prev) {
          setTables((t) => (t ? { ...t, threads: putThread(t.threads, nextThread(prev, data, prev.id)) } : t));
          const r = await sb.from("threads").update(data).eq("id", prev.id);
          await settle();
          if (r.error) throw friendly(r.error, "thread");
          return prev.id;
        }
        const r = await sb.from("threads").insert(data).select("id").single();
        if (r.error) throw friendly(r.error, "thread");
        await settle();
        return r.data.id as string;
      },
      async deleteThread(id) {
        const r = await sb.from("threads").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "thread");
        await settle();
      },
      async saveItem(input) {
        if (current.current?.client_items == null)
          throw new Error("Asks, risks and decisions need one database step: run the parallel stages SQL in Supabase, then try again.");
        const { id, ...data } = input;
        if (id) {
          setTables((t) => (t ? { ...t, client_items: (t.client_items ?? []).map((x) => (x.id === id ? { ...x, ...data } : x)) } : t));
          const r = await sb.from("client_items").update(data).eq("id", id);
          await settle();
          if (r.error) throw friendly(r.error, "item");
          return id;
        }
        const r = await sb.from("client_items").insert(data).select("id").single();
        if (r.error) throw friendly(r.error, "item");
        await settle();
        return r.data.id as string;
      },
      async deleteItem(id) {
        const r = await sb.from("client_items").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "item");
        await settle();
      },
      async moveFeature(id, status) {
        const cur = current.current?.features.find((f) => f.id === id);
        if (!cur || cur.status === status) return;
        const patch: { status: FeatureStatus; shipped_at?: string } = { status };
        if (status === "merged_prod" && !cur.shipped_at) patch.shipped_at = localDate(0);
        setTables((t) => (t ? { ...t, features: t.features.map((f) => (f.id === id ? { ...f, ...patch } : f)) } : t));
        const r = await sb.from("features").update(patch).eq("id", id);
        await settle();
        if (r.error) throw friendly(r.error, "feature");
      },
      async deleteClient(id) {
        const r = await sb.from("clients").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "client");
        await settle();
      },
      async savePerson(input) {
        const row = { name: input.name, role: input.role, title: input.title, status: input.status, focus: input.focus };
        let id = input.id;
        if (id) {
          const r = await sb.from("people").update(row).eq("id", id);
          if (r.error) throw friendly(r.error, "person");
        } else {
          const r = await sb.from("people").insert(row).select("id").single();
          if (r.error) throw friendly(r.error, "person");
          id = r.data.id as string;
        }
        if (input.client_ids) await replaceLinks("client_people", "person_id", id, input.client_ids.map((client_id) => ({ client_id, person_id: id as string })));
        await settle();
        return id;
      },
      async deletePerson(id) {
        const r = await sb.from("people").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "person");
        await settle();
      },
      async saveFeature(input) {
        const row: Record<string, unknown> = { name: input.name, status: input.status, client_id: input.client_id, eta: input.eta,
          shipped_at: input.shipped_at, latest_update: input.latest_update };
        // product_owner_id exists only after the feature owner migration; don't send it before then unless one was picked.
        const hasColumn = current.current?.features.some((f) => "product_owner_id" in f);
        if (hasColumn || input.product_owner_id) row.product_owner_id = input.product_owner_id;
        let id = input.id;
        if (id) {
          const r = await sb.from("features").update(row).eq("id", id);
          if (r.error) throw featureError(r.error);
        } else {
          const r = await sb.from("features").insert(row).select("id").single();
          if (r.error) throw featureError(r.error);
          id = r.data.id as string;
        }
        await replaceLinks("feature_owners", "feature_id", id, input.owner_ids.map((person_id) => ({ feature_id: id as string, person_id })));
        await settle();
        return id;
      },
      async deleteFeature(id) {
        const r = await sb.from("features").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "feature");
        await settle();
      },
      async postUpdate(input) {
        const r = await sb.from("activity").insert({ ...input, source: "manual" });
        if (r.error) throw friendly(r.error, "update");
        await settle();
      },
      async deleteUpdate(id) {
        const r = await sb.from("activity").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "update");
        await settle();
      },
      async saveTasks(input) {
        if (current.current && current.current.tasks == null)
          throw new Error("Daily tasks aren't set up yet. Run the daily tasks migration in Supabase first.");
        const row = { day: input.day, person_id: input.person_id, client_id: input.client_id, status: input.status };
        const r = input.id
          ? await sb.from("tasks").update({ ...row, text: input.texts[0] }).eq("id", input.id)
          : await sb.from("tasks").insert(input.texts.map((text) => ({ ...row, text })));
        if (r.error) throw friendly(r.error, "task");
        setTasksSince(input.day);
        await settle();
      },
      async addTasks(rows) {
        if (current.current && current.current.tasks == null)
          throw new Error("Daily tasks aren't set up yet. Run the daily tasks migration in Supabase first.");
        if (!rows.length) return;
        const r = await sb.from("tasks").insert(rows.map((x) => ({ ...x, source: "slack" })));
        if (r.error) throw friendly(r.error, "tasks");
        const oldest = rows.map((x) => x.day).sort()[0];
        if (oldest) setTasksSince(oldest);
        await settle();
      },
      async importTracker(rows, movedOn) {
        const known = new Map((current.current?.features ?? []).map((f) => [f.name.toLowerCase(), f]));
        for (const row of rows) {
          if (!row.status) continue;
          const data: Record<string, unknown> = { status: row.status, prev_status: row.prev_status, moved_on: movedOn };
          if (row.client_id) data.client_id = row.client_id;
          if (row.notes) data.latest_update = row.notes;
          let id = known.get(row.name.toLowerCase())?.id;
          if (id) {
            const r = await sb.from("features").update(data).eq("id", id);
            if (r.error) throw featureError(r.error);
          } else {
            const r = await sb.from("features").insert({ name: row.name, latest_update: row.notes, ...data }).select("id").single();
            if (r.error) throw featureError(r.error);
            id = r.data.id as string;
          }
          if (row.devIds.length) {
            const r = await sb.from("feature_owners").upsert(row.devIds.map((person_id) => ({ feature_id: id as string, person_id })),
              { onConflict: "feature_id,person_id", ignoreDuplicates: true });
            if (r.error) throw friendly(r.error, "devs");
          }
        }
        await settle();
      },
      async updateTask(id, patch) {
        setTables((t) => (t?.tasks ? { ...t, tasks: t.tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) } : t));
        const r = await sb.from("tasks").update(patch).eq("id", id);
        await settle();
        if (r.error) throw friendly(r.error, "task");
      },
      async deleteTask(id) {
        const r = await sb.from("tasks").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "task");
        await settle();
      },
      async loadHistory(clientId) {
        // The timeline shows changes and posts only (Daily tasks are hidden), so tasks aren't loaded.
        const activity = await fetchPaged<Activity>((from, to) =>
          sb.from("activity").select("*").eq("client_id", clientId).order("at", { ascending: false }).range(from, to));
        if (activity.error) throw new Error(activity.error.message);
        return { activity: activity.data ?? [], tasks: [] };
      },
    };
  }, [sb, demo, refresh, settle, setTasksSince]);

  const board = useMemo(() => (tables ? deriveBoard(tables) : null), [tables]);

  return { board, mode, state, error, connected, lastSync, actions, refresh, tasksSince, setTasksSince };
}
