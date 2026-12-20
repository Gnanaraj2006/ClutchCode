import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createRoomSchema } from "@/lib/validators";
import { generateRoomCode } from "@/lib/utils";
import { MODE_CONFIG } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
    }

    const { mode, isTeamMode, judgeMode, difficultyMode, topics } = parsed.data;
    const defaults = MODE_CONFIG[mode];
    const durationMinutes = mode === "CUSTOM" ? (parsed.data.durationMinutes ?? defaults.durationMinutes) : defaults.durationMinutes;
    const problemCount = mode === "CUSTOM" ? (parsed.data.problemCount ?? defaults.problemCount) : defaults.problemCount;
    const maxPlayers = isTeamMode ? 4 : 2;

    const admin = createAdminClient();

    // Generate unique code (retry a few times)
    let code = "";
    for (let i = 0; i < 5; i++) {
      code = generateRoomCode();
      const { data: existing } = await admin.from("rooms").select("id").eq("code", code).maybeSingle();
      if (!existing) break;
      if (i === 4) return NextResponse.json({ error: "Failed to generate room code" }, { status: 500 });
    }

    const { data: room, error } = await admin
      .from("rooms")
      .insert({
        code,
        creator_id: user.id,
        mode,
        status: "OPEN",
        is_team_mode: isTeamMode,
        judge_mode: judgeMode,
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
      return NextResponse.json({ error: "Failed to create room" }, { status: 500 });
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
      return NextResponse.json({ error: "Failed to join room" }, { status: 500 });
    }

    return NextResponse.json({ room });
  } catch (err) {
    console.error("rooms/create error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
