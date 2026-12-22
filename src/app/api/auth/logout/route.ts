import { NextResponse } from "next/server";
import {
  createRouteSupabaseClient,
  ensureAuthConfiguredResponse,
} from "@/lib/supabase/auth-route";

export async function POST(request: Request) {
  const unconfigured = ensureAuthConfiguredResponse();
  if (unconfigured) return unconfigured;

  try {
    const { supabase, applyCookies } = createRouteSupabaseClient(request);
    await supabase.auth.signOut();
    return applyCookies(NextResponse.json({ ok: true }));
  } catch (err) {
    console.error("api/auth/logout error", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
