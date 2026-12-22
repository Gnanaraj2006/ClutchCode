import { createAdminClient } from "@/lib/supabase/admin";

/**
 * DB-backed fixed-window rate limiter.
 * Enforces max 1 request per windowMs per (userId, endpoint) by default.
 * Uses service role (bypasses RLS). Safe for serverless (no in-memory state).
 */
export async function enforceRateLimit(opts: {
  userId: string;
  endpoint: string;
  windowMs?: number;
}): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const windowMs = opts.windowMs ?? Number(process.env.RUN_SUBMIT_RATE_LIMIT_MS ?? 3000);
  const admin = createAdminClient();
  const now = Date.now();

  const { data, error } = await admin
    .from("api_rate_limits")
    .select("window_start, hit_count")
    .eq("user_id", opts.userId)
    .eq("endpoint", opts.endpoint)
    .maybeSingle();

  if (error) {
    // Fail closed for safety on execution endpoints.
    console.error("rate_limit read error", error);
    return { allowed: false, retryAfterMs: windowMs };
  }

  if (!data) {
    const { error: insErr } = await admin.from("api_rate_limits").insert({
      user_id: opts.userId,
      endpoint: opts.endpoint,
      window_start: new Date(now).toISOString(),
      hit_count: 1,
    });
    if (insErr) {
      // Concurrent first hit: re-read the row and enforce the window instead of allowing through.
      const { data: retry } = await admin
        .from("api_rate_limits")
        .select("window_start")
        .eq("user_id", opts.userId)
        .eq("endpoint", opts.endpoint)
        .maybeSingle();
      if (retry) {
        const elapsed = now - new Date(retry.window_start).getTime();
        if (elapsed < windowMs) {
          return { allowed: false, retryAfterMs: windowMs - elapsed };
        }
      }
      return { allowed: false, retryAfterMs: windowMs };
    }
    return { allowed: true, retryAfterMs: 0 };
  }

  const windowStart = new Date(data.window_start).getTime();
  const elapsed = now - windowStart;
  if (elapsed >= windowMs) {
    const { error: upErr } = await admin
      .from("api_rate_limits")
      .update({ window_start: new Date(now).toISOString(), hit_count: 1 })
      .eq("user_id", opts.userId)
      .eq("endpoint", opts.endpoint);
    if (upErr) console.error("rate_limit reset error", upErr);
    return { allowed: true, retryAfterMs: 0 };
  }

  // Within window => deny (max 1 per window)
  return { allowed: false, retryAfterMs: windowMs - elapsed };
}
