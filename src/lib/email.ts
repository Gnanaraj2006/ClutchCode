/**
 * Server-only email delivery via Resend.
 *
 * Supabase Auth's built-in mailer has a strict project-level rate limit and its
 * PKCE confirmation links break when opened on a different browser/device.
 * We generate Supabase verification tokens server-side (without sending mail)
 * and deliver our own device-independent links through Resend instead.
 */

const RESEND_API_URL = "https://api.resend.com/emails";

function getResendConfig() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "ClutchCode <onboarding@resend.dev>";
  return { apiKey, from };
}

export function isResendConfigured() {
  return Boolean(getResendConfig().apiKey);
}

function formatResendError(status: number, body: unknown): string {
  const message =
    body && typeof body === "object" && "message" in body && typeof body.message === "string"
      ? body.message
      : `Resend returned HTTP ${status}.`;

  if (message.includes("testing email address") || message.includes("verify a domain")) {
    return "Resend is still in sandbox mode and can only email the account owner. Verify a sending domain in Resend, set RESEND_FROM_EMAIL to an address on that domain (e.g. ClutchCode <noreply@yourdomain.com>), and restart the server.";
  }
  if (status === 401 || status === 403) {
    return "Resend rejected the API key. Check RESEND_API_KEY in .env.local.";
  }
  if (status === 429) {
    return "Resend's daily email limit was reached. Try again later or upgrade your Resend plan.";
  }
  return `Could not send email via Resend: ${message}`;
}

export async function sendEmail(input: { to: string; subject: string; html: string }) {
  const { apiKey, from } = getResendConfig();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not set. Add it to .env.local (and to Vercel environment variables).");
  }

  const res = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(formatResendError(res.status, body));
  }
}

function emailShell(title: string, body: string, ctaHref: string, ctaLabel: string) {
  const safeHref = ctaHref.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
  <body style="margin:0;padding:24px;background:#0a0b0a;color:#eceee9;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#121412;border:1px solid #262a25;border-radius:12px;">
      <tr><td style="padding:28px 32px 8px;font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#c7f544;">CLUTCHCODE</td></tr>
      <tr><td style="padding:8px 32px 0;font-size:20px;font-weight:600;color:#f3f5f0;">${title}</td></tr>
      <tr><td style="padding:14px 32px 0;font-size:14px;line-height:22px;color:#9ea49a;">${body}</td></tr>
      <tr><td style="padding:24px 32px 8px;"><a href="${safeHref}" style="display:inline-block;background:#c7f544;color:#0a0b0a;font-weight:700;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:8px;">${ctaLabel}</a></td></tr>
      <tr><td style="padding:12px 32px 28px;font-size:12px;line-height:18px;color:#6d736a;">If the button does not work, paste this link into your browser:<br /><span style="color:#9ea49a;word-break:break-all;">${safeHref}</span></td></tr>
    </table>
  </body>
</html>`;
}

export function confirmationEmailHtml(link: string, otp: string) {
  return emailShell(
    "Confirm your email",
    `One tap to activate your ClutchCode account and jump into the arena. Your verification code is <strong style="color:#f3f5f0;">${otp}</strong>. This link expires in 1 hour.`,
    link,
    "Confirm & enter arena",
  );
}

export function passwordResetEmailHtml(link: string, otp: string) {
  return emailShell(
    "Reset your password",
    `Use the button below to choose a new ClutchCode password. Your recovery code is <strong style="color:#f3f5f0;">${otp}</strong>. If you did not request this, you can ignore this email.`,
    link,
    "Choose a new password",
  );
}
