import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createRouteSupabaseClient,
  ensureAuthConfiguredResponse,
  formatAuthError,
} from "@/lib/supabase/auth-route";

const updatePasswordSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export async function POST(request: Request) {
  const unconfigured = ensureAuthConfiguredResponse();
  if (unconfigured) return unconfigured;

  try {
    const body = await request.json().catch(() => null);
    const parsed = updatePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid password." },
        { status: 400 },
      );
    }

    const { supabase, applyCookies } = createRouteSupabaseClient(request);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return applyCookies(
        NextResponse.json(
          { error: "Your password reset session expired. Please request a new reset link." },
          { status: 401 },
        ),
      );
    }

    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      const formatted = formatAuthError(error.message);
      return applyCookies(
        NextResponse.json({ error: formatted.message }, { status: error.status ?? 400 }),
      );
    }

    return applyCookies(NextResponse.json({ ok: true }));
  } catch (err) {
    console.error("api/auth/update-password error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not update password." },
      { status: 500 },
    );
  }
}
