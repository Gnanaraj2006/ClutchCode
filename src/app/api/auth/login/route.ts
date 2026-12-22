import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import {
  createRouteSupabaseClient,
  ensureAuthConfiguredResponse,
  formatAuthError,
} from "@/lib/supabase/auth-route";
import { sanitizeNextPath } from "@/lib/utils";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
  next: z.string().optional(),
});

export async function POST(request: Request) {
  const unconfigured = ensureAuthConfiguredResponse();
  if (unconfigured) return unconfigured;

  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid email or password." },
        { status: 400 },
      );
    }

    const { email, password } = parsed.data;
    const redirectTo = sanitizeNextPath(parsed.data.next, "/dashboard");
    const { supabase, applyCookies } = createRouteSupabaseClient(request);

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) {
      const formatted = formatAuthError(error?.message ?? "Sign-in did not establish a session.");
      return applyCookies(
        NextResponse.json(
          { error: formatted.message, code: formatted.code },
          { status: error?.status ?? 401 },
        ),
      );
    }

    // Ensure profile row exists so rooms/settings/leaderboard always work immediately.
    try {
      const admin = createAdminClient();
      await ensureProfile(admin, data.user);
    } catch {
      // Non-fatal: room and settings routes also backfill profiles.
    }

    return applyCookies(
      NextResponse.json({
        ok: true,
        redirectTo,
        userId: data.user.id,
      }),
    );
  } catch (err) {
    console.error("api/auth/login error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication failed." },
      { status: 500 },
    );
  }
}
