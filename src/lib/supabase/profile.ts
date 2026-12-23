import type { SupabaseClient } from "@supabase/supabase-js";

type AuthLikeUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

/**
 * Older Supabase projects can contain auth users created before the profile
 * trigger was installed. Those users can sign in but cannot join a room
 * because rooms/room_participants reference public.profiles. Backfill safely.
 */
export async function ensureProfile(
  admin: SupabaseClient,
  user: AuthLikeUser,
): Promise<{ ok: boolean; error?: string }> {
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();
  if (existing) return { ok: true };

  const metadata = user.user_metadata ?? {};
  const raw =
    metadata.user_name ??
    metadata.preferred_username ??
    metadata.name ??
    user.email?.split("@")[0] ??
    "player";
  const base = String(raw).toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^_+|_+$/g, "").slice(0, 20) || "player";

  // Find a free username without relying on a unique-violation retry loop.
  for (let suffix = 0; suffix < 100; suffix++) {
    const username = suffix === 0 ? base : `${base.slice(0, 16)}_${suffix}`;
    const { data: taken } = await admin
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (taken) continue;

    const { error } = await admin.from("profiles").insert({
      id: user.id,
      username,
      display_name: String(metadata.full_name ?? metadata.name ?? username),
      avatar_url: typeof metadata.avatar_url === "string" ? metadata.avatar_url : null,
    });
    if (!error) return { ok: true };

    // Same auth user already has a profile (trigger/race/linked identity) — never create a duplicate.
    if (error.code === "23505") {
      const { data: after } = await admin.from("profiles").select("id").eq("id", user.id).maybeSingle();
      if (after) return { ok: true };
      // Username collision raced; try next suffix.
      continue;
    }
    return { ok: false, error: error.message };
  }

  // Final id check in case every candidate collided due to races.
  const { data: afterAll } = await admin.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (afterAll) return { ok: true };
  return { ok: false, error: "Could not allocate a unique username" };
}
