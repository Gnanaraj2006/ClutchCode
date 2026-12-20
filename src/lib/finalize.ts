import { createAdminClient } from "@/lib/supabase/admin";
import { calculateElo } from "@/lib/elo";
import type { EloMode, EloPlayerInput } from "@/lib/elo";
import type { MatchResult, TeamSide } from "@/lib/types";

export async function finalizeMatch(matchId: string) {
  const admin = createAdminClient();

  const { data: match, error: matchErr } = await admin
    .from("matches")
    .select("*")
    .eq("id", matchId)
    .maybeSingle();
  if (matchErr || !match) throw new Error("Match not found");
  if (match.status === "FINALIZED") return { alreadyFinalized: true as const };

  const { data: players } = await admin.from("match_players").select("*").eq("match_id", matchId);
  const roster = players ?? [];
  if (roster.length === 0) throw new Error("Match has no players");

  const { data: problemResults } = await admin
    .from("match_problem_results")
    .select("*")
    .eq("match_id", matchId);

  const isTeam = match.is_team_mode as boolean;
  const mode: EloMode = isTeam ? "2v2" : "1v1";

  const teamSolved: Record<TeamSide, number> = { ALPHA: 0, BETA: 0 };
  const teamPenalty: Record<TeamSide, number> = { ALPHA: 0, BETA: 0 };
  for (const pr of problemResults ?? []) {
    if (pr.solved_at) {
      teamSolved[pr.team as TeamSide] += 1;
      teamPenalty[pr.team as TeamSide] += (pr.penalty_ms ?? 0) + (pr.wrong_attempts ?? 0) * 20_000;
    }
  }

  // Determine winner: solved count, then total solve time + wrong penalties (lower wins)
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
    } else if (teamSolved.ALPHA !== teamSolved.BETA) {
      winnerTeam = teamSolved.ALPHA > teamSolved.BETA ? "ALPHA" : "BETA";
    } else if (teamPenalty.ALPHA !== teamPenalty.BETA) {
      winnerTeam = teamPenalty.ALPHA < teamPenalty.BETA ? "ALPHA" : "BETA";
    } else {
      isDraw = true;
    }
  } else {
    const alpha = roster.find((p) => p.team === "ALPHA");
    const beta = roster.find((p) => p.team === "BETA");
    const alphaDq = alpha ? dqUserIds.includes(alpha.user_id as string) : false;
    const betaDq = beta ? dqUserIds.includes(beta.user_id as string) : false;
    if (alphaDq && betaDq) isDraw = true;
    else if (alphaDq) winnerTeam = "BETA";
    else if (betaDq) winnerTeam = "ALPHA";
    else if (teamSolved.ALPHA !== teamSolved.BETA) {
      winnerTeam = teamSolved.ALPHA > teamSolved.BETA ? "ALPHA" : "BETA";
    } else if (teamPenalty.ALPHA !== teamPenalty.BETA) {
      winnerTeam = teamPenalty.ALPHA < teamPenalty.BETA ? "ALPHA" : "BETA";
    } else {
      isDraw = true;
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
        solved_count: teamSolved[p.team as TeamSide],
        penalty_ms: teamPenalty[p.team as TeamSide],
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
        + (problemResults ?? []).filter((x) => x.team === p.team && x.solved_at).length,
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
    const solvedByUser = (problemResults ?? []).filter((x) => x.solved_by_user_id === p.user_id && x.solved_at);
    if (solvedByUser.length > 0) {
      const matchStart = new Date(match.started_at as string).getTime();
      const fastest = Math.min(...solvedByUser.map((x) => new Date(x.solved_at as string).getTime() - matchStart));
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
