import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmationEmailHtml, sendEmail } from "@/lib/email";
import {
  buildAuthCallbackUrl,
  findAuthUserByEmail,
  generateAuthLink,
  wasSentRecently,
} from "@/lib/supabase/auth-links";
import { ensureAuthConfiguredResponse, getRequestOrigin } from "@/lib/supabase/auth-route";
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

    const email = parsed.data.email;
    const next = sanitizeNextPath(parsed.data.next, "/dashboard");
    const origin = getRequestOrigin(request);
    const user = await findAuthUserByEmail(email);

    // Anti-enumeration: respond the same for unknown and already-confirmed users.
    if (!user || user.email_confirmed_at) {
      return NextResponse.json({
        ok: true,
        message: "If this email needs confirmation, a fresh link is on its way. Check your inbox and spam folder.",
      });
    }

    if (wasSentRecently(user.confirmation_sent_at, 45)) {
      return NextResponse.json(
        { error: "Please wait a few seconds before requesting another confirmation email." },
        { status: 429 },
      );
    }

    const link = await generateAuthLink({
      type: "signup",
      email,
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
      console.error("api/auth/resend error", mailError);
      return NextResponse.json(
        { error: mailError instanceof Error ? mailError.message : "Could not send confirmation email." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Fresh confirmation link sent via Resend. Check your inbox and spam folder.",
    });
  } catch (err) {
    console.error("api/auth/resend error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not resend confirmation email." },
      { status: 500 },
    );
  }
}
