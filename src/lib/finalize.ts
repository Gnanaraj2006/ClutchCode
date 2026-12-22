import { createAdminClient } from "@/lib/supabase/admin";
import { calculateElo } from "@/lib/elo";
import { calculateTeamScores, winningTeamFromScores } from "@/lib/scoring";
import type { EloMode, EloPlayerInput } from "@/lib/elo";
import type {
  MatchProblemResult,
  MatchResult,
  MatchViolation,
  Problem,
  TeamSide,
} from "@/lib/types";

export async function finalizeMatch(matchId: string) {
  const admin = createAdminClient();

  const { data: match, error: matchErr } = await admin
    .from("matches")
    .select("*")
    .eq("id", matchId)
    .maybeSingle();
  if (matchErr || !match) throw new Error("Match not found");
  if (match.status === "FINALIZED") return { alreadyFinalized: true as const };

  // Atomically claim finalization so concurrent requests (e.g. both timers
  // hitting 0 at the same instant) cannot double-apply Elo or profile stats.
  const { data: claimed } = await admin
    .from("matches")
    .update({ status: "PENDING" })
    .eq("id", matchId)
    .eq("status", "ACTIVE")
    .select("id")
    .maybeSingle();
  if (!claimed) {
    return { alreadyFinalized: true as const };
  }

  try {
    return await runFinalization(admin, matchId, match);
  } catch (err) {
    // Revert lock so a subsequent retry can complete finalization cleanly.
    await admin.from("matches").update({ status: "ACTIVE" }).eq("id", matchId).eq("status", "PENDING");
    throw err;
  }
}

async function runFinalization(
  admin: ReturnType<typeof createAdminClient>,
  matchId: string,
  match: Record<string, unknown>,
) {

  const { data: players } = await admin.from("match_players").select("*").eq("match_id", matchId);
  const roster = players ?? [];
  if (roster.length === 0) throw new Error("Match has no players");

  const [problemResults, violations, problemRows] = await Promise.all([
    admin.from("match_problem_results").select("*").eq("match_id", matchId),
    admin.from("match_violations").select("*").eq("match_id", matchId),
    admin.from("problems").select("id, difficulty").in("id", match.problem_ids as string[]),
  ]);

  const isTeam = match.is_team_mode as boolean;
  const mode: EloMode = isTeam ? "2v2" : "1v1";
  const resultRows = (problemResults.data ?? []) as MatchProblemResult[];

  const scores = calculateTeamScores({
    problems: (problemRows.data ?? []) as Pick<Problem, "id" | "difficulty">[],
    results: resultRows,
    violations: (violations.data ?? []) as MatchViolation[],
    startedAt: match.started_at as string | null,
    durationMinutes: Number(match.duration_minutes ?? 30),
  });

  // Determine winner: DQ override, then points, then effective solve time.
  let winnerTeam: TeamSide | null = null;
  let isDraw = false;
  const dqUserIds = roster.filter((p) => p.is_dq).map((p) => p.user_id as string);

  if (isTeam) {
    const alphaDq = dqUserIds.some((id) => roster.find((p) => p.user_id === id)?.team === "ALPHA");
    const betaDq = dqUserIds.some((id) => roster.find((p) => p.user_id === id)?.team === "BETA");
    if (alphaDq && betaDq) {
      isDraw = true;
    } else if (alphaDq) {
      winnerTeam = "BETA";
    } else if (betaDq) {
      winnerTeam = "ALPHA";
    } else {
      winnerTeam = winningTeamFromScores(scores);
      isDraw = !winnerTeam;
    }
  } else {
    const alpha = roster.find((p) => p.team === "ALPHA");
    const beta = roster.find((p) => p.team === "BETA");
    const alphaDq = alpha ? dqUserIds.includes(alpha.user_id as string) : false;
    const betaDq = beta ? dqUserIds.includes(beta.user_id as string) : false;
    if (alphaDq && betaDq) isDraw = true;
    else if (alphaDq) winnerTeam = "BETA";
    else if (betaDq) winnerTeam = "ALPHA";
    else {
      winnerTeam = winningTeamFromScores(scores);
      isDraw = !winnerTeam;
    }
  }

  // Build Elo inputs (match counts before this match)
  const ids = roster.map((p) => p.user_id as string);
  const { data: profileRows } = await admin.from("profiles").select("id, matches_played_1v1, matches_played_2v2").in("id", ids);
  const ratingField = isTeam ? "rating_2v2" : "rating_1v1";
  const matchCountField = isTeam ? "matches_played_2v2" : "matches_played_1v1";

  const eloInputs: EloPlayerInput[] = roster.map((p) => {
    const prof = (profileRows ?? []).find((x) => x.id === p.user_id) as Record<string, number> | undefined;
    return {
      userId: p.user_id as string,
      team: p.team as TeamSide,
      ratingBefore: p.rating_before as number,
      matchesPlayedInMode: prof?.[matchCountField] ?? 0,
    };
  });

  const elo = calculateElo(mode, eloInputs, { winnerTeam, isDraw, dqUserIds });

  const ratingByUser = new Map(elo.players.map((p) => [p.userId, p]));

  // Update match_players
  for (const p of roster) {
    const r = ratingByUser.get(p.user_id as string);
    let result = r?.result as MatchResult;
    if (p.is_dq) result = "DQ";
    await admin
      .from("match_players")
      .update({
        rating_after: r?.ratingAfter ?? p.rating_before,
        rating_delta: r?.delta ?? 0,
        result,
        solved_count: scores[p.team as TeamSide].solved,
        penalty_ms: scores[p.team as TeamSide].effectiveMs,
      })
      .eq("match_id", matchId)
      .eq("user_id", p.user_id);
  }

  // Update profiles + rating history (service role bypasses RLS)
  for (const p of roster) {
    const r = ratingByUser.get(p.user_id as string);
    if (!r) continue;
    const { data: prof } = await admin
      .from("profiles")
      .select("*")
      .eq("id", p.user_id)
      .maybeSingle();
    if (!prof) continue;

    // If rating history already exists, a prior finalization attempt applied the
    // profile updates. Do not increment stats a second time on retry.
    const { data: existingHistory } = await admin
      .from("rating_history")
      .select("id")
      .eq("user_id", p.user_id)
      .eq("match_id", matchId)
      .maybeSingle();
    if (existingHistory) continue;

    const isWin = r.result === "WIN";
    const isLoss = r.result === "LOSS" || r.result === "DQ";
    const newStreak = isWin ? Number(prof.win_streak ?? 0) + 1 : isLoss ? 0 : Number(prof.win_streak ?? 0);

    const update: Record<string, unknown> = {
      [ratingField]: r.ratingAfter,
      [matchCountField]: Number((prof as Record<string, number>)[matchCountField] ?? 0) + 1,
      win_streak: newStreak,
      best_streak: Math.max(Number(prof.best_streak ?? 0), newStreak),
      total_problems_solved: Number(prof.total_problems_solved ?? 0)
        + scores[p.team as TeamSide].solved,
    };
    if (isTeam) {
      update.wins_2v2 = Number(prof.wins_2v2 ?? 0) + (isWin ? 1 : 0);
      update.losses_2v2 = Number(prof.losses_2v2 ?? 0) + (isLoss ? 1 : 0);
      update.draws_2v2 = Number(prof.draws_2v2 ?? 0) + (r.result === "DRAW" ? 1 : 0);
    } else {
      update.wins_1v1 = Number(prof.wins_1v1 ?? 0) + (isWin ? 1 : 0);
      update.losses_1v1 = Number(prof.losses_1v1 ?? 0) + (isLoss ? 1 : 0);
      update.draws_1v1 = Number(prof.draws_1v1 ?? 0) + (r.result === "DRAW" ? 1 : 0);
    }
    // Fastest solve: derive from match problem results credited to this user
    const solvedByUser = resultRows.filter((x) => x.solved_by_user_id === p.user_id && x.solved_at);
    if (solvedByUser.length > 0 && match.started_at) {
      const matchStart = new Date(match.started_at as string).getTime();
      const fastest = Math.min(
        ...solvedByUser.map((x) => Math.max(0, new Date(x.solved_at as string).getTime() - matchStart)),
      );
      const prev = prof.fastest_solve_ms as number | null;
      update.fastest_solve_ms = prev == null ? fastest : Math.min(prev, fastest);
    }

    const { error: upErr } = await admin.from("profiles").update(update).eq("id", p.user_id);
    if (upErr) console.error("profile update error", upErr);

    await admin.from("rating_history").upsert(
      {
        user_id: p.user_id,
        match_id: matchId,
        mode: isTeam ? "2v2" : "1v1",
        rating_before: r.ratingBefore,
        rating_after: r.ratingAfter,
        delta: r.delta,
      },
      { onConflict: "user_id,match_id", ignoreDuplicates: true },
    );
  }

  // Update match result
  const winnerUserId = !isTeam && winnerTeam
    ? (roster.find((p) => p.team === winnerTeam)?.user_id as string | undefined) ?? null
    : null;

  const { error: matchUpdateErr } = await admin
    .from("matches")
    .update({
      status: "FINALIZED",
      winner_team: winnerTeam,
      winner_user_id: winnerUserId,
      is_draw: isDraw,
      finalized_at: new Date().toISOString(),
    })
    .eq("id", matchId);
  if (matchUpdateErr) console.error("match finalize error", matchUpdateErr);

  return { alreadyFinalized: false as const, winnerTeam, isDraw, elo };
}
