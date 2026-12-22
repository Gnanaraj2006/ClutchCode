import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { roomId, ready } = (await request.json().catch(() => null)) ?? {};
    if (!roomId || typeof ready !== "boolean") return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const admin = createAdminClient();
    const { data: room } = await admin.from("rooms").select("status").eq("id", roomId).maybeSingle();
    if (!room || room.status !== "OPEN") return NextResponse.json({ error: "Room not open" }, { status: 400 });

    const { data: updated, error } = await admin
      .from("room_participants")
      .update({ is_ready: ready })
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .select("user_id")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Failed to update ready state" }, { status: 500 });
    if (!updated) return NextResponse.json({ error: "Not a participant in this room" }, { status: 403 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("rooms/ready error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
