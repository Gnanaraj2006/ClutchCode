import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import { createRoomSchema } from "@/lib/validators";
import { generateRoomCode } from "@/lib/utils";
import { MODE_CONFIG } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => null);
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { mode, isTeamMode, difficultyMode, topics } = parsed.data;
    const defaults = MODE_CONFIG[mode];
    const durationMinutes =
      mode === "CUSTOM" ? (parsed.data.durationMinutes ?? defaults.durationMinutes) : defaults.durationMinutes;
    const problemCount =
      mode === "CUSTOM" ? (parsed.data.problemCount ?? defaults.problemCount) : defaults.problemCount;
    const maxPlayers = isTeamMode ? 4 : 2;

    const admin = createAdminClient();

    const profile = await ensureProfile(admin, user);
    if (!profile.ok) {
      console.error("create room profile error", profile.error);
      return NextResponse.json({ error: "Failed to prepare your profile" }, { status: 500 });
    }

    // Generate unique code (retry a few times)
    let code = "";
    for (let i = 0; i < 5; i++) {
      code = generateRoomCode();
      const { data: existing, error: codeErr } = await admin
        .from("rooms")
        .select("id")
        .eq("code", code)
        .maybeSingle();
      if (codeErr) {
        console.error("room code lookup error", codeErr);
        return NextResponse.json({ error: "Failed to check room codes" }, { status: 500 });
      }
      if (!existing) break;
      if (i === 4) return NextResponse.json({ error: "Failed to generate room code" }, { status: 500 });
    }

    // judge_mode is intentionally not written: every arena room uses the
    // LeetCode-link judge, and the column does not exist in the base migration.
    const { data: room, error } = await admin
      .from("rooms")
      .insert({
        code,
        creator_id: user.id,
        mode,
        status: "OPEN",
        is_team_mode: isTeamMode,
        difficulty_mode: difficultyMode,
        duration_minutes: durationMinutes,
        problem_count: problemCount,
        topics,
        max_players: maxPlayers,
      })
      .select()
      .single();

    if (error || !room) {
      console.error("create room error", error);
      return NextResponse.json(
        { error: "Failed to create room", detail: error?.message ?? "Unknown database error" },
        { status: 500 },
      );
    }

    const { error: pErr } = await admin.from("room_participants").insert({
      room_id: room.id,
      user_id: user.id,
      team: "ALPHA",
      is_ready: false,
      is_creator: true,
    });
    if (pErr) {
      console.error("add creator participant error", pErr);
      // Roll back the room so an orphaned lobby is never left behind.
      await admin.from("rooms").delete().eq("id", room.id);
      return NextResponse.json(
        { error: "Failed to join room", detail: pErr.message },
        { status: 500 },
      );
    }

    return NextResponse.json({ room });
  } catch (err) {
    console.error("rooms/create error", err);
    return NextResponse.json(
      { error: "Internal server error", detail: err instanceof Error ? err.message : undefined },
      { status: 500 },
    );
  }
}
