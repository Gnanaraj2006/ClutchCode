import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { isSupabaseConfigured, requireSupabaseEnv } from "@/lib/supabase/env";

type CookieEntry = {
  name: string;
  value: string;
  options?: Parameters<NextResponse["cookies"]["set"]>[2];
};

/**
 * Creates a Supabase SSR client bound to a Route Handler request and records
 * any cookies Supabase wants to write so we can attach them to our JSON response.
 */
export function createRouteSupabaseClient(request: Request) {
  const { url, key } = requireSupabaseEnv();
  const pendingCookies: CookieEntry[] = [];

  const cookieHeader = request.headers.get("cookie") ?? "";
  const parsedCookies = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const eq = part.indexOf("=");
      if (eq === -1) return { name: part, value: "" };
      return { name: part.slice(0, eq).trim(), value: decodeURIComponent(part.slice(eq + 1).trim()) };
    });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return parsedCookies;
      },
      setAll(cookiesToSet) {
        for (const c of cookiesToSet) {
          pendingCookies.push({ name: c.name, value: c.value, options: c.options });
        }
      },
    },
  });

  function applyCookies(response: NextResponse) {
    for (const c of pendingCookies) {
      response.cookies.set(c.name, c.value, c.options);
    }
    return response;
  }

  return { supabase, applyCookies };
}

export function getRequestOrigin(request: Request): string {
  const origin = request.headers.get("origin");
  if (origin && /^https?:\/\//.test(origin)) return origin.replace(/\/$/, "");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`.replace(/\/$/, "");
  return new URL(request.url).origin;
}

export function ensureAuthConfiguredResponse(): NextResponse | null {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local." },
      { status: 503 },
    );
  }
  return null;
}

export function formatAuthError(rawMessage: string): { message: string; code?: string } {
  const msg = rawMessage.toLowerCase();
  if (msg.includes("email not confirmed")) {
    return {
      code: "email_not_confirmed",
      message: "Please confirm your email before signing in, or resend the confirmation link below.",
    };
  }
  if (msg.includes("invalid login credentials")) {
    return {
      code: "invalid_credentials",
      message: "Invalid email or password. Try again or use Forgot password.",
    };
  }
  if (msg.includes("email rate limit")) {
    return {
      code: "email_rate_limited",
      message:
        "Supabase has temporarily limited emails sent by this project. Wait before requesting another email. For a lasting fix, configure a custom SMTP provider in Supabase Auth settings.",
    };
  }
  if (msg.includes("rate limit") || msg.includes("too many requests")) {
    return {
      code: "rate_limited",
      message: "Too many auth requests right now. Please wait a minute and try again.",
    };
  }
  if (msg.includes("user already registered")) {
    return {
      code: "already_exists",
      message: "An account with this email already exists. Switch to Sign in or reset your password.",
    };
  }
  return { message: rawMessage };
}
