import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import { sanitizeNextPath } from "@/lib/utils";

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
  "email_confirmation",
]);

function buildRedirectUrl(request: Request, origin: string, next: string) {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";
  if (isLocalEnv) return new URL(next, origin).toString();
  if (forwardedHost) return new URL(next, `https://${forwardedHost}`).toString();
  return new URL(next, origin).toString();
}

function authErrorPageUrl(origin: string, reason: string) {
  const url = new URL("/auth/auth-code-error", origin);
  url.searchParams.set("error", reason);
  return url.toString();
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = rawType && VALID_OTP_TYPES.has(rawType as EmailOtpType) ? (rawType as EmailOtpType) : null;
  const errorDesc = searchParams.get("error_description") ?? searchParams.get("error");
  const requestedNext = sanitizeNextPath(searchParams.get("next"), "/dashboard");
  const next = type === "recovery" ? "/auth/reset-password" : requestedNext;

  if (errorDesc) {
    return NextResponse.redirect(authErrorPageUrl(origin, errorDesc));
  }

  const supabase = await createClient();
  let authError: string | null = null;

  if (tokenHash && type) {
    // Device-independent verification: works even if the link is opened in a
    // different browser/device than the one where the account was created.
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) authError = error.message;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) authError = error.message;
  } else if (tokenHash) {
    authError = "This confirmation link is missing its verification type. Request a fresh email from the sign-in page.";
  } else {
    authError = "This authentication link has no verification code. Request a fresh email from the sign-in page.";
  }

  if (authError) {
    const friendly =
      /expired|invalid|otp|flow state|code verifier/i.test(authError)
        ? "This authentication link is invalid or expired. Return to sign in and request a fresh confirmation or reset email."
        : authError;
    return NextResponse.redirect(authErrorPageUrl(origin, friendly));
  }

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
