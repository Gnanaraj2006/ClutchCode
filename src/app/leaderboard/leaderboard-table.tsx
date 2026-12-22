"use client";

import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import Link from "next/link";
import { ArrowUpRight, Crown, Flame, TrendingUp } from "lucide-react";
import { getRankTier, tierColor, type Profile } from "@/lib/types";
import { Avatar, Skeleton } from "@/components/ui";
import { cn } from "@/lib/utils";

export function LeaderboardTable() {
  const configured = isSupabaseConfigured();
  const [mode, setMode] = useState<"1v1" | "2v2">("1v1");
  const [rows, setRows] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(configured);
  const [me, setMe] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, [configured]);

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    let cancelled = false;
    const ratingField = mode === "1v1" ? "rating_1v1" : "rating_2v2";
    supabase
      .from("profiles")
      .select("*")
      .order(ratingField, { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (!cancelled) {
          setRows((data as Profile[]) ?? []);
          setLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, [mode, configured]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-line bg-surface p-1">
          {(["1v1", "2v2"] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setLoading(true); setMode(m); }}
              className={cn(
                "mono rounded-md px-5 py-2 text-xs font-semibold transition-colors",
                mode === m ? "bg-accent text-accent-ink" : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              {m}
            </button>
          ))}
        </div>
        <span className="mono flex items-center gap-2 text-[10px] uppercase tracking-wider text-faint">
          <TrendingUp size={13} className="text-accent" /> Sorted by {mode} rating
        </span>
      </div>

      {loading ? (
        <div className="panel space-y-2 p-5">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
        </div>
      ) : (
        <div className="panel animate-fade overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-line bg-surface-2 text-[10px] uppercase tracking-[0.16em] text-faint">
                <tr>
                  <th className="px-5 py-3 font-medium">#</th>
                  <th className="px-5 py-3 font-medium">Player</th>
                  <th className="px-5 py-3 font-medium">Tier</th>
                  <th className="px-5 py-3 text-right font-medium">Rating</th>
                  <th className="hidden px-5 py-3 text-right font-medium md:table-cell">Record</th>
                  <th className="hidden px-5 py-3 text-right font-medium md:table-cell">Streak</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {rows.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-muted">No players yet. Be the first to compete.</td></tr>
                ) : rows.map((p, i) => {
                  const rating = mode === "1v1" ? p.rating_1v1 : p.rating_2v2;
                  const wins = mode === "1v1" ? p.wins_1v1 : p.wins_2v2;
                  const losses = mode === "1v1" ? p.losses_1v1 : p.losses_2v2;
                  const draws = mode === "1v1" ? p.draws_1v1 : p.draws_2v2;
                  const tier = getRankTier(rating);
                  const rank = i + 1;
                  const rankTone = rank === 1 ? "text-signal" : rank === 2 ? "text-[#c8d2dd]" : rank === 3 ? "text-[#c98b5e]" : "text-faint";
                  return (
                    <tr key={p.id} className={cn("group transition-colors hover:bg-surface-2/60", p.id === me && "bg-accent/[0.04]")}>
                      <td className="px-5 py-3">
                        <span className={cn("mono flex items-center gap-1 text-sm font-semibold", rankTone)}>
                          {rank === 1 ? <Crown size={13} /> : null}
                          {String(rank).padStart(2, "0")}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/profile/${p.username}`} className="flex items-center gap-2.5 text-ink transition-colors group-hover:text-accent">
                          <Avatar name={p.username} src={p.avatar_url} size={30} />
                          <span className="font-medium">{p.username}</span>
                          {p.id === me && <span className="mono rounded border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[9px] text-accent">YOU</span>}
                        </Link>
                      </td>
                      <td className={cn("px-5 py-3 text-xs font-medium", tierColor(tier))}>{tier}</td>
                      <td className="mono px-5 py-3 text-right font-semibold text-ink">{rating}</td>
                      <td className="mono hidden px-5 py-3 text-right text-xs text-muted md:table-cell">{wins}W / {losses}L / {draws}D</td>
                      <td className="mono hidden px-5 py-3 text-right text-xs text-muted md:table-cell">
                        <span className="inline-flex items-center gap-1"><Flame size={11} className="text-signal" /> {p.win_streak}</span>
                      </td>
                      <td className="pr-4 text-right">
                        <ArrowUpRight size={14} className="text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
