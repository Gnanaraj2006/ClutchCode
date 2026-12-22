"use client";

import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import Link from "next/link";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Trophy, Target, Flame, Zap, Code2, User, Clock, ArrowUpRight, ChevronRight } from "lucide-react";
import { getRankTier, tierColor, type Profile, type RatingHistoryPoint } from "@/lib/types";
import { formatDurationMs } from "@/lib/utils";
import { Avatar, StatTile, Skeleton, EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils";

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
  const [chartMode, setChartMode] = useState<"ALL" | "1v1" | "2v2">("ALL");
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
        supabase.from("match_players").select("match_id, result, rating_delta, solved_count, penalty_ms, team, matches!inner(status, mode, is_team_mode, started_at, created_at, problem_ids)").eq("user_id", p.id).limit(50),
      ]);
      if (!cancelled) {
        setHistory((h.data as RatingHistoryPoint[]) ?? []);
        const sortedMatches = ((m.data as unknown as Array<MatchRow & { matches: (NonNullable<MatchRow["matches"]> & { created_at?: string | null }) | null }>) ?? [])
          .slice()
          .sort((a, b) => {
            const ta = new Date(a.matches?.started_at ?? a.matches?.created_at ?? 0).getTime();
            const tb = new Date(b.matches?.started_at ?? b.matches?.created_at ?? 0).getTime();
            return tb - ta;
          });
        setMatches(sortedMatches);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [username, configured]);

  if (loading) return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-5 py-10 sm:px-8">
      <Skeleton className="h-44 w-full" />
      <div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
    </main>
  );
  if (notFound || !profile) return (
    <main className="mx-auto max-w-2xl flex-1 px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold text-ink">Player not found</h1>
      <p className="mt-2 text-sm text-muted">No profile exists for &quot;{username}&quot;.</p>
      <Link href="/leaderboard" className="btn btn-secondary mt-5">Back to leaderboard <ChevronRight size={14} /></Link>
    </main>
  );

  const tier1 = getRankTier(profile.rating_1v1);
  const tier2 = getRankTier(profile.rating_2v2);
  const filteredHistory = chartMode === "ALL" ? history : history.filter((h) => h.mode === chartMode);
  const chartData = filteredHistory.map((h) => ({
    date: new Date(h.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    rating: h.rating_after,
    mode: h.mode,
  }));
  const chartColor = chartMode === "1v1" ? "#c7f544" : chartMode === "2v2" ? "#69d8c4" : "#f5a623";

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-10 sm:px-8">
      <section className="panel panel-raised animate-enter overflow-hidden">
        <div className="h-24 bg-[radial-gradient(ellipse_at_top_left,rgba(199,245,68,0.14),transparent_65%)] border-b border-line-soft" />
        <div className="flex flex-col gap-6 p-6 sm:-mt-10 sm:flex-row sm:items-end sm:p-7">
          <Avatar name={profile.username} src={profile.avatar_url} size={80} className="rounded-xl shadow-lg" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow mb-1.5">Player profile / @{profile.username}</p>
            <h1 className="text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">{profile.display_name || profile.username}</h1>
            {profile.bio && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{profile.bio}</p>}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-faint">
              {profile.github_handle && <span className="flex items-center gap-1.5"><Code2 size={12} /> {profile.github_handle}</span>}
              {profile.leetcode_handle && <span className="flex items-center gap-1.5"><Code2 size={12} /> LeetCode: {profile.leetcode_handle}</span>}
              {profile.codeforces_handle && <span className="flex items-center gap-1.5"><User size={12} /> CF: {profile.codeforces_handle}</span>}
              <span className="flex items-center gap-1.5"><Clock size={12} /> Joined {new Date(profile.created_at).toLocaleDateString()}</span>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {[
              { label: "1V1", rating: profile.rating_1v1, tier: tier1 },
              { label: "2V2", rating: profile.rating_2v2, tier: tier2 },
            ].map((r) => (
              <div key={r.label} className="min-w-[104px] rounded-lg border border-line bg-surface-2 px-4 py-3 text-center">
                <div className={cn("mono text-[10px] font-semibold uppercase tracking-wider", tierColor(r.tier))}>{r.tier}</div>
                <div className="mono mt-1 text-2xl font-semibold tracking-tight text-ink">{r.rating}</div>
                <div className="eyebrow mt-0.5">{r.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Total wins" value={String(profile.wins_1v1 + profile.wins_2v2)} sub={`${profile.matches_played_1v1 + profile.matches_played_2v2} matches`} icon={<Trophy className="text-accent" />} tone="accent" />
        <StatTile label="Win streak" value={String(profile.win_streak)} sub={`Best ${profile.best_streak}`} icon={<Flame className="text-negative" />} />
        <StatTile label="Solved" value={String(profile.total_problems_solved)} sub="problems" icon={<Target className="text-positive" />} />
        <StatTile label="Fastest solve" value={formatDurationMs(profile.fastest_solve_ms)} sub="personal best" icon={<Zap className="text-alpha" />} />
      </section>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="panel p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-ink">Rating history</h2>
            <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5">
              {(["ALL", "1v1", "2v2"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setChartMode(m)}
                  className={cn("mono rounded px-2.5 py-1 text-[10px] font-semibold transition-colors", chartMode === m ? "bg-accent text-accent-ink" : "text-faint hover:text-ink")}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          {chartData.length === 0 ? (
            <EmptyState title="No rated matches in this view." hint="Play a match to start the graph." />
          ) : (
            <ResponsiveContainer width="100%" height={244}>
              <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#1a1f26" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#606a76", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#606a76", fontSize: 10 }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
                <Tooltip
                  contentStyle={{ background: "#111419", border: "1px solid #252a32", borderRadius: 8, fontSize: 11 }}
                  labelStyle={{ color: "#98a2af" }}
                  itemStyle={{ color: chartColor }}
                />
                <Line type="monotone" dataKey="rating" stroke={chartColor} strokeWidth={2} dot={{ r: 2.5, fill: chartColor, strokeWidth: 0 }} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </section>

        <section className="panel p-5 sm:p-6">
          <h2 className="mb-4 text-sm font-semibold text-ink">Match history</h2>
          {matches.length === 0 ? (
            <EmptyState title="No matches yet." hint="Step into the arena to build a record." />
          ) : (
            <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
              {matches.map((m) => {
                const won = m.result === "WIN";
                const lost = m.result === "LOSS" || m.result === "DQ";
                const delta = m.rating_delta != null ? Number(m.rating_delta) : null;
                return (
                  <Link key={m.match_id} href={`/results/${m.match_id}`} className="group flex items-center justify-between gap-3 rounded-lg border border-line-soft bg-surface-2/40 px-3 py-2.5 transition-colors hover:border-line hover:bg-surface-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm text-ink">{m.matches?.mode?.replace("SPRINT_", "Sprint ") ?? "Match"} <span className="mono text-[10px] text-faint">· {m.matches?.is_team_mode ? "2V2" : "1V1"}</span></div>
                      <div className="mono mt-1 text-[10px] text-faint">{m.matches?.started_at ? new Date(m.matches.started_at).toLocaleDateString() : "—"} · {m.solved_count} solved</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={cn("mono text-xs font-semibold", won ? "text-positive" : lost ? "text-negative" : "text-muted")}>{m.result ?? "—"}</span>
                      <span className={cn("mono text-[10px]", delta != null && delta >= 0 ? "text-positive" : "text-negative")}>{delta != null ? `${delta > 0 ? "+" : ""}${delta}` : "—"}</span>
                      <ArrowUpRight size={12} className="text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
