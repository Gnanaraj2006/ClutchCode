import Link from "next/link";
import { Swords, Users, Timer, Shield, Trophy, Zap, Code2, ChevronRight } from "lucide-react";

export default function Home() {
  return (
    <main className="arena-bg">
      <section className="mx-auto flex max-w-7xl flex-col items-center px-4 pb-16 pt-20 text-center md:pt-28">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
          <Zap size={13} />
          Real-time 1v1 and 2v2 DSA battles
        </div>
        <h1 className="max-w-4xl text-5xl font-black tracking-tight text-white md:text-7xl">
          Code fast. <span className="text-amber-400 text-glow">Win faster.</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
          DSA Arena is a real-time competitive coding platform. Challenge friends in 1v1 or 2v2
          sprints, solve LeetCode-style problems under pressure, and climb the Elo leaderboard.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/lobby"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-base font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Swords size={18} />
            Enter Arena
          </Link>
          <Link
            href="/leaderboard"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/60 px-6 py-3 text-base font-semibold text-white hover:bg-slate-800"
          >
            <Trophy size={18} className="text-amber-400" />
            View Leaderboard
          </Link>
        </div>

        <div className="mt-14 grid w-full max-w-4xl grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: "Battle Modes", value: "1v1 & 2v2" },
            { label: "Sprint Formats", value: "15 / 30 / 45m" },
            { label: "Problem Bank", value: "400+ DSA" },
            { label: "Rating System", value: "Elo Ranked" },
          ].map((s) => (
            <div key={s.label} className="glass-panel rounded-xl px-4 py-4">
              <div className="text-xl font-bold text-white">{s.value}</div>
              <div className="mt-1 text-xs text-slate-400">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="mb-8 text-center">
          <h2 className="text-3xl font-bold text-white">Built for real competition</h2>
          <p className="mt-2 text-slate-400">Everything you need for fair, fast, and fun DSA battles.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Feature icon={<Swords className="text-amber-400" />} title="Real-time Battles" desc="Live room updates, ready checks, and in-match score sync powered by Supabase Realtime." />
          <Feature icon={<Users className="text-cyan-400" />} title="1v1 and 2v2 Modes" desc="Duel solo or team up. Team rating uses average Elo for balanced matchmaking." />
          <Feature icon={<Timer className="text-emerald-400" />} title="Sprint Formats" desc="Jump into 15, 30, or 45 minute sprints with random curated problems." />
          <Feature icon={<Code2 className="text-violet-400" />} title="Monaco + Judge0" desc="VS Code-like editor with server-side judging for Java, C++, and Python." />
          <Feature icon={<Shield className="text-rose-400" />} title="Anti-cheat Guard" desc="Fullscreen enforcement, tab-switch detection, and strike-based auto forfeit." />
          <Feature icon={<Trophy className="text-amber-400" />} title="Elo & Leaderboards" desc="Separate 1v1/2v2 ratings, rank tiers, match history, and rating progression charts." />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 pb-20">
        <div className="glass-panel flex flex-col items-start justify-between gap-6 rounded-2xl p-8 md:flex-row md:items-center">
          <div>
            <h3 className="text-2xl font-bold text-white">Ready to climb the ladder?</h3>
            <p className="mt-2 text-slate-400">Create a room, invite a friend, and start your first sprint.</p>
          </div>
          <Link
            href="/auth/login"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-semibold text-slate-950 hover:bg-amber-400"
          >
            Create your account <ChevronRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}

function Feature({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="glass-panel rounded-xl p-5">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 ring-1 ring-slate-700">
        {icon}
      </div>
      <h3 className="font-semibold text-white">{title}</h3>
      <p className="mt-1.5 text-sm leading-6 text-slate-400">{desc}</p>
    </div>
  );
}
