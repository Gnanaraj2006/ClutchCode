"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Clock, Swords, Loader2, RotateCcw, ArrowLeft, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { cn, formatDurationMs } from "@/lib/utils";
import { calculateTeamScores, solvePoints } from "@/lib/scoring";
import { Avatar, DifficultyBadge, SectionTitle } from "@/components/ui";
import type { Match, MatchPlayer, MatchProblemResult, MatchViolation, Problem } from "@/lib/types";

function ResultsInner() {
  const params = useParams<{ matchId: string }>();
  const matchId = params.matchId;
  const configured = isSupabaseConfigured();
  const [match, setMatch] = useState<Match | null>(null);
  const [players, setPlayers] = useState<MatchPlayer[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [problemResults, setProblemResults] = useState<MatchProblemResult[]>([]);
  const [violations, setViolations] = useState<MatchViolation[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [loading, setLoading] = useState(configured);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!configured) return;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    setMe(user?.id ?? null);

    const { data: m } = await supabase.from("matches").select("*").eq("id", matchId).maybeSingle();
    if (!m) { setError("Match not found"); setLoading(false); return; }
    const mt = m as Match;
    setMatch(mt);

    const [p, pr, v] = await Promise.all([
      supabase.from("match_players").select("*, profile:profiles!match_players_user_id_fkey(username, avatar_url)").eq("match_id", matchId),
      supabase.from("match_problem_results").select("*").eq("match_id", matchId),
      supabase.from("match_violations").select("*").eq("match_id", matchId).order("created_at"),
    ]);
    setPlayers((p.data as MatchPlayer[]) ?? []);
    setProblemResults((pr.data as MatchProblemResult[]) ?? []);
    setViolations((v.data as MatchViolation[]) ?? []);

    if (mt.problem_ids.length) {
      const { data: probs } = await supabase.from("problems").select("id, title, difficulty, topics").in("id", mt.problem_ids);
      if (probs) setProblems(mt.problem_ids.map((id) => probs.find((x) => x.id === id)).filter(Boolean) as Problem[]);
    }

    setLoading(false);
  }, [matchId, configured]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  if (loading) return <main className="mx-auto flex flex-1 items-center justify-center text-muted"><Loader2 className="mr-2 animate-spin" size={18} /> Loading results...</main>;
  if (error || !match) return <main className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-2xl font-semibold text-ink">Results unavailable</h1><p className="mt-2 text-negative">{error}</p></main>;

  const myRow = players.find((p) => p.user_id === me);
  const won = myRow ? (match.winner_team === myRow.team && !match.is_draw) : false;
  const lost = myRow ? (!!match.winner_team && match.winner_team !== myRow.team) : false;
  const teamLabel = (t: string) => match.is_team_mode ? (t === "ALPHA" ? "Team Alpha" : "Team Beta") : "Player";
  const headline = match.is_draw ? "Draw" : won ? "Victory" : lost ? "Defeat" : match.winner_team ? `${teamLabel(match.winner_team)} wins` : "Match complete";
  const headlineTone = match.is_draw ? "text-muted" : won ? "text-positive" : lost ? "text-negative" : "text-accent";
  const myDelta = myRow?.rating_delta != null ? Number(myRow.rating_delta) : null;
  const scores = calculateTeamScores({
    problems,
    results: problemResults,
    violations,
    startedAt: match.started_at,
    durationMinutes: match.duration_minutes ?? 30,
  });

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard" className="btn btn-ghost btn-sm px-0"><ArrowLeft size={14} /> Dashboard</Link>
        {match.status === "ACTIVE" ? (
          <Link href={`/battle/${match.id}`} className="btn btn-primary btn-sm"><Swords size={14} /> Return to battle <ArrowUpRight size={13} /></Link>
        ) : (
          <Link href="/lobby" className="btn btn-primary btn-sm"><RotateCcw size={14} /> Battle again <ArrowUpRight size={13} /></Link>
        )}
      </div>

      <section className="panel panel-raised animate-enter overflow-hidden">
        <div className="h-px w-full bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
        <div className="p-7 text-center sm:p-10">
          <div className="mono mb-5 flex flex-wrap items-center justify-center gap-3 text-[10px] uppercase tracking-[0.16em] text-faint">
            <span className="flex items-center gap-2"><Swords size={13} className="text-accent" /> {match.mode.replace("SPRINT_", "Sprint ")}</span>
            <span className="h-3 w-px bg-line" />
            <span>{match.is_team_mode ? "2V2" : "1V1"}</span>
            <span className="h-3 w-px bg-line" />
            <span>{problems.length} problems</span>
          </div>
          <p className="eyebrow">Match result</p>
          <h1 className={cn("mt-2 text-5xl font-semibold tracking-[-0.055em] sm:text-6xl", headlineTone)}>{headline}</h1>
          <p className="mt-3 text-sm text-muted">
            {myRow?.result === "DQ"
              ? violations.some((v) => v.user_id === myRow.user_id)
                ? "You were disqualified for integrity violations."
                : "You forfeited this match. Your opponent takes the win."
              : match.is_draw
                ? "Both sides finished with equal results."
                : match.winner_team
                  ? `Winner: ${teamLabel(match.winner_team)}`
                  : "This match has no recorded winner."}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {myDelta != null && (
              <span className={cn("mono rounded-md border px-3 py-2 text-sm font-semibold", myDelta >= 0 ? "border-positive/25 bg-positive/10 text-positive" : "border-negative/25 bg-negative/10 text-negative")}>
                {myDelta > 0 ? "+" : ""}{myDelta} ELO
              </span>
            )}
            {myRow?.rating_after != null && (
              <span className="mono rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-muted">
                {myRow.rating_before} → {myRow.rating_after}
              </span>
            )}
            {match.finalized_at && (
              <span className="mono flex items-center gap-1.5 text-[10px] text-faint"><Clock size={12} /> Finalized {new Date(match.finalized_at).toLocaleString()}</span>
            )}
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {(["ALPHA", "BETA"] as const).map((team) => {
          const teamPlayers = players.filter((p) => p.team === team);
          if (teamPlayers.length === 0) return null;
          const isWinner = match.winner_team === team && !match.is_draw;
          return (
            <section key={team} className={cn("panel p-5 sm:p-6", isWinner && "border-accent/40")}>
              <SectionTitle
                index={team === "ALPHA" ? "A" : "B"}
                title={teamLabel(team)}
                action={undefined}
              />
              <div className={cn("mono mb-4 flex items-center justify-between text-[10px] uppercase tracking-wider", team === "ALPHA" ? "text-alpha" : "text-beta")}>
                <span>{isWinner ? "Winner" : "Final roster"}</span>
                <span className="font-semibold text-ink">{scores[team].points} pts</span>
                <span>{scores[team].solved} solved</span>
              </div>
              <div className="space-y-2">
                {teamPlayers.map((p) => {
                  const delta = p.rating_delta != null ? Number(p.rating_delta) : null;
                  return (
                    <div key={p.user_id} className="flex items-center justify-between gap-3 rounded-lg border border-line-soft bg-surface-2/50 px-3 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={p.profile?.username ?? "Player"} src={p.profile?.avatar_url} size={32} />
                        <div className="min-w-0">
                          <div className="truncate text-sm text-ink">{p.profile?.username ?? "Player"}{p.user_id === me ? <span className="text-faint"> (you)</span> : null}</div>
                          <div className="mono text-[10px] text-faint">{p.solved_count} solved · {formatDurationMs(p.penalty_ms)} effective</div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className={cn("mono text-sm font-semibold", delta != null && delta >= 0 ? "text-positive" : "text-negative")}>{delta != null ? `${delta > 0 ? "+" : ""}${delta}` : "—"}</div>
                        <div className="mono text-[10px] text-faint">{p.rating_before} → {p.rating_after ?? "—"}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <section className="panel mt-6 p-5 sm:p-6">
        <SectionTitle index="02" title="Problem breakdown" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-[10px] uppercase tracking-[0.16em] text-faint">
              <tr>
                <th className="py-2 pr-4">Problem</th>
                <th className="py-2 pr-4">Difficulty</th>
                <th className="py-2 pr-4">Points</th>
                <th className="py-2 pr-4 text-alpha">Alpha</th>
                <th className="py-2 pr-4 text-beta">Beta</th>
                <th className="py-2">Solved by</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {problems.map((p) => {
                const a = problemResults.find((r) => r.problem_id === p.id && r.team === "ALPHA");
                const b = problemResults.find((r) => r.problem_id === p.id && r.team === "BETA");
                const duration = match.duration_minutes ?? 30;
                const aBreak = a?.solved_at ? solvePoints(p, a, match.started_at, duration) : null;
                const bBreak = b?.solved_at ? solvePoints(p, b, match.started_at, duration) : null;
                const solvers = [a, b]
                  .filter((r): r is MatchProblemResult => Boolean(r?.solved_by_user_id && r.solved_at))
                  .map((r) => players.find((p2) => p2.user_id === r.solved_by_user_id)?.profile?.username ?? r.team);
                const solverText = solvers.length > 0 ? solvers.join(", ") : "—";
                return (
                  <tr key={p.id} className="transition-colors hover:bg-surface-2/40">
                    <td className="py-3 pr-4 font-medium text-ink">{p.title}</td>
                    <td className="py-3 pr-4"><DifficultyBadge difficulty={p.difficulty} /></td>
                    <td className="mono py-3 pr-4 text-xs">
                      <span className="text-alpha">{aBreak ? aBreak.total : "—"}</span>
                      <span className="mx-1 text-faint">/</span>
                      <span className="text-beta">{bBreak ? bBreak.total : "—"}</span>
                      {(aBreak || bBreak) && (
                        <div className="mt-0.5 text-[9px] text-faint">
                          {aBreak ? `${aBreak.base}+${aBreak.bonus}` : "—"} / {bBreak ? `${bBreak.base}+${bBreak.bonus}` : "—"}
                        </div>
                      )}
                    </td>
                    <td className="mono py-3 pr-4 text-xs">{aBreak ? <span className="text-positive">✓ {formatDurationMs(aBreak.solveMs)}</span> : <span className="text-faint">—</span>}</td>
                    <td className="mono py-3 pr-4 text-xs">{bBreak ? <span className="text-positive">✓ {formatDurationMs(bBreak.solveMs)}</span> : <span className="text-faint">—</span>}</td>
                    <td className="py-3 text-muted">{solverText}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel mt-6 p-5 sm:p-6">
        <SectionTitle index="03" title="Integrity status" />
        {violations.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg border border-positive/20 bg-positive/5 px-4 py-3.5 text-sm text-positive">
            <CheckCircle2 size={16} /> Clean battle. No integrity violations recorded.
          </div>
        ) : (
          <div className="divide-y divide-line-soft overflow-hidden rounded-lg border border-line-soft">
            {violations.map((v) => {
              const user = players.find((p) => p.user_id === v.user_id);
              return (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 bg-surface-2/40 px-4 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono rounded border border-negative/25 bg-negative/10 px-2 py-0.5 text-[10px] text-negative">{v.event_type.replaceAll("_", " ")}</span>
                    <span className="text-ink">{user?.profile?.username ?? "Player"}</span>
                    <span className="mono text-[10px] text-faint">STRIKE {v.strike_number ?? "—"}</span>
                  </div>
                  <span className="mono flex items-center gap-1.5 text-[10px] text-faint"><Clock size={12} /> {new Date(v.created_at).toLocaleTimeString()}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-6">
        <p className="eyebrow">ClutchCode / match archive</p>
        <div className="flex items-center gap-4">
          <Link href="/leaderboard" className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-accent">Rankings <ArrowUpRight size={12} /></Link>
          <Link href="/lobby" className="inline-flex items-center gap-1 text-xs text-accent">New match <ArrowUpRight size={12} /></Link>
        </div>
      </div>
    </main>
  );
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-muted">Loading results...</div>}>
      <ResultsInner />
    </Suspense>
  );
}
