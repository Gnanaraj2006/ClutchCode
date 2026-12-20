"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Trophy, ShieldAlert, Clock, Target, Swords, Loader2, RotateCcw, ArrowLeft } from "lucide-react";
import { cn, formatDurationMs } from "@/lib/utils";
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
      supabase.from("match_players").select("*, profiles!match_players_user_id_fkey(username, avatar_url)").eq("match_id", matchId),
      supabase.from("match_problem_results").select("*").eq("match_id", matchId),
      supabase.from("match_violations").select("*, profiles!match_violations_user_id_fkey(username)").eq("match_id", matchId).order("created_at"),
    ]);
    setPlayers((p.data as MatchPlayer[]) ?? []);
    setProblemResults((pr.data as MatchProblemResult[]) ?? []);
    setViolations((v.data as MatchViolation[]) ?? []);

    if (mt.problem_ids.length) {
      const { data: probs } = await supabase.from("problems").select("id, title, difficulty, topics").in("id", mt.problem_ids);
      setProblems((probs as Problem[]) ?? []);
      if (probs) setProblems(mt.problem_ids.map((id) => probs.find((x) => x.id === id)).filter(Boolean) as Problem[]);
    }

    setLoading(false);
  }, [matchId, configured]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  if (loading) return <main className="mx-auto flex flex-1 items-center justify-center text-slate-400"><Loader2 className="mr-2 animate-spin" size={18} /> Loading results...</main>;
  if (error || !match) return <main className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-2xl font-bold text-white">Results unavailable</h1><p className="mt-2 text-rose-300">{error}</p></main>;

  const myRow = players.find((p) => p.user_id === me);
  const winnerAlpha = match.winner_team === "ALPHA";
  const winnerBeta = match.winner_team === "BETA";
  const teamLabel = (t: string) => match.is_team_mode ? (t === "ALPHA" ? "Team Alpha" : "Team Beta") : "Player";

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white"><ArrowLeft size={15} /> Dashboard</Link>
        <Link href="/lobby" className="flex items-center gap-1.5 text-sm text-amber-400 hover:text-amber-300"><RotateCcw size={15} /> Battle again</Link>
      </div>

      <section className={cn("glass-panel rounded-2xl p-8 text-center", match.is_draw ? "border-slate-500/30" : winnerAlpha || winnerBeta ? "border-amber-500/30" : "")}>
        <div className="mb-3 flex items-center justify-center gap-2 text-sm text-slate-400">
          <Swords size={16} className="text-amber-400" />
          {match.mode.replace("SPRINT_", "Sprint ")} · {match.is_team_mode ? "2v2" : "1v1"} · {problems.length} problems
        </div>
        <h1 className="text-4xl font-black tracking-tight text-white">
          {match.is_draw ? (
            <>It&apos;s a <span className="text-slate-300">Draw</span></>
          ) : myRow ? (
            (winnerAlpha && myRow.team === "ALPHA") || (winnerBeta && myRow.team === "BETA")
              ? <>Victory <span className="text-emerald-400">Won</span></>
              : <>Defeat <span className="text-rose-400">Lost</span></>
          ) : (
            <>{winnerAlpha ? teamLabel("ALPHA") : teamLabel("BETA")} <span className="text-emerald-400">Wins</span></>
          )}
        </h1>
        <p className="mt-2 text-slate-400">
          {myRow?.result === "DQ" ? "You were disqualified for integrity violations." : match.is_draw ? "Both sides finished with equal results." : `Winner: ${match.winner_team === "ALPHA" ? teamLabel("ALPHA") : teamLabel("BETA")}`}
        </p>
        {match.finalized_at && <p className="mt-1 text-xs text-slate-500">Finalized {new Date(match.finalized_at).toLocaleString()}</p>}
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {(["ALPHA", "BETA"] as const).map((team) => (
          <section key={team} className={cn("glass-panel rounded-2xl p-5", (match.winner_team === team && !match.is_draw) ? "ring-1 ring-amber-500/40" : "")}>
            <h2 className={cn("mb-4 flex items-center gap-2 font-semibold", team === "ALPHA" ? "text-cyan-300" : "text-rose-300")}>
              <Trophy size={17} /> {teamLabel(team)}
              {match.winner_team === team && !match.is_draw && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300">WINNER</span>}
            </h2>
            <div className="space-y-3">
              {players.filter((p) => p.team === team).map((p) => {
                return (
                  <div key={p.user_id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3">
                    <div>
                      <div className="font-medium text-white">{p.profile?.username ?? "Player"}{p.user_id === me ? " (you)" : ""}</div>
                      <div className="text-xs text-slate-500">{p.solved_count} solved · {formatDurationMs(p.penalty_ms)} effective time</div>
                    </div>
                    <div className="text-right">
                      <div className={cn("text-sm font-bold", Number(p.rating_delta) >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {p.rating_delta != null ? `${Number(p.rating_delta) > 0 ? "+" : ""}${p.rating_delta}` : "—"}
                      </div>
                      <div className="text-xs text-slate-500">{p.rating_before} → {p.rating_after ?? "—"}</div>
                    </div>
                  </div>
                );
              })}
              {players.filter((p) => p.team === team).length === 0 && <p className="text-sm text-slate-500">No players.</p>}
            </div>
          </section>
        ))}
      </div>

      <section className="glass-panel mt-6 rounded-2xl p-6">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white"><Target size={17} className="text-amber-400" /> Problem breakdown</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2 pr-4">Problem</th>
                <th className="py-2 pr-4">Difficulty</th>
                <th className="py-2 pr-4">Alpha</th>
                <th className="py-2 pr-4">Beta</th>
                <th className="py-2">Solved by</th>
              </tr>
            </thead>
            <tbody>
              {problems.map((p) => {
                const a = problemResults.find((r) => r.problem_id === p.id && r.team === "ALPHA");
                const b = problemResults.find((r) => r.problem_id === p.id && r.team === "BETA");
                const solver = problemResults.find((r) => r.problem_id === p.id && r.solved_at)?.solved_by_user_id;
                const solverName = players.find((p2) => p2.user_id === solver)?.profile?.username ?? "—";
                return (
                  <tr key={p.id} className="border-b border-slate-800/50 last:border-0">
                    <td className="py-3 pr-4 text-white">{p.title}</td>
                    <td className="py-3 pr-4"><DifficultyBadge difficulty={p.difficulty} /></td>
                    <td className="py-3 pr-4">{a?.solved_at ? <span className="text-emerald-400">✓ {formatDurationMs(a.penalty_ms)}</span> : <span className="text-slate-600">—</span>}</td>
                    <td className="py-3 pr-4">{b?.solved_at ? <span className="text-emerald-400">✓ {formatDurationMs(b.penalty_ms)}</span> : <span className="text-slate-600">—</span>}</td>
                    <td className="py-3 text-slate-300">{solverName}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass-panel mt-6 rounded-2xl p-6">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white"><ShieldAlert size={17} className="text-rose-400" /> Integrity status</h2>
        {violations.length === 0 ? (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-300">No integrity violations were recorded in this match. Clean battle.</div>
        ) : (
          <div className="space-y-2">
            {violations.map((v) => {
              const user = players.find((p) => p.user_id === v.user_id);
              return (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-300">{v.event_type.replaceAll("_", " ")}</span>
                    <span className="text-slate-300">{user?.profile?.username ?? "Player"}</span>
                    <span className="text-xs text-slate-500">strike #{v.strike_number}</span>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-slate-500"><Clock size={12} /> {new Date(v.created_at).toLocaleTimeString()}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function DifficultyBadge({ difficulty }: { difficulty: string }) {
  return (
    <span className={cn("rounded px-2 py-0.5 text-[10px] font-bold", difficulty === "EASY" ? "bg-emerald-500/15 text-emerald-400" : difficulty === "MEDIUM" ? "bg-amber-500/15 text-amber-400" : "bg-rose-500/15 text-rose-400")}>
      {difficulty}
    </span>
  );
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-slate-400">Loading results...</div>}>
      <ResultsInner />
    </Suspense>
  );
}
