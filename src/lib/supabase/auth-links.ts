import type { EmailOtpType } from "@supabase/supabase-js";
import { createAdminClient } from "./admin";

export type AuthLinkType = "signup" | "recovery" | "magiclink" | "invite";

export type AuthUserSummary = {
  id: string;
  email: string | null;
  email_confirmed_at: string | null;
  confirmation_sent_at: string | null;
  recovery_sent_at: string | null;
};

/** Looks up an auth user by exact email without triggering any email delivery. */
export async function findAuthUserByEmail(email: string): Promise<AuthUserSummary | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Supabase server environment is not configured.");

  const endpoint = new URL("/auth/v1/admin/users", url);
  endpoint.searchParams.set("filter", email);
  const res = await fetch(endpoint, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("Could not look up account.");
  const json = (await res.json()) as { users?: AuthUserSummary[] };
  const normalized = email.trim().toLowerCase();
  return json.users?.find((u) => (u.email ?? "").toLowerCase() === normalized) ?? null;
}

/** Returns true when an email was generated less than `cooldownSeconds` ago. */
export function wasSentRecently(sentAt: string | null | undefined, cooldownSeconds: number) {
  if (!sentAt) return false;
  const delta = Date.now() - new Date(sentAt).getTime();
  return Number.isFinite(delta) && delta >= 0 && delta < cooldownSeconds * 1000;
}

/**
 * Generates a Supabase verification token WITHOUT sending Supabase's built-in
 * email (adminGenerateLink never calls the mailer). We deliver the link ourselves
 * through Resend so it works regardless of Supabase's built-in mailer limits.
 */
export async function generateAuthLink(params: {
  type: AuthLinkType;
  email: string;
  redirectTo: string;
  password?: string;
}) {
  const admin = createAdminClient();
  // existing unconfirmed users: GoTrue ignores password on the signup branch,
  // but the JS SDK type requires a string for `type: "signup"`.
  const generateParams =
    params.type === "signup"
      ? {
          type: "signup" as const,
          email: params.email,
          password: params.password ?? "",
          options: { redirectTo: params.redirectTo },
        }
      : {
          type: params.type,
          email: params.email,
          options: { redirectTo: params.redirectTo },
        };

  const { data, error } = await admin.auth.admin.generateLink(generateParams);

  if (error || !data?.properties?.hashed_token || !data.properties.email_otp) {
    return {
      data: null,
      error: error?.message ?? "Could not generate an authentication link.",
    };
  }

  return {
    data: {
      hashedToken: data.properties.hashed_token,
      otp: data.properties.email_otp,
      verificationType: data.properties.verification_type as EmailOtpType,
      user: data.user,
    },
    error: null,
  };
}

/**
 * Points to our own /auth/callback with a token_hash that can be verified on
 * any browser or device (no PKCE cookie required).
 */
export function buildAuthCallbackUrl(
  origin: string,
  params: { tokenHash: string; type: EmailOtpType; next: string },
) {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("token_hash", params.tokenHash);
  url.searchParams.set("type", params.type);
  url.searchParams.set("next", params.next);
  return url.toString();
}
