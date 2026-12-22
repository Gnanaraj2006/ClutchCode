import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import {
  createRouteSupabaseClient,
  ensureAuthConfiguredResponse,
  formatAuthError,
  getRequestOrigin,
} from "@/lib/supabase/auth-route";
import { sanitizeNextPath } from "@/lib/utils";

const signupSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  next: z.string().optional(),
});

export async function POST(request: Request) {
  const unconfigured = ensureAuthConfiguredResponse();
  if (unconfigured) return unconfigured;

  try {
    const body = await request.json().catch(() => null);
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup details." },
        { status: 400 },
      );
    }

    const { email, password } = parsed.data;
    const next = sanitizeNextPath(parsed.data.next, "/dashboard");
    const emailRedirectTo = `${getRequestOrigin(request)}/auth/callback?next=${encodeURIComponent(next)}`;
    const { supabase, applyCookies } = createRouteSupabaseClient(request);

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo },
    });

    if (error) {
      const formatted = formatAuthError(error.message);
      return applyCookies(
        NextResponse.json(
          { error: formatted.message, code: formatted.code },
          { status: error.status ?? 400 },
        ),
      );
    }

    if (data.session && data.user) {
      try {
        const admin = createAdminClient();
        await ensureProfile(admin, data.user);
      } catch {
        // Non-fatal
      }
      return applyCookies(
        NextResponse.json({
          ok: true,
          signedIn: true,
          redirectTo: next,
        }),
      );
    }

    // Anti-enumeration response when account already exists in Supabase.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return applyCookies(
        NextResponse.json(
          {
            error: "An account with this email already exists. Switch to Sign in or reset your password.",
            code: "already_exists",
          },
          { status: 409 },
        ),
      );
    }

    return applyCookies(
      NextResponse.json({
        ok: true,
        signedIn: false,
        needsEmailConfirmation: true,
        message: "Account created! Check your email to confirm your account, then sign in.",
      }),
    );
  } catch (err) {
    console.error("api/auth/signup error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create account." },
      { status: 500 },
    );
  }
}
