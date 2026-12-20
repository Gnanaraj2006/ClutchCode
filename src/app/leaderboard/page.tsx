import { Suspense } from "react";
import { LeaderboardTable } from "./leaderboard-table";
import { Trophy } from "lucide-react";

export default function LeaderboardPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <div className="mb-8 flex items-center gap-3">
        <Trophy size={28} className="text-amber-400" />
        <div>
          <h1 className="text-3xl font-bold text-white">Leaderboard</h1>
          <p className="text-slate-400">Top competitors in DSA Arena.</p>
        </div>
      </div>
      <Suspense fallback={<div className="text-slate-400">Loading leaderboard...</div>}>
        <LeaderboardTable />
      </Suspense>
    </main>
  );
}
