import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import { joinRoomSchema } from "@/lib/validators";
import { extractRoomCode } from "@/lib/utils";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => null);
    const rawCode = typeof body?.code === "string" ? body.code : "";
    const parsed = joinRoomSchema.safeParse({ code: extractRoomCode(rawCode) });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid six-character room code or paste a full invite link." },
        { status: 400 },
      );
    }

    const code = parsed.data.code.toUpperCase();
    const admin = createAdminClient();

    const profile = await ensureProfile(admin, user);
    if (!profile.ok) {
      return NextResponse.json({ error: "Failed to prepare your profile" }, { status: 500 });
    }

    const { data: room, error } = await admin.from("rooms").select("*").eq("code", code).maybeSingle();
    if (error || !room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
    if (room.status !== "OPEN") return NextResponse.json({ error: "Room is not open for joining" }, { status: 400 });

    const { data: participants } = await admin
      .from("room_participants")
      .select("user_id, team")
      .eq("room_id", room.id);

    const existing = (participants ?? []).find((p) => p.user_id === user.id);
    if (existing) {
      return NextResponse.json({ room, alreadyJoined: true });
    }

    if ((participants ?? []).length >= room.max_players) {
      return NextResponse.json({ error: "Room is full" }, { status: 400 });
    }

    // Auto-balance team for 2v2
    let team: "ALPHA" | "BETA" = "ALPHA";
    if (room.is_team_mode) {
      const alphaCount = (participants ?? []).filter((p) => p.team === "ALPHA").length;
      const betaCount = (participants ?? []).filter((p) => p.team === "BETA").length;
      team = alphaCount <= betaCount ? "ALPHA" : "BETA";
    } else {
      // 1v1: second player goes to BETA
      team = (participants ?? []).length === 0 ? "ALPHA" : "BETA";
    }

    const { error: insErr } = await admin.from("room_participants").insert({
      room_id: room.id,
      user_id: user.id,
      team,
      is_ready: false,
      is_creator: false,
    });
    if (insErr) {
      console.error("join room error", insErr);
      return NextResponse.json({ error: "Failed to join room" }, { status: 500 });
    }

    return NextResponse.json({ room, team });
  } catch (err) {
    console.error("rooms/join error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
