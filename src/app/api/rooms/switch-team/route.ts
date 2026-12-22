import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { roomId, team } = (await request.json().catch(() => null)) ?? {};
    if (!roomId || (team !== "ALPHA" && team !== "BETA")) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const admin = createAdminClient();
    const { data: room } = await admin.from("rooms").select("status, is_team_mode").eq("id", roomId).maybeSingle();
    if (!room || room.status !== "OPEN") return NextResponse.json({ error: "Room not open" }, { status: 400 });
    if (!room.is_team_mode) return NextResponse.json({ error: "Team switch only allowed in 2v2 rooms" }, { status: 400 });

    const { data: participants } = await admin.from("room_participants").select("user_id, team").eq("room_id", roomId);
    const me = (participants ?? []).find((p) => p.user_id === user.id);
    if (!me) return NextResponse.json({ error: "Not in room" }, { status: 403 });
    const targetCount = (participants ?? []).filter((p) => p.team === team && p.user_id !== user.id).length;
    if (targetCount >= 2) return NextResponse.json({ error: "That team is full" }, { status: 400 });

    const { error } = await admin
      .from("room_participants")
      .update({ team, is_ready: false })
      .eq("room_id", roomId)
      .eq("user_id", user.id);
    if (error) return NextResponse.json({ error: "Failed to switch team" }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("rooms/switch-team error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
