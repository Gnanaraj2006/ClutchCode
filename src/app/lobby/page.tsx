"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Swords, Users, Clock, ListFilter, Sparkles, ArrowRight, ArrowUpRight, Loader2, ShieldCheck, ExternalLink } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { MODE_CONFIG, type DifficultyMode, type RoomMode } from "@/lib/types";
import { cn, extractRoomCode } from "@/lib/utils";
import { PageHeader, SectionTitle } from "@/components/ui";

const TOPIC_OPTIONS = ["Arrays", "Two Pointers", "Sliding Window", "Stack", "Binary Search", "Dynamic Programming", "Graphs", "Trees", "Hash Map", "Heap", "String", "Matrix"];

export default function LobbyPage() {
  const router = useRouter();
  const [mode, setMode] = useState<RoomMode>("SPRINT_15");
  const [teamMode, setTeamMode] = useState(false);
  const [difficulty, setDifficulty] = useState<DifficultyMode>("MIXED");
  const [duration, setDuration] = useState(15);
  const [problemCount, setProblemCount] = useState(1);
  const [topics, setTopics] = useState<string[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  async function api(path: string, body: unknown) {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail ? `${data.error || "Request failed"} — ${data.detail}` : data.error || "Request failed");
    }
    return data;
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCreating(true);
    try {
      const data = await api("/api/rooms/create", {
        mode,
        isTeamMode: teamMode,
        judgeMode: "LEETCODE",
        difficultyMode: difficulty,
        durationMinutes: mode === "CUSTOM" ? duration : undefined,
        problemCount: mode === "CUSTOM" ? problemCount : undefined,
        topics,
      });
      router.push(`/room/${data.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create room");
      setCreating(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const code = extractRoomCode(joinCode);
    if (code.length !== 6) { setError("Enter a six-character room code or paste a full invite link."); return; }
    setJoinCode(code);
    setError("");
    setJoining(true);
    try {
      const data = await api("/api/rooms/join", { code });
      router.push(`/room/${data.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join room");
      setJoining(false);
    }
  }

  if (!isSupabaseConfigured()) {
    return <main className="mx-auto max-w-2xl flex-1 px-4 py-20 text-center text-sm text-muted">Configure Supabase in <code className="mono rounded border border-line bg-surface-2 px-1.5 py-0.5 text-accent">.env.local</code> to use the lobby.</main>;
  }

  const config = MODE_CONFIG[mode];
  const durationLabel = mode === "CUSTOM" ? duration : config.durationMinutes;
  const problemsLabel = mode === "CUSTOM" ? problemCount : config.problemCount;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-16 pt-10 sm:px-8">
      <PageHeader
        eyebrow="Lobby / new match"
        title="Set the terms."
        description="Configure the sprint, share the room code, and wait for your opponent to ready up."
        actions={
          <span className="hidden items-center gap-2 rounded-md border border-line bg-surface-2 px-3 py-2 text-[11px] text-muted md:inline-flex">
            <ShieldCheck size={14} className="text-accent" /> Server-authoritative match
          </span>
        }
      />

      {error && (
        <div className="animate-fade mt-6 rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-[#ff9a9f]">{error}</div>
      )}

      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={handleCreate} className="panel p-5 sm:p-7">
          <div className="space-y-8">
            <section>
              <SectionTitle index="01" title="Sprint format" />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(MODE_CONFIG) as RoomMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mode === m}
                    data-active={mode === m}
                    onClick={() => setMode(m)}
                    className="toggle-card px-3 py-4"
                  >
                    <span className="block text-sm font-semibold">{MODE_CONFIG[m].label}</span>
                    <span className="mono mt-1.5 flex items-center gap-1 text-[10px] text-faint">
                      <Clock size={11} /> {MODE_CONFIG[m].durationMinutes}m · {MODE_CONFIG[m].problemCount}P
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <SectionTitle index="02" title="Battle rules" />
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <span className="label">Format</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" aria-pressed={!teamMode} data-active={!teamMode} onClick={() => setTeamMode(false)} className="toggle-card px-3 py-3 text-sm font-medium">1v1 Solo</button>
                    <button type="button" aria-pressed={teamMode} data-active={teamMode} onClick={() => setTeamMode(true)} className="toggle-card flex items-center justify-center gap-1.5 px-3 py-3 text-sm font-medium"><Users size={14} /> 2v2 Team</button>
                  </div>
                </div>
                <div>
                  <span className="label">Difficulty</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(["MIXED", "EASY", "MEDIUM", "HARD"] as DifficultyMode[]).map((d) => (
                      <button key={d} type="button" aria-pressed={difficulty === d} data-active={difficulty === d} onClick={() => setDifficulty(d)} className="toggle-card px-3 py-3 text-xs font-semibold tracking-wide">{d}</button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section>
              <SectionTitle index="03" title="Judging" />
              <div className="rounded-xl border border-accent/25 bg-accent/[0.04] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
                      <ExternalLink size={15} />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">LeetCode judging</span>
                        <span className="mono rounded border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[9px] text-accent">ALWAYS ON</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-5 text-muted">
                        We assign the problem and run the clock. You solve on LeetCode, then verify your accepted submission here for points.
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight size={15} className="text-faint" />
                </div>
                <p className="mono mt-4 border-t border-accent/15 pt-3 text-[10px] text-faint">
                  Tab switches are logged for transparency · no DQ when solving on LeetCode
                </p>
              </div>
            </section>

            {mode === "CUSTOM" && (
              <section className="animate-enter">
                <SectionTitle index="04" title="Custom parameters" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="label">Duration (minutes)</span>
                    <input type="number" min={5} max={120} value={duration} onChange={(e) => setDuration(Math.min(120, Math.max(5, Number(e.target.value) || 5)))} className="field mono" />
                  </label>
                  <label className="block">
                    <span className="label">Problem count</span>
                    <input type="number" min={1} max={5} value={problemCount} onChange={(e) => setProblemCount(Math.min(5, Math.max(1, Number(e.target.value) || 1)))} className="field mono" />
                  </label>
                </div>
              </section>
            )}

            <section>
              <SectionTitle index={mode === "CUSTOM" ? "05" : "04"} title="Topics" />
              <div className="flex flex-wrap gap-2">
                {TOPIC_OPTIONS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={topics.includes(t)}
                    onClick={() => setTopics((prev) => prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t])}
                    className={cn("chip", topics.includes(t) && "chip-active")}
                  >
                    {topics.includes(t) ? "✓" : "+"} {t}
                  </button>
                ))}
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-faint"><ListFilter size={12} /> Leave empty for a mixed problem set.</p>
            </section>
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-4 border-t border-line-soft pt-6">
            <button type="submit" disabled={creating} className="btn btn-primary px-5 py-3">
              {creating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {creating ? "Creating room..." : "Create room"}
            </button>
            <span className="mono text-[10px] text-faint">You&apos;ll get an invite link after creation.</span>
          </div>
        </form>

        <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <section className="panel p-5">
            <p className="eyebrow mb-4">Match sheet</p>
            <dl className="space-y-3 text-sm">
              {[
                ["Format", teamMode ? "2v2 Team" : "1v1 Solo"],
                ["Clock", `${durationLabel} minutes`],
                ["Problems", String(problemsLabel)],
                ["Difficulty", difficulty],
                ["Judging", "LeetCode verify"],
                ["Topics", topics.length ? `${topics.length} selected` : "Any"],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-faint">{label}</dt>
                  <dd className="mono text-right text-xs text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <form onSubmit={handleJoin} className="panel p-5">
            <h2 className="text-sm font-semibold text-ink">Join with a code</h2>
            <p className="mt-1.5 text-xs leading-5 text-muted">Paste an invite link or enter a six-character code.</p>
            <label className="label mt-5">Room code or invite link</label>
            <input
              value={joinCode}
              onChange={(e) => {
                const raw = e.target.value;
                setJoinCode(raw.length > 6 && /[/:?\s]/.test(raw) ? raw : extractRoomCode(raw));
              }}
              onPaste={(e) => {
                e.preventDefault();
                setJoinCode(extractRoomCode(e.clipboardData.getData("text")));
              }}
              placeholder="ABC123"
              aria-label="Room code or invite link"
              className="field mono text-center text-xl uppercase tracking-[0.3em]"
            />
            <button type="submit" disabled={joining || joinCode.length !== 6} className="btn btn-secondary mt-3 w-full">
              {joining ? <Loader2 size={14} className="animate-spin" /> : <Swords size={14} />}
              {joining ? "Joining..." : "Join room"} <ArrowRight size={14} />
            </button>
          </form>
        </aside>
      </div>
    </main>
  );
}
