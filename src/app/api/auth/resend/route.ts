import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createRouteSupabaseClient,
  ensureAuthConfiguredResponse,
  formatAuthError,
  getRequestOrigin,
} from "@/lib/supabase/auth-route";
import { sanitizeNextPath } from "@/lib/utils";

const resendSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  next: z.string().optional(),
});

export async function POST(request: Request) {
  const unconfigured = ensureAuthConfiguredResponse();
  if (unconfigured) return unconfigured;

  try {
    const body = await request.json().catch(() => null);
    const parsed = resendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid email address." },
        { status: 400 },
      );
    }

    const next = sanitizeNextPath(parsed.data.next, "/dashboard");
    const emailRedirectTo = `${getRequestOrigin(request)}/auth/callback?next=${encodeURIComponent(next)}`;
    const { supabase, applyCookies } = createRouteSupabaseClient(request);

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: parsed.data.email,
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

    return applyCookies(
      NextResponse.json({
        ok: true,
        message: "Confirmation email sent. Check your inbox and spam folder.",
      }),
    );
  } catch (err) {
    console.error("api/auth/resend error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not resend confirmation email." },
      { status: 500 },
    );
  }
}
