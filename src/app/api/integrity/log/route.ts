import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { integrityEventSchema } from "@/lib/validators";
import { finalizeMatch } from "@/lib/finalize";
import { VIOLATION_POINT_PENALTY, WARNING_STRIKES } from "@/lib/scoring";
import type { TeamSide } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => null);
    const parsed = integrityEventSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const { matchId, eventType, metadata } = parsed.data;

    const admin = createAdminClient();

    const { data: player } = await admin
      .from("match_players")
      .select("team, is_dq, matches!inner(status)")
      .eq("match_id", matchId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!player) {
      return NextResponse.json({
        strikes: 0,
        remaining: 3,
        disqualified: false,
        pointDelta: 0,
        opponentDelta: 0,
        ignored: true,
      });
    }
    if (player.is_dq) {
      return NextResponse.json({
        strikes: await getStrikeCount(admin, matchId, user.id),
        remaining: 0,
        disqualified: true,
        pointDelta: 0,
        opponentDelta: 0,
      });
    }

    const match = player.matches as { status: string } | { status: string }[] | null;
    const matchObj = Array.isArray(match) ? match[0] : match;
    if (matchObj?.status !== "ACTIVE") {
      return NextResponse.json({
        strikes: await getStrikeCount(admin, matchId, user.id),
        remaining: 0,
        matchEnded: true,
        pointDelta: 0,
        opponentDelta: 0,
      });
    }

    const { count } = await admin
      .from("match_violations")
      .select("id", { count: "exact", head: true })
      .eq("match_id", matchId)
      .eq("user_id", user.id);

    const strikeNumber = (count ?? 0) + 1;
    const isLeetCodeWatch = metadata?.source === "leetcode_watch";
    const offenderTeam = player.team as TeamSide;
    const opponentTeam: TeamSide = offenderTeam === "ALPHA" ? "BETA" : "ALPHA";

    // In LeetCode-link mode players MUST leave the arena tab to read and submit
    // on LeetCode. Log focus-away events as informational telemetry only — do
    // NOT steal points or auto-DQ players for solving on LeetCode.
    const penalized = !isLeetCodeWatch && strikeNumber > WARNING_STRIKES;
    const pointDelta = penalized ? -VIOLATION_POINT_PENALTY : 0;
    const opponentDelta = penalized ? VIOLATION_POINT_PENALTY : 0;

    const { error } = await admin.from("match_violations").insert({
      match_id: matchId,
      user_id: user.id,
      event_type: eventType,
      metadata: {
        ...metadata,
        offenderTeam,
        opponentTeam,
        pointDelta,
        opponentDelta,
        scored: penalized,
        informational: isLeetCodeWatch,
        at: new Date().toISOString(),
      },
      strike_number: strikeNumber,
    });
    if (error) {
      console.error("integrity insert error", error);
      return NextResponse.json({ error: "Failed to log violation" }, { status: 500 });
    }

    let disqualified = false;
    if (!isLeetCodeWatch && strikeNumber >= 3) {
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
      remaining: isLeetCodeWatch ? null : Math.max(0, 3 - strikeNumber),
      disqualified,
      pointDelta,
      opponentDelta,
      penalized,
      informational: isLeetCodeWatch,
    });
  } catch (err) {
    console.error("integrity/log error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

async function getStrikeCount(
  admin: ReturnType<typeof createAdminClient>,
  matchId: string,
  userId: string,
) {
  const { count } = await admin
    .from("match_violations")
    .select("id", { count: "exact", head: true })
    .eq("match_id", matchId)
    .eq("user_id", userId);
  return count ?? 0;
}
