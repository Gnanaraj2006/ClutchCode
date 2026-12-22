import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { forfeitMatchSchema } from "@/lib/validators";
import { z } from "zod";
import { finalizeMatch } from "@/lib/finalize";

const schema = forfeitMatchSchema.extend({
  userId: z.string().uuid().optional(), // server-only: target user (defaults to caller)
});

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const admin = createAdminClient();
    const targetUserId = parsed.data.userId ?? user.id;

    // Only allow forfeiting self OR admin/creator context. Clients can only forfeit self.
    if (targetUserId !== user.id) {
      return NextResponse.json({ error: "You can only forfeit your own match" }, { status: 403 });
    }

    const { data: match } = await admin
      .from("matches")
      .select("status")
      .eq("id", parsed.data.matchId)
      .maybeSingle();
    if (!match) return NextResponse.json({ error: "Match not found" }, { status: 404 });
    if (match.status !== "ACTIVE") {
      return NextResponse.json({ error: "Match has already ended" }, { status: 400 });
    }

    const { data: player } = await admin
      .from("match_players")
      .select("match_id, is_dq")
      .eq("match_id", parsed.data.matchId)
      .eq("user_id", targetUserId)
      .maybeSingle();
    if (!player) return NextResponse.json({ error: "Not a participant" }, { status: 403 });

    await admin
      .from("match_players")
      .update({ is_dq: true, forfeited_at: new Date().toISOString(), result: "DQ" })
      .eq("match_id", parsed.data.matchId)
      .eq("user_id", targetUserId);

    const result = await finalizeMatch(parsed.data.matchId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("matches/forfeit error", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Internal server error" }, { status: 500 });
  }
}
