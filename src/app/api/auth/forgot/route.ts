import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createRouteSupabaseClient,
  ensureAuthConfiguredResponse,
  formatAuthError,
  getRequestOrigin,
} from "@/lib/supabase/auth-route";

const forgotSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

export async function POST(request: Request) {
  const unconfigured = ensureAuthConfiguredResponse();
  if (unconfigured) return unconfigured;

  try {
    const body = await request.json().catch(() => null);
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid email address." },
        { status: 400 },
      );
    }

    const redirectTo = `${getRequestOrigin(request)}/auth/callback?next=${encodeURIComponent("/auth/reset-password")}`;
    const { supabase, applyCookies } = createRouteSupabaseClient(request);

    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo });
    if (error) {
      const formatted = formatAuthError(error.message);
      return applyCookies(
        NextResponse.json(
          { error: formatted.message, code: formatted.code },
          { status: error.status ?? 400 },
        ),
      );
    }

    return applyCookies(
      NextResponse.json({
        ok: true,
        message: "Password reset link sent. Check your email to choose a new password.",
      }),
    );
  } catch (err) {
    console.error("api/auth/forgot error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not send password reset email." },
      { status: 500 },
    );
  }
}
