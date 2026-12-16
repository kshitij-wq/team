"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deriveBoard } from "./derive";
import { STAGE_LABEL, STATUS_LABEL, localDate } from "./format";
import { sampleTables } from "./sample";
import { getSupabase } from "./supabase";
import type { Activity, ActivityInput, Client, ClientInput, FeatureInput, FeatureStatus, Kind, PersonInput, Stage, Tables } from "./types";

/** Fields the client list edits in place. */
export type ClientPatch = Partial<Pick<Client, "stage" | "health" | "go_live" | "product_owner_id" | "latest_update">>;

export type Mode = "demo" | "live";
export type LoadState = "loading" | "ready" | "error";

export interface RadarActions {
  saveClient(input: ClientInput): Promise<string>;
  deleteClient(id: string): Promise<void>;
  moveClient(id: string, stage: Stage): Promise<void>;
  updateClient(id: string, patch: ClientPatch): Promise<void>;
  moveFeature(id: string, status: FeatureStatus): Promise<void>;
  savePerson(input: PersonInput): Promise<string>;
  deletePerson(id: string): Promise<void>;
  saveFeature(input: FeatureInput): Promise<string>;
  deleteFeature(id: string): Promise<void>;
  postUpdate(input: ActivityInput): Promise<void>;
  deleteUpdate(id: string): Promise<void>;
}

/** Turn a Supabase/PostgREST error into a sentence for the person who clicked. */
function friendly(error: { code?: string; message?: string } | null, what: string): Error {
  if (!error) return new Error(`Couldn't save the ${what}.`);
  if (error.code === "23505") return new Error(`A ${what} with that name already exists.`);
  if (error.code === "23514") return new Error(`Some of the ${what} details are too long or not allowed.`);
  if (error.code === "42501") return new Error(`The database refused the change. Check the access policies in Supabase.`);
  return new Error(`Couldn't save the ${what}: ${error.message ?? "unknown error"}.`);
}

const COLS = {
  people: "id,name,role,title,status,focus,updated_at",
  clients: "*", // includes website and logo_url once that migration has run
  features: "id,name,status,client_id,eta,shipped_at,latest_update,updated_at",
  activity: "id,at,person_id,kind,text,client_id,feature_id,source",
};

async function fetchAll(sb: SupabaseClient): Promise<Tables> {
  const [people, clients, clientPeople, features, featureOwners, activity, metrics] = await Promise.all([
    sb.from("people").select(COLS.people),
    sb.from("clients").select(COLS.clients),
    sb.from("client_people").select("client_id,person_id"),
    sb.from("features").select(COLS.features),
    sb.from("feature_owners").select("feature_id,person_id"),
    sb.from("activity").select(COLS.activity).order("at", { ascending: false }).limit(80),
    sb.from("metrics_daily").select("day,live,impl,building,blockers").order("day", { ascending: false }).limit(30),
  ]);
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
  } as unknown as Tables;
}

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

  const refresh = useCallback(async () => {
    if (!sb) return;
    try {
      const t = await fetchAll(sb);
      setTables(t);
      setState("ready");
      setError(null);
      setLastSync(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState((s) => (s === "loading" ? "error" : s));
    }
  }, [sb]);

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
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    const onVisible = () => document.visibilityState === "visible" && schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
      sb.removeChannel(channel);
    };
  }, [sb, refresh]);

  /** Demo mode: apply a change locally, mirroring what the database triggers would log. */
  const demo = useCallback((fn: (t: Tables) => Tables) => {
    setTables((t) => (t ? fn(structuredClone(t)) : t));
    setLastSync(Date.now());
  }, []);

  const systemNote = (kind: Kind, text: string, client_id: string | null, feature_id: string | null = null): Activity => ({
    id: uid(), at: new Date().toISOString(), person_id: null, kind, text, client_id, feature_id, source: "system",
  });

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
              website: input.website ?? "", logo_url: input.logo_url ?? "" };
            t.clients = prev ? t.clients.map((c) => (c.id === id ? row : c)) : [...t.clients, row];
            t.client_people = t.client_people.filter((m) => m.client_id !== id)
              .concat(input.team_ids.filter((p) => p !== input.product_owner_id).map((person_id) => ({ client_id: id, person_id })));
            if (!prev) t.activity.unshift(systemNote("milestone", `${row.name} added as a client (${STAGE_LABEL[row.stage]})`, id));
            else if (prev.stage !== row.stage)
              t.activity.unshift(systemNote(row.stage === "live" ? "golive" : "milestone",
                row.stage === "live" ? `${row.name} went live` : `${row.name} moved to ${STAGE_LABEL[row.stage]}`, id));
            else if (row.health === "risk" && prev.health !== "risk") t.activity.unshift(systemNote("blocker", `${row.name} flagged at risk`, id));
            return t;
          });
          return id;
        },
        async moveClient(id, stage) {
          demo((t) => {
            const c = t.clients.find((x) => x.id === id);
            if (!c || c.stage === stage) return t;
            c.stage = stage;
            if (stage === "live" && !c.go_live) c.go_live = localDate(0);
            c.updated_at = new Date().toISOString();
            t.activity.unshift(systemNote(stage === "live" ? "golive" : "milestone",
              stage === "live" ? `${c.name} went live` : `${c.name} moved to ${STAGE_LABEL[stage]}`, id));
            return t;
          });
        },
        async updateClient(id, patch) {
          demo((t) => {
            const c = t.clients.find((x) => x.id === id);
            if (!c) return t;
            const prev = { ...c };
            Object.assign(c, patch);
            if (patch.stage === "live" && !c.go_live) c.go_live = localDate(0);
            c.updated_at = new Date().toISOString();
            if (patch.stage && patch.stage !== prev.stage)
              t.activity.unshift(systemNote(patch.stage === "live" ? "golive" : "milestone",
                patch.stage === "live" ? `${c.name} went live` : `${c.name} moved to ${STAGE_LABEL[patch.stage]}`, id));
            else if (patch.health === "risk" && prev.health !== "risk") t.activity.unshift(systemNote("blocker", `${c.name} flagged at risk`, id));
            return t;
          });
        },
        async moveFeature(id, status) {
          demo((t) => {
            const f = t.features.find((x) => x.id === id);
            if (!f || f.status === status) return t;
            f.status = status;
            if (status === "shipped" && !f.shipped_at) f.shipped_at = localDate(0);
            f.updated_at = new Date().toISOString();
            t.activity.unshift(systemNote(status === "shipped" ? "ship" : status === "blocked" ? "blocker" : "update",
              status === "shipped" ? `${f.name} shipped` : status === "blocked" ? `${f.name} is blocked` : `${f.name} moved to ${STATUS_LABEL[status]}`,
              f.client_id, id));
            return t;
          });
        },
        async deleteClient(id) {
          demo((t) => ({ ...t, clients: t.clients.filter((c) => c.id !== id), client_people: t.client_people.filter((m) => m.client_id !== id),
            features: t.features.map((f) => (f.client_id === id ? { ...f, client_id: null } : f)) }));
        },
        async savePerson(input) {
          const id = input.id ?? uid();
          if (current.current?.people.some((p) => p.id !== id && p.name.toLowerCase() === input.name.toLowerCase()))
            throw new Error("A person with that name already exists.");
          demo((t) => {
            const row = { id, name: input.name, role: input.role, title: input.title, status: input.status, focus: input.focus, updated_at: new Date().toISOString() };
            t.people = t.people.some((p) => p.id === id) ? t.people.map((p) => (p.id === id ? row : p)) : [...t.people, row];
            t.client_people = t.client_people.filter((m) => m.person_id !== id).concat(input.client_ids.map((client_id) => ({ client_id, person_id: id })));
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
              shipped_at: input.shipped_at, latest_update: input.latest_update, updated_at: new Date().toISOString() };
            t.features = prev ? t.features.map((f) => (f.id === id ? row : f)) : [...t.features, row];
            t.feature_owners = t.feature_owners.filter((o) => o.feature_id !== id).concat(input.owner_ids.map((person_id) => ({ feature_id: id, person_id })));
            if (!prev) t.activity.unshift(systemNote("update", `New feature: ${row.name} (${STATUS_LABEL[row.status]})`, row.client_id, id));
            else if (prev.status !== row.status)
              t.activity.unshift(systemNote(row.status === "shipped" ? "ship" : row.status === "blocked" ? "blocker" : "update",
                row.status === "shipped" ? `${row.name} shipped` : row.status === "blocked" ? `${row.name} is blocked` : `${row.name} moved to ${STATUS_LABEL[row.status]}`,
                row.client_id, id));
            return t;
          });
          return id;
        },
        async deleteFeature(id) {
          demo((t) => ({ ...t, features: t.features.filter((f) => f.id !== id), feature_owners: t.feature_owners.filter((o) => o.feature_id !== id) }));
        },
        async postUpdate(input) {
          demo((t) => ({ ...t, activity: [{ id: uid(), at: new Date().toISOString(), source: "manual", ...input }, ...t.activity] }));
        },
        async deleteUpdate(id) {
          demo((t) => ({ ...t, activity: t.activity.filter((a) => a.id !== id) }));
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
        await refresh();
        return id;
      },
      async moveClient(id, stage) {
        const cur = current.current?.clients.find((c) => c.id === id);
        if (!cur || cur.stage === stage) return;
        const patch: { stage: Stage; go_live?: string } = { stage };
        if (stage === "live" && !cur.go_live) patch.go_live = localDate(0);
        // Show the move at once; the refresh below confirms it (or puts it back).
        setTables((t) => (t ? { ...t, clients: t.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) } : t));
        const r = await sb.from("clients").update(patch).eq("id", id);
        await refresh();
        if (r.error) throw friendly(r.error, "client");
      },
      async updateClient(id, patch) {
        const cur = current.current?.clients.find((c) => c.id === id);
        if (!cur) return;
        const p: ClientPatch = { ...patch };
        if (p.stage === "live" && !cur.go_live && p.go_live === undefined) p.go_live = localDate(0);
        setTables((t) => (t ? { ...t, clients: t.clients.map((c) => (c.id === id ? { ...c, ...p } : c)) } : t));
        const r = await sb.from("clients").update(p).eq("id", id);
        await refresh();
        if (r.error) throw friendly(r.error, "client");
      },
      async moveFeature(id, status) {
        const cur = current.current?.features.find((f) => f.id === id);
        if (!cur || cur.status === status) return;
        const patch: { status: FeatureStatus; shipped_at?: string } = { status };
        if (status === "shipped" && !cur.shipped_at) patch.shipped_at = localDate(0);
        setTables((t) => (t ? { ...t, features: t.features.map((f) => (f.id === id ? { ...f, ...patch } : f)) } : t));
        const r = await sb.from("features").update(patch).eq("id", id);
        await refresh();
        if (r.error) throw friendly(r.error, "feature");
      },
      async deleteClient(id) {
        const r = await sb.from("clients").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "client");
        await refresh();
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
        await replaceLinks("client_people", "person_id", id, input.client_ids.map((client_id) => ({ client_id, person_id: id as string })));
        await refresh();
        return id;
      },
      async deletePerson(id) {
        const r = await sb.from("people").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "person");
        await refresh();
      },
      async saveFeature(input) {
        const row = { name: input.name, status: input.status, client_id: input.client_id, eta: input.eta,
          shipped_at: input.shipped_at, latest_update: input.latest_update };
        let id = input.id;
        if (id) {
          const r = await sb.from("features").update(row).eq("id", id);
          if (r.error) throw friendly(r.error, "feature");
        } else {
          const r = await sb.from("features").insert(row).select("id").single();
          if (r.error) throw friendly(r.error, "feature");
          id = r.data.id as string;
        }
        await replaceLinks("feature_owners", "feature_id", id, input.owner_ids.map((person_id) => ({ feature_id: id as string, person_id })));
        await refresh();
        return id;
      },
      async deleteFeature(id) {
        const r = await sb.from("features").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "feature");
        await refresh();
      },
      async postUpdate(input) {
        const r = await sb.from("activity").insert({ ...input, source: "manual" });
        if (r.error) throw friendly(r.error, "update");
        await refresh();
      },
      async deleteUpdate(id) {
        const r = await sb.from("activity").delete().eq("id", id);
        if (r.error) throw friendly(r.error, "update");
        await refresh();
      },
    };
  }, [sb, demo, refresh]);

  const board = useMemo(() => (tables ? deriveBoard(tables) : null), [tables]);

  return { board, mode, state, error, connected, lastSync, actions, refresh };
}
