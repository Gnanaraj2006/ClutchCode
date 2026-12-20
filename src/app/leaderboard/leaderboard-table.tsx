"use client";

import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import Link from "next/link";
import { getRankTier, tierColor, type Profile } from "@/lib/types";

export function LeaderboardTable() {
  const configured = isSupabaseConfigured();
  const [mode, setMode] = useState<"1v1" | "2v2">("1v1");
  const [rows, setRows] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(configured);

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

  if (loading) return <div className="text-slate-400">Loading...</div>;

  return (
    <div>
      <div className="mb-5 inline-flex rounded-lg border border-slate-800 bg-slate-900 p-1">
        {(["1v1", "2v2"] as const).map((m) => (
          <button
            key={m}
            onClick={() => { setLoading(true); setMode(m); }}
            className={`rounded-md px-5 py-2 text-sm font-medium transition ${
              mode === m ? "bg-amber-500 text-slate-950" : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="glass-panel overflow-hidden rounded-xl">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-900/80 text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-5 py-3">#</th>
              <th className="px-5 py-3">Player</th>
              <th className="px-5 py-3">Tier</th>
              <th className="px-5 py-3 text-right">Rating</th>
              <th className="hidden px-5 py-3 text-right md:table-cell">Record</th>
              <th className="hidden px-5 py-3 text-right md:table-cell">Streak</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-500">No players yet. Be the first to compete!</td></tr>
            ) : rows.map((p, i) => {
              const rating = mode === "1v1" ? p.rating_1v1 : p.rating_2v2;
              const wins = mode === "1v1" ? p.wins_1v1 : p.wins_2v2;
              const losses = mode === "1v1" ? p.losses_1v1 : p.losses_2v2;
              const draws = mode === "1v1" ? p.draws_1v1 : p.draws_2v2;
              const tier = getRankTier(rating);
              return (
                <tr key={p.id} className="border-b border-slate-800/60 last:border-0 hover:bg-slate-800/40">
                  <td className="px-5 py-3 font-mono text-slate-500">{i + 1}</td>
                  <td className="px-5 py-3">
                    <Link href={`/profile/${p.username}`} className="flex items-center gap-2 text-white hover:text-amber-300">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-700 text-xs text-amber-300">
                        {p.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" />
                        ) : p.username[0]?.toUpperCase()}
                      </span>
                      {p.username}
                    </Link>
                  </td>
                  <td className={`px-5 py-3 font-medium ${tierColor(tier)}`}>{tier}</td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-white">{rating}</td>
                  <td className="hidden px-5 py-3 text-right text-slate-400 md:table-cell">{wins}W / {losses}L / {draws}D</td>
                  <td className="hidden px-5 py-3 text-right text-slate-400 md:table-cell">{p.win_streak}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
