import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Supabase now calls this the publishable key; older projects call it the anon key. Either works.
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when the Supabase environment variables are set; otherwise the app runs on sample data. */
const isConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isConfigured) return null;
  if (!client) {
    client = createClient(url as string, key as string, {
      auth: { persistSession: true }, // stay signed in after a reload
      realtime: { params: { eventsPerSecond: 5 } },
    });
  }
  return client;
}
