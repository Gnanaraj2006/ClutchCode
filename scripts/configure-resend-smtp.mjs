/**
 * Switches Supabase Auth's own SMTP delivery to Resend.
 *
 * App signup / resend / password-reset emails already go through Resend via
 * src/lib/email.ts. This script additionally routes any Supabase-generated
 * emails (dashboard invites, OAuth sign-in notices, security alerts) to Resend.
 *
 * Usage:
 *   1. Create a Supabase personal access token at https://supabase.com/dashboard/account/tokens
 *      (starts with sbp_...) and set SUPABASE_ACCESS_TOKEN in .env.local or your shell.
 *   2. Verify a sending domain in https://resend.com/domains and set
 *      RESEND_FROM_EMAIL to an address on that domain.
 *   3. Run: npm run smtp:resend
 *
 * Alternatively, configure Custom SMTP manually in Supabase Dashboard →
 * Project Settings → Auth → SMTP using the same values.
 */
import { config } from "dotenv";

config({ path: ".env.local" });

const accessToken = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const resendKey = process.env.RESEND_API_KEY?.trim();
const from = process.env.RESEND_FROM_EMAIL?.trim() || "ClutchCode <onboarding@resend.dev>";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const ref =
  process.env.SUPABASE_PROJECT_REF?.trim() ||
  (supabaseUrl ? new URL(supabaseUrl).hostname.split(".")[0] : "");

const bracketMatch = from.match(/<([^>]+)>/);
const smtpAdminEmail = bracketMatch ? bracketMatch[1].trim() : from;
const smtpSenderName = bracketMatch
  ? from.slice(0, bracketMatch.index).trim().replace(/^["']|["']$/g, "") || "ClutchCode"
  : "ClutchCode";

if (!accessToken || !accessToken.startsWith("sbp_")) {
  console.log(
    [
      "SUPABASE_ACCESS_TOKEN (a personal token starting with sbp_) is required to change",
      "Supabase Auth's SMTP settings from code. Create one at:",
      "  https://supabase.com/dashboard/account/tokens",
      "Then set it in .env.local and run `npm run smtp:resend`.",
      "",
      "Or do the same in Supabase Dashboard → Project Settings → Auth → SMTP:",
      "  Host: smtp.resend.com | Port: 465 | User: resend | Password: RESEND_API_KEY",
      `  Sender email: ${smtpAdminEmail} | Sender name: ${smtpSenderName}`,
    ].join("\n"),
  );
  process.exit(0);
}

if (!resendKey || !ref) {
  console.error("Missing RESEND_API_KEY or NEXT_PUBLIC_SUPABASE_URL / SUPABASE_PROJECT_REF.");
  process.exit(1);
}

const endpoint = `https://api.supabase.com/v1/projects/${ref}/auth/config`;
const headers = {
  Authorization: `Bearer ${accessToken}`,
  "Content-Type": "application/json",
  apikey: accessToken,
};

const response = await fetch(endpoint, {
  method: "PATCH",
  headers,
  body: JSON.stringify({
    smtp_host: "smtp.resend.com",
    smtp_port: "465",
    smtp_user: "resend",
    smtp_pass: resendKey,
    smtp_admin_email: smtpAdminEmail,
    smtp_sender_name: smtpSenderName,
    smtp_max_frequency: 1,
    external_email_enabled: true,
  }),
});

if (!response.ok) {
  console.error(`Failed to update Supabase SMTP config: HTTP ${response.status}`);
  console.error(await response.text());
  process.exit(1);
}

const verify = await fetch(endpoint, { headers });
if (!verify.ok) {
  console.log("Supabase SMTP config updated; could not re-read config for verification.");
  process.exit(0);
}

const configJson = await verify.json();
console.log("Supabase Auth SMTP is now configured with Resend:");
console.log({
  smtp_host: configJson.smtp_host,
  smtp_port: configJson.smtp_port,
  smtp_user: configJson.smtp_user,
  smtp_admin_email: configJson.smtp_admin_email,
  smtp_sender_name: configJson.smtp_sender_name,
  smtp_max_frequency: configJson.smtp_max_frequency,
});
