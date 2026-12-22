import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import { profileUpdateSchema } from "@/lib/validators";

class HandleValidationError extends Error {}

function normalizeHandle(value: string | null | undefined) {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const cleaned = trimmed
    .replace(/^https?:\/\/(www\.)?leetcode\.(com|cn)\/?/i, "")
    .replace(/^(u|profile)\//i, "")
    .replace(/\/$/, "")
    .split("/")[0]
    .replace(/^@/, "");

  if (!/^[A-Za-z0-9_-]{1,50}$/.test(cleaned)) {
    throw new HandleValidationError("Enter a valid LeetCode username");
  }
  return cleaned;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = profileUpdateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const update: Record<string, unknown> = {};

    if (input.display_name !== undefined) {
      update.display_name = input.display_name?.trim() || null;
    }
    if (input.bio !== undefined) update.bio = input.bio.trim();
    if (input.preferred_language !== undefined) update.preferred_language = input.preferred_language;
    if (input.github_handle !== undefined) {
      update.github_handle = input.github_handle?.trim().replace(/^@/, "") || null;
    }
    if (input.codeforces_handle !== undefined) {
      update.codeforces_handle = input.codeforces_handle?.trim() || null;
    }
    if (input.leetcode_handle !== undefined) {
      update.leetcode_handle = normalizeHandle(input.leetcode_handle);
    }

    const admin = createAdminClient();
    const ensured = await ensureProfile(admin, user);
    if (!ensured.ok) {
      return NextResponse.json({ error: ensured.error ?? "Failed to initialize profile" }, { status: 500 });
    }

    const { data: profile, error } = await admin
      .from("profiles")
      .update(update)
      .eq("id", user.id)
      .select(
        "username, display_name, bio, preferred_language, github_handle, leetcode_handle, codeforces_handle",
      )
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, profile });
  } catch (err) {
    if (err instanceof HandleValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("profile/update error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 },
    );
  }
}
