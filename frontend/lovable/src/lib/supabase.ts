import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function getEnv(key: string): string {
  // Browser: import.meta.env.VITE_*
  // SSR/Server: process.env.*
  if (typeof import.meta !== "undefined" && import.meta.env) {
    const viteVal = import.meta.env[`VITE_${key}`] as string | undefined;
    if (viteVal) return viteVal;
    // Also check without prefix (Lovable Secrets injects both forms)
    const raw = import.meta.env[key] as string | undefined;
    if (raw) return raw;
  }
  if (typeof process !== "undefined" && process.env) {
    const val = process.env[key];
    if (val) return val;
    const viteVal = process.env[`VITE_${key}`];
    if (viteVal) return viteVal;
  }
  return "";
}

const supabaseUrl = getEnv("SUPABASE_URL");
const supabaseAnonKey = getEnv("SUPABASE_ANON_KEY") || getEnv("SUPABASE_PUBLISHABLE_KEY");

let _client: SupabaseClient | null = null;

/**
 * Returns the Supabase client. If credentials are missing, returns a
 * "dummy" client that won't crash the SSR render — every query will
 * return an error instead of throwing at module-load time.
 */
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    if (!_client) {
      if (supabaseUrl && supabaseAnonKey) {
        _client = createClient(supabaseUrl, supabaseAnonKey);
      } else {
        console.warn(
          "⚠️ Supabase credentials not found. Set SUPABASE_URL and SUPABASE_ANON_KEY."
        );
        // Create a client with a placeholder so it doesn't throw at init.
        // Queries will fail with auth errors, which is safer than a 500 crash.
        _client = createClient(
          "https://placeholder.supabase.co",
          "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBsYWNlaG9sZGVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE2MTYxNjAwMDAsImV4cCI6MTkzMTczNjAwMH0.abc"
        );
      }
    }
    return Reflect.get(_client, prop, receiver);
  },
});
