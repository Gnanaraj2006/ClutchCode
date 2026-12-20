import Link from "next/link";
import { Swords, Trophy, Clock, Target, Flame, Settings2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getRankTier } from "@/lib/types";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="mx-auto flex max-w-4xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <h1 className="text-3xl font-bold text-white">Sign in to see your dashboard</h1>
        <p className="mt-3 text-slate-400">Track your rating, stats, and recent battles.</p>
        <Link href="/auth/login?next=/dashboard" className="mt-6 rounded-md bg-amber-500 px-5 py-2.5 font-medium text-slate-950 hover:bg-amber-400">Sign in</Link>
      </main>
    );
  }

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const { data: history } = await supabase
    .from("match_players")
    .select("match_id, result, rating_delta, team, matches!inner(status, mode, started_at, is_team_mode, problem_ids)")
    .eq("user_id", user.id)
    .order("match_id", { ascending: false } as never)
    .limit(5);

  const p = profile as Record<string, number | string | null> | null;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">
            Welcome back{p?.display_name ? `, ${p.display_name}` : ""}
          </h1>
          <p className="mt-1 text-slate-400">Your arena at a glance.</p>
        </div>
        <Link href="/lobby" className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 font-semibold text-slate-950 hover:bg-amber-400">
          <Swords size={17} /> Find a battle
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<Trophy className="text-amber-400" />} label="1v1 Rating" value={String(p?.rating_1v1 ?? 1200)} sub={getRankTier(Number(p?.rating_1v1 ?? 1200))} />
        <StatCard icon={<Trophy className="text-cyan-400" />} label="2v2 Rating" value={String(p?.rating_2v2 ?? 1200)} sub={getRankTier(Number(p?.rating_2v2 ?? 1200))} />
        <StatCard icon={<Flame className="text-rose-400" />} label="Win Streak" value={String(p?.win_streak ?? 0)} sub={`Best: ${p?.best_streak ?? 0}`} />
        <StatCard icon={<Target className="text-emerald-400" />} label="Problems Solved" value={String(p?.total_problems_solved ?? 0)} sub={`Matches: ${Number(p?.matches_played_1v1 ?? 0) + Number(p?.matches_played_2v2 ?? 0)}`} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className="glass-panel rounded-2xl p-6 lg:col-span-2">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white"><Clock size={17} className="text-amber-400" /> Recent matches</h2>
          {!history || history.length === 0 ? (
            <p className="text-sm text-slate-400">No matches yet. Head to the lobby to start your first battle.</p>
          ) : (
            <div className="space-y-2">
              {history.map((h) => {
                const m = h.matches as unknown as { status: string; mode: string; started_at: string | null; is_team_mode: boolean } | null;
                return (
                  <Link key={h.match_id} href={`/results/${h.match_id}`} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3 hover:border-slate-700">
                    <div>
                      <div className="text-sm font-medium text-white">{m?.mode?.replace("SPRINT_", "Sprint ") ?? "Match"}</div>
                      <div className="text-xs text-slate-500">{m?.is_team_mode ? "2v2" : "1v1"} · {m?.started_at ? new Date(m.started_at).toLocaleString() : "—"}</div>
                    </div>
                    <div className="text-right">
                      <div className={`text-sm font-semibold ${h.result === "WIN" ? "text-emerald-400" : h.result === "LOSS" || h.result === "DQ" ? "text-rose-400" : "text-slate-300"}`}>{h.result ?? "—"}</div>
                      <div className={`text-xs ${Number(h.rating_delta) >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{h.rating_delta != null ? (Number(h.rating_delta) > 0 ? `+${h.rating_delta}` : h.rating_delta) : "—"}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
        <section className="glass-panel rounded-2xl p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white"><Settings2 size={17} className="text-cyan-400" /> Quick actions</h2>
          <div className="space-y-2">
            <Link href="/leaderboard" className="block rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3 text-sm text-slate-200 hover:border-slate-700">View leaderboard</Link>
            {p?.username ? <Link href={`/profile/${p.username}`} className="block rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3 text-sm text-slate-200 hover:border-slate-700">My public profile</Link> : null}
            <Link href="/settings" className="block rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3 text-sm text-slate-200 hover:border-slate-700">Edit profile &amp; LeetCode handle</Link>
            <Link href="/lobby" className="block rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 hover:bg-amber-500/20">Create a room</Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="glass-panel rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</span>
        {icon}
      </div>
      <div className="mt-3 text-3xl font-bold text-white">{value}</div>
      <div className="mt-1 text-xs text-slate-400">{sub}</div>
    </div>
  );
}

function SetupNotice() {
  return (
    <main className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-white">Supabase is not configured</h1>
      <p className="mt-3 text-slate-400">Copy <code className="rounded bg-slate-800 px-1">.env.example</code> to <code className="rounded bg-slate-800 px-1">.env.local</code> and add your Supabase project URL and anon key to enable the dashboard.</p>
    </main>
  );
}
