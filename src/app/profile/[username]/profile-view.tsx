"use client";

import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import Link from "next/link";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Trophy, Target, Flame, Zap, Code2, User, Clock } from "lucide-react";
import { getRankTier, tierColor, type Profile, type RatingHistoryPoint } from "@/lib/types";
import { formatDurationMs } from "@/lib/utils";

interface MatchRow {
  match_id: string;
  result: string | null;
  rating_delta: number | null;
  solved_count: number;
  penalty_ms: number;
  team: string;
  matches: { status: string; mode: string; is_team_mode: boolean; started_at: string | null; problem_ids: string[] } | null;
}

export function ProfileView({ username }: { username: string }) {
  const configured = isSupabaseConfigured();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [history, setHistory] = useState<RatingHistoryPoint[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(configured);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    let cancelled = false;
    (async () => {
      const { data: p } = await supabase.from("profiles").select("*").eq("username", username).maybeSingle();
      if (cancelled) return;
      if (!p) { setNotFound(true); setLoading(false); return; }
      setProfile(p as Profile);
      const [h, m] = await Promise.all([
        supabase.from("rating_history").select("*").eq("user_id", p.id).order("created_at", { ascending: true }).limit(100),
        supabase.from("match_players").select("match_id, result, rating_delta, solved_count, penalty_ms, team, matches!inner(status, mode, is_team_mode, started_at, problem_ids)").eq("user_id", p.id).limit(30),
      ]);
      if (!cancelled) {
        setHistory((h.data as RatingHistoryPoint[]) ?? []);
        setMatches((m.data as unknown as MatchRow[]) ?? []);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [username, configured]);

  if (loading) return <main className="mx-auto max-w-6xl px-4 py-10 text-slate-400">Loading profile...</main>;
  if (notFound || !profile) return (
    <main className="mx-auto max-w-2xl px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-white">Player not found</h1>
      <p className="mt-2 text-slate-400">No profile exists for &quot;{username}&quot;.</p>
      <Link href="/leaderboard" className="mt-5 inline-block text-amber-400 hover:underline">Back to leaderboard</Link>
    </main>
  );

  const tier1 = getRankTier(profile.rating_1v1);
  const tier2 = getRankTier(profile.rating_2v2);
  const chartData = history.map((h) => ({
    date: new Date(h.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    rating: h.rating_after,
    mode: h.mode,
  }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <section className="glass-panel flex flex-col gap-6 rounded-2xl p-6 sm:flex-row sm:items-center">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-slate-700 text-3xl font-bold text-amber-300 ring-1 ring-slate-600">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatar_url} alt={profile.username} className="h-20 w-20 rounded-2xl object-cover" />
          ) : profile.username[0]?.toUpperCase()}
        </div>
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-white">{profile.display_name || profile.username}</h1>
          <p className="text-slate-400">@{profile.username}</p>
          {profile.bio && <p className="mt-3 max-w-2xl text-sm text-slate-300">{profile.bio}</p>}
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-400">
            {profile.github_handle && <span className="flex items-center gap-1"><Code2 size={13} /> {profile.github_handle}</span>}
            {profile.leetcode_handle && <span className="flex items-center gap-1"><Code2 size={13} /> LeetCode: {profile.leetcode_handle}</span>}
            {profile.codeforces_handle && <span className="flex items-center gap-1"><User size={13} /> CF: {profile.codeforces_handle}</span>}
            <span className="flex items-center gap-1"><Clock size={13} /> Joined {new Date(profile.created_at).toLocaleDateString()}</span>
          </div>
        </div>
        <div className="flex gap-3">
          <div className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-center">
            <div className={`text-sm font-semibold ${tierColor(tier1)}`}>{tier1}</div>
            <div className="text-2xl font-bold text-white">{profile.rating_1v1}</div>
            <div className="text-xs text-slate-500">1v1</div>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-center">
            <div className={`text-sm font-semibold ${tierColor(tier2)}`}>{tier2}</div>
            <div className="text-2xl font-bold text-white">{profile.rating_2v2}</div>
            <div className="text-xs text-slate-500">2v2</div>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Trophy className="text-amber-400" />} label="Total Wins" value={String(profile.wins_1v1 + profile.wins_2v2)} sub={`${profile.matches_played_1v1 + profile.matches_played_2v2} matches`} />
        <Stat icon={<Flame className="text-rose-400" />} label="Win Streak" value={String(profile.win_streak)} sub={`Best: ${profile.best_streak}`} />
        <Stat icon={<Target className="text-emerald-400" />} label="Solved" value={String(profile.total_problems_solved)} sub="problems" />
        <Stat icon={<Zap className="text-cyan-400" />} label="Fastest Solve" value={formatDurationMs(profile.fastest_solve_ms)} sub="time" />
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="glass-panel rounded-2xl p-6">
          <h2 className="mb-4 text-lg font-semibold text-white">Rating history</h2>
          {chartData.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No rated matches yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={chartData}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 11 }} domain={["auto", "auto"]} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }} labelStyle={{ color: "#94a3b8" }} />
                <Line type="monotone" dataKey="rating" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3, fill: "#f59e0b" }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </section>
        <section className="glass-panel rounded-2xl p-6">
          <h2 className="mb-4 text-lg font-semibold text-white">Match history</h2>
          {matches.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No matches yet.</p>
          ) : (
            <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
              {matches.map((m) => (
                <Link key={m.match_id} href={`/results/${m.match_id}`} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 hover:border-slate-700">
                  <div>
                    <div className="text-sm text-white">{m.matches?.mode?.replace("SPRINT_", "Sprint ") ?? "Match"} · {m.matches?.is_team_mode ? "2v2" : "1v1"}</div>
                    <div className="text-[11px] text-slate-500">{m.matches?.started_at ? new Date(m.matches.started_at).toLocaleDateString() : "—"} · {m.solved_count} solved</div>
                  </div>
                  <div className={`text-sm font-semibold ${m.result === "WIN" ? "text-emerald-400" : m.result === "LOSS" || m.result === "DQ" ? "text-rose-400" : "text-slate-400"}`}>
                    {m.result ?? "—"} {m.rating_delta != null ? <span className="text-xs">({m.rating_delta > 0 ? "+" : ""}{m.rating_delta})</span> : null}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="glass-panel rounded-xl p-4">
      <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">{label}{icon}</div>
      <div className="mt-2 text-2xl font-bold text-white">{value}</div>
      <div className="text-xs text-slate-500">{sub}</div>
    </div>
  );
}
