import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import { confirmationEmailHtml, sendEmail } from "@/lib/email";
import {
  buildAuthCallbackUrl,
  findAuthUserByEmail,
  generateAuthLink,
} from "@/lib/supabase/auth-links";
import { ensureAuthConfiguredResponse, getRequestOrigin } from "@/lib/supabase/auth-route";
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
    const origin = getRequestOrigin(request);
    const admin = createAdminClient();

    const existing = await findAuthUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        {
          error: "An account with this email already exists. Switch to Sign in or resend your confirmation email.",
          code: "already_exists",
        },
        { status: 409 },
      );
    }

    // admin.createUser never sends Supabase's built-in confirmation email.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
    });

    if (createError || !created.user) {
      const msg = createError?.message ?? "Could not create account.";
      if (msg.toLowerCase().includes("already")) {
        return NextResponse.json(
          {
            error: "An account with this email already exists. Switch to Sign in or resend your confirmation email.",
            code: "already_exists",
          },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: msg }, { status: createError?.status ?? 400 });
    }

    try {
      await ensureProfile(admin, created.user);
    } catch {
      // Non-fatal: login/callback also backfills profiles.
    }

    const link = await generateAuthLink({
      type: "signup",
      email,
      password,
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    });

    if (link.error || !link.data) {
      return NextResponse.json(
        { error: link.error ?? "Could not create a confirmation link." },
        { status: 500 },
      );
    }

    const callbackUrl = buildAuthCallbackUrl(origin, {
      tokenHash: link.data.hashedToken,
      type: link.data.verificationType,
      next,
    });

    try {
      await sendEmail({
        to: email,
        subject: "Confirm your ClutchCode account",
        html: confirmationEmailHtml(callbackUrl, link.data.otp),
      });
    } catch (mailError) {
      console.error("api/auth/signup resend error", mailError);
      return NextResponse.json(
        {
          code: "email_delivery_failed",
          error:
            mailError instanceof Error
              ? `Account created, but confirmation email failed: ${mailError.message}`
              : "Account created, but the confirmation email could not be sent.",
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      signedIn: false,
      needsEmailConfirmation: true,
      message: "Account created! Check your email (sent via Resend) to confirm your account, then sign in.",
    });
  } catch (err) {
    console.error("api/auth/signup error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create account." },
      { status: 500 },
    );
  }
}
