"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "./supabase";

export type EditorRole = "owner" | "editor";
type State = { email: string | null; role: EditorRole | null; ready: boolean };

/**
 * Who is signed in and whether they may edit. Anyone with the link can view; only accounts listed in the
 * editors table can change anything, and the database enforces that too (row level security).
 * Demo mode (no Supabase settings) pretends: you start signed in as an editor, and any password signs back in.
 */
export function useAccess() {
  const sb = getSupabase();
  const [s, setS] = useState<State>(() => (sb ? { email: null, role: null, ready: false } : { email: "demo", role: "editor", ready: true }));

  useEffect(() => {
    if (!sb) return;
    let live = true;
    const apply = async (email: string | null) => {
      if (!email) { if (live) setS({ email: null, role: null, ready: true }); return; }
      const r = await sb.from("editors").select("role").eq("email", email.toLowerCase()).maybeSingle();
      if (live) setS({ email, role: (r.data?.role as EditorRole | undefined) ?? null, ready: true });
    };
    // Fires once at start with the saved session, then on every sign-in and sign-out.
    // Supabase warns against awaiting its other calls inside this callback, so the role lookup runs on the next tick.
    const { data } = sb.auth.onAuthStateChange((_event, session) => { setTimeout(() => apply(session?.user.email ?? null), 0); });
    return () => { live = false; data.subscription.unsubscribe(); };
  }, [sb]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!sb) { setS({ email: email.trim() || "demo", role: "editor", ready: true }); return; }
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(/invalid/i.test(error.message) ? "That email and password don't match." : error.message);
  }, [sb]);

  const signOut = useCallback(async () => {
    if (!sb) { setS({ email: null, role: null, ready: true }); return; }
    await sb.auth.signOut();
  }, [sb]);

  return { ...s, canEdit: s.role != null, signIn, signOut };
}

export type Access = ReturnType<typeof useAccess>;
