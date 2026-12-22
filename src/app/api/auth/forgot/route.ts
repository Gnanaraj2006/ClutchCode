import { NextResponse } from "next/server";
import { z } from "zod";
import { passwordResetEmailHtml, sendEmail } from "@/lib/email";
import {
  buildAuthCallbackUrl,
  findAuthUserByEmail,
  generateAuthLink,
  wasSentRecently,
} from "@/lib/supabase/auth-links";
import { ensureAuthConfiguredResponse, getRequestOrigin } from "@/lib/supabase/auth-route";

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

    const email = parsed.data.email;
    const origin = getRequestOrigin(request);
    const next = "/auth/reset-password";
    const user = await findAuthUserByEmail(email);

    // Anti-enumeration: always report success, only email existing accounts.
    if (!user) {
      return NextResponse.json({
        ok: true,
        message: "If an account exists for this email, a password reset link is on its way.",
      });
    }

    if (wasSentRecently(user.recovery_sent_at, 45)) {
      return NextResponse.json(
        { error: "Please wait a few seconds before requesting another reset email." },
        { status: 429 },
      );
    }

    const link = await generateAuthLink({
      type: "recovery",
      email,
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    });

    if (link.error || !link.data) {
      return NextResponse.json(
        { error: link.error ?? "Could not create a password reset link." },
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
        subject: "Reset your ClutchCode password",
        html: passwordResetEmailHtml(callbackUrl, link.data.otp),
      });
    } catch (mailError) {
      console.error("api/auth/forgot error", mailError);
      return NextResponse.json(
        { error: mailError instanceof Error ? mailError.message : "Could not send reset email." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Password reset link sent via Resend. Check your email to choose a new password.",
    });
  } catch (err) {
    console.error("api/auth/forgot error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not send password reset email." },
      { status: 500 },
    );
  }
}
