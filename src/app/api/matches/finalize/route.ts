import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { finalizeMatchSchema } from "@/lib/validators";
import { finalizeMatch } from "@/lib/finalize";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = finalizeMatchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const reason = parsed.data.reason ?? "manual";
    if (reason === "manual") {
      // Early endings must go through /api/matches/forfeit or the integrity DQ path,
      // both of which mark the offender as DQ before finalizing.
      return NextResponse.json({ error: "Use forfeit to end a match early" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: match } = await admin
      .from("matches")
      .select("id, status, ends_at, problem_ids")
      .eq("id", parsed.data.matchId)
      .maybeSingle();
    if (!match) return NextResponse.json({ error: "Match not found" }, { status: 404 });
    if (match.status === "FINALIZED") return NextResponse.json({ ok: true, alreadyFinalized: true });
    if (match.status !== "ACTIVE") return NextResponse.json({ error: "Match is not active" }, { status: 400 });

    const { data: participant } = await admin
      .from("match_players")
      .select("user_id")
      .eq("match_id", parsed.data.matchId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!participant) return NextResponse.json({ error: "Not a participant in this match" }, { status: 403 });

    // Server-authoritative time: a client cannot end the timer early.
    if (reason === "time_up") {
      if (!match.ends_at || Date.now() < new Date(match.ends_at as string).getTime()) {
        return NextResponse.json({ error: "Match timer has not ended" }, { status: 403 });
      }
    }

    // Server-authoritative completion: verify every problem was solved by both teams.
    if (reason === "all_solved") {
      const { data: results } = await admin
        .from("match_problem_results")
        .select("problem_id, team, solved_at")
        .eq("match_id", parsed.data.matchId);
      const teams = ["ALPHA", "BETA"] as const;
      const allSolved = teams.every((team) =>
        (match.problem_ids as string[]).every((problemId) =>
          (results ?? []).some((r) => r.team === team && r.problem_id === problemId && r.solved_at),
        ),
      );
      if (!allSolved) return NextResponse.json({ error: "Not all problems are solved" }, { status: 400 });
    }

    const result = await finalizeMatch(parsed.data.matchId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("matches/finalize error", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Internal server error" }, { status: 500 });
  }
}
