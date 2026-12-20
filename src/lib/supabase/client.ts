import { createBrowserClient } from "@supabase/ssr";
import { isSupabaseConfigured, requireSupabaseEnv } from "./env";

export function createClient() {
  const { url, key } = requireSupabaseEnv();
  return createBrowserClient(url, key);
}

export { isSupabaseConfigured };
