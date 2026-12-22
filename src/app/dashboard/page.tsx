import Link from "next/link";
import { Swords, Trophy, Users, Target, Flame, Settings2, ArrowUpRight, ArrowRight } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getRankTier } from "@/lib/types";
import { PageHeader, SectionTitle, StatTile, EmptyState } from "@/components/ui";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="mx-auto flex max-w-4xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">Sign in to see your dashboard</h1>
        <p className="mt-3 text-sm text-muted">Track your rating, stats, and recent battles.</p>
        <Link href="/auth/login?next=/dashboard" className="btn btn-primary mt-6">Sign in <ArrowRight size={15} /></Link>
      </main>
    );
  }

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const { data: rawHistory } = await supabase
    .from("match_players")
    .select("match_id, result, rating_delta, team, matches!inner(status, mode, started_at, created_at, is_team_mode, problem_ids)")
    .eq("user_id", user.id)
    .limit(30);

  const history = (rawHistory ?? [])
    .slice()
    .sort((a, b) => {
      const ma = a.matches as unknown as { started_at: string | null; created_at: string | null } | null;
      const mb = b.matches as unknown as { started_at: string | null; created_at: string | null } | null;
      const ta = new Date(ma?.started_at ?? ma?.created_at ?? 0).getTime();
      const tb = new Date(mb?.started_at ?? mb?.created_at ?? 0).getTime();
      return tb - ta;
    })
    .slice(0, 5);

  const p = profile as Record<string, number | string | null> | null;
  const username = typeof p?.username === "string" ? p.username : null;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-16 pt-10 sm:px-8">
      <PageHeader
        eyebrow="Control room / overview"
        title={
          <>
            Welcome back{p?.display_name ? <span className="text-muted">, {String(p.display_name)}</span> : null}
          </>
        }
        description="Your rating, form, and most recent battles at a glance."
        actions={
          <Link href="/lobby" className="btn btn-primary">
            <Swords size={16} /> Find a battle <ArrowUpRight size={14} />
          </Link>
        }
      />

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="1v1 rating" value={String(p?.rating_1v1 ?? 1200)} sub={getRankTier(Number(p?.rating_1v1 ?? 1200))} icon={<Trophy className="text-accent" />} tone="accent" />
        <StatTile label="2v2 rating" value={String(p?.rating_2v2 ?? 1200)} sub={getRankTier(Number(p?.rating_2v2 ?? 1200))} icon={<Users className="text-alpha" />} />
        <StatTile label="Win streak" value={String(p?.win_streak ?? 0)} sub={`Best ${p?.best_streak ?? 0}`} icon={<Flame className="text-negative" />} />
        <StatTile label="Problems solved" value={String(p?.total_problems_solved ?? 0)} sub={`${Number(p?.matches_played_1v1 ?? 0) + Number(p?.matches_played_2v2 ?? 0)} matches played`} icon={<Target className="text-positive" />} />
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-3">
        <section className="panel p-5 sm:p-6 lg:col-span-2">
          <SectionTitle
            index="01"
            title="Recent matches"
            action={username ? { href: `/profile/${username}`, label: "Full history" } : undefined}
          />
          {!history || history.length === 0 ? (
            <EmptyState title="No matches yet." hint="Head to the lobby to start your first battle." />
          ) : (
            <div className="divide-y divide-line-soft overflow-hidden rounded-lg border border-line-soft">
              {history.map((h) => {
                const m = h.matches as unknown as { status: string; mode: string; started_at: string | null; is_team_mode: boolean } | null;
                const delta = h.rating_delta != null ? Number(h.rating_delta) : null;
                const won = h.result === "WIN";
                const lost = h.result === "LOSS" || h.result === "DQ";
                return (
                  <Link key={h.match_id} href={`/results/${h.match_id}`} className="group flex items-center justify-between gap-4 bg-surface-2/40 px-4 py-3 transition-colors hover:bg-surface-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`mono flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold ${won ? "border-positive/25 bg-positive/10 text-positive" : lost ? "border-negative/25 bg-negative/10 text-negative" : "border-line text-muted"}`}>
                        {h.result?.slice(0, 1) ?? "—"}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-ink">{m?.mode?.replace("SPRINT_", "Sprint ") ?? "Match"}</div>
                        <div className="mono mt-0.5 text-[10px] text-faint">{m?.is_team_mode ? "2V2" : "1V1"} · {m?.started_at ? new Date(m.started_at).toLocaleString() : "—"}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-4">
                      <span className={`mono text-xs font-semibold ${won ? "text-positive" : lost ? "text-negative" : "text-muted"}`}>{h.result ?? "—"}</span>
                      <span className={`mono w-10 text-right text-xs ${delta != null && delta >= 0 ? "text-positive" : "text-negative"}`}>{delta != null ? (delta > 0 ? `+${delta}` : String(delta)) : "—"}</span>
                      <ArrowUpRight size={14} className="text-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel p-5 sm:p-6">
          <SectionTitle index="02" title="Quick actions" />
          <div className="space-y-2">
            {[
              { href: "/leaderboard", label: "View leaderboard", hint: "Season rankings", icon: <Trophy size={14} /> },
              ...(username ? [{ href: `/profile/${username}`, label: "My public profile", hint: "Stats & rating graph", icon: <Target size={14} /> }] : []),
              { href: "/settings", label: "Profile & handles", hint: "Language, LeetCode, GitHub", icon: <Settings2 size={14} /> },
              { href: "/lobby", label: "Create a room", hint: "Invite a competitor", icon: <Swords size={14} /> },
            ].map((action) => (
              <Link key={action.href} href={action.href} className="group flex items-center gap-3 rounded-lg border border-line-soft bg-surface-2/50 px-3 py-3 transition-colors hover:border-line hover:bg-surface-2">
                <span className="text-muted transition-colors group-hover:text-accent">{action.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink">{action.label}</span>
                  <span className="mono block text-[10px] text-faint">{action.hint}</span>
                </span>
                <ArrowUpRight size={13} className="text-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

function SetupNotice() {
  return (
    <main className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold text-ink">Supabase is not configured</h1>
      <p className="mt-3 text-sm text-muted">
        Copy <code className="mono rounded border border-line bg-surface-2 px-1.5 py-0.5 text-accent">.env.example</code> to{" "}
        <code className="mono rounded border border-line bg-surface-2 px-1.5 py-0.5 text-accent">.env.local</code> and add your project URL and anon key.
      </p>
    </main>
  );
}
