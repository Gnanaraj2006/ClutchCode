import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { roomId, message } = (await request.json().catch(() => null)) ?? {};
    if (!roomId || typeof message !== "string") return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const trimmed = message.trim();
    if (!trimmed || trimmed.length > 500) return NextResponse.json({ error: "Message must be 1-500 chars" }, { status: 400 });

    const admin = createAdminClient();
    const { data: member } = await admin.from("room_participants").select("user_id").eq("room_id", roomId).eq("user_id", user.id).maybeSingle();
    if (!member) return NextResponse.json({ error: "Not in room" }, { status: 403 });

    const { error } = await admin.from("room_messages").insert({ room_id: roomId, user_id: user.id, message: trimmed });
    if (error) return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("rooms/message error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
