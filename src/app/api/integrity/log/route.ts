import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { integrityEventSchema } from "@/lib/validators";
import { finalizeMatch } from "@/lib/finalize";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const parsed = integrityEventSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const { matchId, eventType, metadata } = parsed.data;

    const admin = createAdminClient();

    const { data: player } = await admin
      .from("match_players")
      .select("match_id, is_dq, matches!inner(status)")
      .eq("match_id", matchId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!player) return NextResponse.json({ error: "Not a participant in this match" }, { status: 403 });

    const match = player.matches as { status: string } | { status: string }[] | null;
    const matchObj = Array.isArray(match) ? match[0] : match;
    if (matchObj?.status !== "ACTIVE") {
      return NextResponse.json({ strikes: await getStrikeCount(admin, matchId, user.id), matchEnded: true });
    }

    // Count existing strikes for this user in this match
    const { count } = await admin
      .from("match_violations")
      .select("id", { count: "exact", head: true })
      .eq("match_id", matchId)
      .eq("user_id", user.id);

    const strikeNumber = (count ?? 0) + 1;

    const { error } = await admin.from("match_violations").insert({
      match_id: matchId,
      user_id: user.id,
      event_type: eventType,
      metadata,
      strike_number: strikeNumber,
    });
    if (error) {
      console.error("integrity insert error", error);
      return NextResponse.json({ error: "Failed to log violation" }, { status: 500 });
    }

    let disqualified = false;
    if (strikeNumber >= 3) {
      // Mark player as DQ'd via service role (RLS blocks client from doing this).
      const { error: dqErr } = await admin
        .from("match_players")
        .update({ is_dq: true, forfeited_at: new Date().toISOString(), result: "DQ" })
        .eq("match_id", matchId)
        .eq("user_id", user.id);
      if (dqErr) console.error("DQ update error", dqErr);
      else {
        disqualified = true;
        try {
          await finalizeMatch(matchId);
        } catch (finalErr) {
          console.error("auto-finalize after DQ error", finalErr);
        }
      }
    }

    return NextResponse.json({
      strikes: strikeNumber,
      remaining: Math.max(0, 3 - strikeNumber),
      disqualified,
    });
  } catch (err) {
    console.error("integrity/log error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

async function getStrikeCount(admin: ReturnType<typeof createAdminClient>, matchId: string, userId: string) {
  const { count } = await admin
    .from("match_violations")
    .select("id", { count: "exact", head: true })
    .eq("match_id", matchId)
    .eq("user_id", userId);
  return count ?? 0;
}
