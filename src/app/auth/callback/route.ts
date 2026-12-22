import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import { sanitizeNextPath } from "@/lib/utils";

function buildRedirectUrl(request: Request, origin: string, next: string) {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";
  if (isLocalEnv) return `${origin}${next}`;
  if (forwardedHost) return `https://${forwardedHost}${next}`;
  return `${origin}${next}`;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const errorDesc = searchParams.get("error_description") ?? searchParams.get("error");
  const next = sanitizeNextPath(searchParams.get("next"), "/dashboard");

  if (errorDesc) {
    return NextResponse.redirect(
      `${origin}/auth/auth-code-error?error=${encodeURIComponent(errorDesc)}`,
    );
  }

  const supabase = await createClient();
  let authError: string | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) authError = error.message;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) authError = error.message;
  } else {
    authError = "Missing authentication code in callback URL.";
  }

  if (!authError) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const admin = createAdminClient();
        await ensureProfile(admin, user);
      }
    } catch {
      // Non-fatal: rooms/create and settings also backfill profiles.
    }
    return NextResponse.redirect(buildRedirectUrl(request, origin, next));
  }

  return NextResponse.redirect(
    `${origin}/auth/auth-code-error?error=${encodeURIComponent(authError)}`,
  );
}
