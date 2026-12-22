import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeNextPath } from "@/lib/utils";
import { isSupabaseConfigured, requireSupabaseEnv } from "./env";

function redirectWithCookies(source: NextResponse, target: URL) {
  const response = NextResponse.redirect(target);
  source.cookies.getAll().forEach((cookie) => {
    response.cookies.set(cookie);
  });
  return response;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  // If env isn't configured, skip auth refresh (allows local UI work).
  if (!isSupabaseConfigured()) {
    return supabaseResponse;
  }
  const { url, key } = requireSupabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  // Refresh session if expired - required for Server Components.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const protectedPrefixes = ["/dashboard", "/lobby", "/room", "/battle", "/results"];
  const isProtected = protectedPrefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return redirectWithCookies(supabaseResponse, loginUrl);
  }

  // Redirect logged-in users away from login page
  if (user && pathname === "/auth/login") {
    const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get("next"), "/dashboard");
    const target = new URL(safeNext, request.nextUrl.origin);
    return redirectWithCookies(supabaseResponse, target);
  }

  return supabaseResponse;
}
