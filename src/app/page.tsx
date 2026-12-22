import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  Clock3,
  Code2,
  Crosshair,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { BrandMark } from "@/components/brand";

export default function Home() {
  return (
    <main className="arena-grid relative isolate overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />

      <section className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-16 pt-16 sm:px-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-14 lg:pb-24 lg:pt-20">
        <div className="animate-enter">
          <div className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-line bg-surface/80 px-3 py-1.5">
            <span className="live-dot" />
            <span className="eyebrow" style={{ fontSize: 9 }}>Real-time battle engine / online</span>
          </div>

          <h1 className="max-w-2xl text-[clamp(2.8rem,6.2vw,5.1rem)] font-semibold leading-[0.94] tracking-[-0.06em] text-ink">
            Solve the problem.
            <br />
            <span className="text-accent-glow">Beat the clock.</span>
          </h1>

          <p className="mt-6 max-w-xl text-[15px] leading-7 text-muted sm:text-base">
            1v1 and 2v2 coding battles with live points, LeetCode-verified solves, and Elo on the line.
            Pick a sprint, share a room code, and find out who solves under pressure.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/lobby" className="btn btn-primary px-5 py-3">
              <Swords size={16} /> Enter the arena <ArrowRight size={15} />
            </Link>
            <Link href="/leaderboard" className="btn btn-secondary px-5 py-3">
              <Trophy size={15} className="text-signal" /> View leaderboard
            </Link>
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-soft pt-5">
            {["15 / 30 / 45 MIN SPRINTS", "JAVA · C++ · PYTHON", "FAIR BY DEFAULT"].map((item) => (
              <span key={item} className="eyebrow">{item}</span>
            ))}
          </div>
        </div>

        <BattlePreview />
      </section>

      <div className="relative border-y border-line-soft bg-surface/40">
        <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-line-soft px-5 sm:px-8 lg:grid-cols-4">
          {[
            { label: "Formats", value: "1v1 / 2v2" },
            { label: "Sprints", value: "15 — 45m" },
            { label: "Problems", value: "400+" },
            { label: "Rating", value: "ELO" },
          ].map((s, i) => (
            <div key={s.label} className="animate-enter px-2 py-6 sm:px-6" style={{ animationDelay: `${i * 60}ms` }}>
              <div className="eyebrow">{s.label}</div>
              <div className="mono mt-2 text-lg font-semibold tracking-tight text-ink sm:text-xl">{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-3">01 / The match protocol</p>
            <h2 className="max-w-xl text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
              One room. One clock. One winner.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-6 text-muted">
            No queues, no waiting for a server to spin up. The room is the arena.
          </p>
        </div>

        <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-3">
          {[
            {
              n: "01",
              title: "Configure the room",
              text: "Choose solo or team, sprint length, difficulty, and topics. Share the six-character code.",
              icon: <CircleDot size={16} />,
            },
            {
              n: "02",
              title: "Lock in & start",
              text: "Everyone readies up. Problems are selected server-side and the clock starts from the database.",
              icon: <Zap size={16} />,
            },
            {
              n: "03",
              title: "Solve, submit, climb",
              text: "Run code in the editor or verify a LeetCode solve. Scores sync live and Elo settles at the end.",
              icon: <Trophy size={16} />,
            },
          ].map((step, i) => (
            <div key={step.n} className="animate-enter bg-surface p-6 sm:p-7" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="flex items-center justify-between">
                <span className="mono text-xs text-accent">{step.n}</span>
                <span className="text-faint">{step.icon}</span>
              </div>
              <h3 className="mt-8 text-base font-semibold tracking-tight text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line-soft bg-surface/30">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div className="animate-enter">
            <p className="eyebrow mb-3">02 / Choose your fight</p>
            <h2 className="text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
              Duel for the ladder.
              <br />
              Or bring a teammate.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-muted">
              Both formats use the same server authority: hidden tests stay hidden, timers come from the
              database, and results are finalized in one place.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ModeCard
              icon={<Swords size={17} className="text-accent" />}
              tag="1V1"
              title="Solo duel"
              text="Head-to-head. Your rating, your solves, your clock."
              visual={<SoloVisual />}
            />
            <ModeCard
              icon={<Users size={17} className="text-signal" />}
              tag="2V2"
              title="Team battle"
              text="Pair up, split problems, share the team score."
              visual={<TeamVisual />}
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <p className="eyebrow mb-3">03 / Built for fair play</p>
            <h2 className="text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
              Pressure is the point.
              <br />
              Shortcuts aren&apos;t.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-muted">
              The arena enforces the rules so competitors never have to negotiate them mid-match.
            </p>
          </div>

          <div className="divide-y divide-line-soft border-y border-line-soft">
            {[
              {
                icon: <Code2 size={16} />,
                title: "LeetCode-verified judging",
                text: "Solve on LeetCode, then verify the accepted submission inside our arena. Points are awarded from the match window.",
              },
              {
                icon: <ShieldCheck size={16} />,
                title: "Fair-play flags",
                text: "Focus loss is flagged after the first warning. Later flags cost 10 points and hand 10 to the opponent.",
              },
              {
                icon: <Clock3 size={16} />,
                title: "Server-authoritative time",
                text: "The clock is derived from started_at and ends_at in the database — refresh cannot reset it.",
              },
              {
                icon: <Crosshair size={16} />,
                title: "Elo that means something",
                text: "Separate 1v1 and 2v2 ratings, K-factor calibration for new players, and a history you can inspect.",
              },
            ].map((item, i) => (
              <div key={item.title} className="animate-enter flex gap-4 py-5" style={{ animationDelay: `${i * 50}ms` }}>
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-accent">
                  {item.icon}
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                  <p className="mt-1 max-w-xl text-sm leading-6 text-muted">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8 lg:pb-28">
        <div className="panel panel-raised overflow-hidden">
          <div className="grid gap-8 p-7 sm:p-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <p className="eyebrow mb-3">The ladder</p>
              <h2 className="text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
                Every solve moves the needle.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-muted">
                Five tiers, two boards. Your rating history is recorded after every rated match.
              </p>
              <Link href="/leaderboard" className="btn btn-ghost mt-6 px-0">
                Open the leaderboard <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="space-y-3">
              {[
                { name: "Pupil", range: "1200+", width: "28%", color: "bg-positive" },
                { name: "Specialist", range: "1400+", width: "46%", color: "bg-alpha" },
                { name: "Expert", range: "1600+", width: "66%", color: "bg-[#a78bfa]" },
                { name: "Master", range: "1900+", width: "88%", color: "bg-signal" },
              ].map((tier) => (
                <div key={tier.name} className="flex items-center gap-4">
                  <span className="mono w-24 shrink-0 text-[11px] text-muted">{tier.name}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                    <span className={`block h-full rounded-full ${tier.color}`} style={{ width: tier.width }} />
                  </span>
                  <span className="mono w-12 text-right text-[11px] text-faint">{tier.range}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-line-soft">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8">
          <div className="flex items-center gap-3">
            <BrandMark size={26} />
            <span className="eyebrow">ClutchCode / competitive programming arena</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/lobby" className="text-xs text-muted transition-colors hover:text-accent">Lobby</Link>
            <Link href="/leaderboard" className="text-xs text-muted transition-colors hover:text-accent">Rankings</Link>
            <Link href="/auth/login" className="text-xs text-muted transition-colors hover:text-accent">Sign in</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}

function ModeCard({
  icon,
  tag,
  title,
  text,
  visual,
}: {
  icon: React.ReactNode;
  tag: string;
  title: string;
  text: string;
  visual: React.ReactNode;
}) {
  return (
    <div className="panel animate-enter p-5 transition-colors hover:border-[#35404b]">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold text-ink">{icon}{title}</span>
        <span className="mono rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">{tag}</span>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted">{text}</p>
      <div className="mt-6">{visual}</div>
    </div>
  );
}

function SoloVisual() {
  return (
    <div className="flex items-center gap-2">
      <span className="mono flex h-9 w-9 items-center justify-center rounded-md border border-accent/35 bg-accent/10 text-xs text-accent">A1</span>
      <span className="mono flex-1 text-center text-[10px] text-faint">VS</span>
      <span className="mono flex h-9 w-9 items-center justify-center rounded-md border border-beta/30 bg-beta/10 text-xs text-beta">B1</span>
    </div>
  );
}

function TeamVisual() {
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
      <div className="grid gap-1">
        <span className="mono h-4 w-4 rounded border border-accent/35 bg-accent/10" />
        <span className="mono h-4 w-4 rounded border border-accent/35 bg-accent/10" />
      </div>
      <span className="mono text-center text-[10px] text-faint">VS</span>
      <div className="grid gap-1">
        <span className="mono h-4 w-4 rounded border border-beta/30 bg-beta/10" />
        <span className="mono h-4 w-4 rounded border border-beta/30 bg-beta/10" />
      </div>
    </div>
  );
}

function BattlePreview() {
  return (
    <div className="animate-enter delay-2">
      <div className="panel panel-raised overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line-soft bg-surface-2 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-2.5">
            <span className="live-dot" />
            <span className="mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">Sprint 15 · 1v1</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="mono text-[10px] text-faint">SCORE</span>
            <span className="mono text-xs font-semibold text-accent">2</span>
            <span className="mono text-[10px] text-faint">—</span>
            <span className="mono text-xs font-semibold text-beta">1</span>
            <span className="mono rounded border border-signal/30 bg-signal/10 px-2 py-1 text-xs font-semibold text-signal">07:42</span>
          </div>
        </div>

        <div className="grid min-h-[310px] grid-cols-1 sm:grid-cols-[42%_58%]">
          <div className="hidden border-r border-line-soft p-4 sm:block">
            <div className="flex gap-1.5">
              <span className="mono rounded bg-accent px-2 py-1 text-[10px] font-semibold text-accent-ink">P1 ✓</span>
              <span className="mono rounded border border-line px-2 py-1 text-[10px] text-muted">P2</span>
            </div>
            <div className="mt-5 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Longest Substring</span>
            </div>
            <span className="mono mt-2 inline-block rounded border border-signal/25 bg-signal/10 px-1.5 py-0.5 text-[9px] text-signal">MEDIUM</span>
            <p className="mt-4 text-[11px] leading-5 text-muted">
              Given a string <code className="text-accent">s</code>, find the length of the longest substring
              without repeating characters.
            </p>
            <div className="mt-5 rounded-md border border-line-soft bg-canvas p-2.5">
              <div className="eyebrow" style={{ fontSize: 8 }}>Sample 01</div>
              <div className="mono mt-2 text-[10px] leading-4 text-alpha">in: &quot;abcabcbb&quot;</div>
              <div className="mono text-[10px] leading-4 text-positive">out: 3</div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col bg-[#0a0c0f]">
            <div className="flex items-center justify-between border-b border-line-soft px-3 py-2">
              <span className="mono text-[10px] text-muted">solution.py</span>
              <span className="mono text-[9px] text-faint">PYTHON 3</span>
            </div>
            <div className="mono flex-1 overflow-hidden px-3 py-3 text-[10px] leading-5 sm:text-[11px]">
              <CodeLine n="1"><span className="text-[#a78bfa]">def</span> <span className="text-ink">length_of_longest_substring</span><span className="text-muted">(s):</span></CodeLine>
              <CodeLine n="2"><span className="text-muted">    last = {}</span></CodeLine>
              <CodeLine n="3"><span className="text-muted">    start = best = </span><span className="text-signal">0</span></CodeLine>
              <CodeLine n="4">&nbsp;</CodeLine>
              <CodeLine n="5"><span className="text-[#a78bfa]">for</span> <span className="text-muted">i, ch </span><span className="text-[#a78bfa]">in</span><span className="text-muted"> enumerate(s):</span></CodeLine>
              <CodeLine n="6"><span className="text-muted">        start = </span><span className="text-ink">max</span><span className="text-muted">(start, last.get(ch, -1) + 1)</span></CodeLine>
              <CodeLine n="7"><span className="text-muted">        last[ch] = i</span></CodeLine>
              <CodeLine n="8"><span className="text-muted">        best = </span><span className="text-ink">max</span><span className="text-muted">(best, i - start + 1)</span></CodeLine>
              <CodeLine n="9"><span className="text-accent caret">&nbsp;</span></CodeLine>
            </div>
            <div className="flex items-center justify-between border-t border-line-soft bg-surface px-3 py-2.5">
              <span className="flex items-center gap-2 text-[10px] font-semibold text-positive">
                <CheckCircle2 size={12} /> ACCEPTED · 42 MS
              </span>
              <span className="mono text-[9px] text-faint">18/18 CASES</span>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between px-1">
        <span className="eyebrow">Live scoring · hidden tests · protected clock</span>
        <span className="eyebrow hidden sm:block">MOCK PREVIEW</span>
      </div>
    </div>
  );
}

function CodeLine({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="w-4 shrink-0 select-none text-right text-[#3b444f]">{n}</span>
      <span className="truncate">{children}</span>
    </div>
  );
}
