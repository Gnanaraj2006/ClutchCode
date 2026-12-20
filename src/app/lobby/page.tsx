"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Swords, Users, Clock, ListFilter, Sparkles } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { MODE_CONFIG, type DifficultyMode, type JudgeMode, type RoomMode } from "@/lib/types";
import { cn } from "@/lib/utils";

const TOPIC_OPTIONS = ["Arrays", "Two Pointers", "Sliding Window", "Stack", "Binary Search", "Dynamic Programming", "Graphs", "Trees", "Hash Map", "Heap", "String", "Matrix"];

export default function LobbyPage() {
  const router = useRouter();
  const [mode, setMode] = useState<RoomMode>("SPRINT_15");
  const [teamMode, setTeamMode] = useState(false);
  const [judgeMode, setJudgeMode] = useState<JudgeMode>("JUDGE0");
  const [difficulty, setDifficulty] = useState<DifficultyMode>("MIXED");
  const [duration, setDuration] = useState(15);
  const [problemCount, setProblemCount] = useState(1);
  const [topics, setTopics] = useState<string[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function api(path: string, body: unknown) {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function handleCreate() {
    setError("");
    setLoading(true);
    try {
      const data = await api("/api/rooms/create", {
        mode,
        isTeamMode: teamMode,
        judgeMode,
        difficultyMode: difficulty,
        durationMinutes: mode === "CUSTOM" ? duration : undefined,
        problemCount: mode === "CUSTOM" ? problemCount : undefined,
        topics,
      });
      router.push(`/room/${data.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create room");
      setLoading(false);
    }
  }

  async function handleJoin() {
    setError("");
    setLoading(true);
    try {
      const data = await api("/api/rooms/join", { code: joinCode });
      router.push(`/room/${data.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join room");
      setLoading(false);
    }
  }

  if (!isSupabaseConfigured()) {
    return <main className="mx-auto max-w-2xl px-4 py-20 text-center text-slate-400">Configure Supabase in <code className="rounded bg-slate-800 px-1">.env.local</code> to use the lobby.</main>;
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold text-white">Battle Lobby</h1>
        <p className="mt-2 text-slate-400">Choose your mode, create a room, and invite a friend.</p>
      </div>

      {error && <div className="mb-5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="glass-panel rounded-2xl p-6 lg:col-span-2">
          <h2 className="mb-5 flex items-center gap-2 text-lg font-semibold text-white"><Swords size={18} className="text-amber-400" /> Create a battle room</h2>

          <div className="mb-6">
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">Sprint mode</label>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(MODE_CONFIG) as RoomMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={cn(
                    "rounded-xl border px-3 py-4 text-left transition",
                    mode === m ? "border-amber-500 bg-amber-500/10" : "border-slate-700 bg-slate-900/60 hover:border-slate-600",
                  )}
                >
                  <div className={cn("text-sm font-semibold", mode === m ? "text-amber-300" : "text-white")}>{MODE_CONFIG[m].label}</div>
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500"><Clock size={11} /> {MODE_CONFIG[m].durationMinutes}m · {MODE_CONFIG[m].problemCount} problem{MODE_CONFIG[m].problemCount > 1 ? "s" : ""}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="mb-6">
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">Judging mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setJudgeMode("JUDGE0")}
                className={cn("rounded-lg border px-4 py-3 text-left text-sm", judgeMode === "JUDGE0" ? "border-cyan-500 bg-cyan-500/10 text-cyan-300" : "border-slate-700 bg-slate-900 text-slate-300")}
              >
                Arena judge
                <span className="mt-1 block text-[11px] text-slate-500">Monaco + hidden tests</span>
              </button>
              <button
                onClick={() => setJudgeMode("LEETCODE")}
                className={cn("rounded-lg border px-4 py-3 text-left text-sm", judgeMode === "LEETCODE" ? "border-amber-500 bg-amber-500/10 text-amber-300" : "border-slate-700 bg-slate-900 text-slate-300")}
              >
                LeetCode links
                <span className="mt-1 block text-[11px] text-slate-500">Solve on LeetCode, verify here</span>
              </button>
            </div>
          </div>

          <div className="mb-6 grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">Battle format</label>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setTeamMode(false)} className={cn("rounded-lg border px-4 py-3 text-sm", !teamMode ? "border-cyan-500 bg-cyan-500/10 text-cyan-300" : "border-slate-700 bg-slate-900 text-slate-300")}>1v1 Solo</button>
                <button onClick={() => setTeamMode(true)} className={cn("flex items-center justify-center gap-1.5 rounded-lg border px-4 py-3 text-sm", teamMode ? "border-cyan-500 bg-cyan-500/10 text-cyan-300" : "border-slate-700 bg-slate-900 text-slate-300")}><Users size={14} /> 2v2 Team</button>
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">Difficulty</label>
              <div className="grid grid-cols-2 gap-2">
                {(["MIXED", "EASY", "MEDIUM", "HARD"] as DifficultyMode[]).map((d) => (
                  <button key={d} onClick={() => setDifficulty(d)} className={cn("rounded-lg border px-4 py-3 text-sm", difficulty === d ? "border-amber-500 bg-amber-500/10 text-amber-300" : "border-slate-700 bg-slate-900 text-slate-300")}>{d}</button>
                ))}
              </div>
            </div>
          </div>

          {mode === "CUSTOM" && (
            <div className="mb-6 grid grid-cols-2 gap-5">
              <label className="block">
                <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">Duration (minutes)</span>
                <input type="number" min={5} max={120} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none focus:border-amber-500" />
              </label>
              <label className="block">
                <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">Problem count</span>
                <input type="number" min={1} max={5} value={problemCount} onChange={(e) => setProblemCount(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none focus:border-amber-500" />
              </label>
            </div>
          )}

          <div className="mb-6">
            <label className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400"><ListFilter size={13} /> Topics (optional)</label>
            <div className="flex flex-wrap gap-2">
              {TOPIC_OPTIONS.map((t) => (
                <button
                  key={t}
                  onClick={() => setTopics((prev) => prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t])}
                  className={cn("rounded-full border px-3 py-1.5 text-xs", topics.includes(t) ? "border-amber-500 bg-amber-500/10 text-amber-300" : "border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200")}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <button onClick={handleCreate} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50">
            <Sparkles size={17} /> {loading ? "Creating..." : "Create room & get invite link"}
          </button>
        </section>

        <section className="glass-panel h-fit rounded-2xl p-6">
          <h2 className="mb-2 text-lg font-semibold text-white">Have a room code?</h2>
          <p className="mb-5 text-sm text-slate-400">Enter the 6-character code shared by your opponent.</p>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">Room code</label>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            placeholder="ABC123"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-center font-mono text-xl tracking-[0.3em] text-white uppercase outline-none focus:border-amber-500"
          />
          <button onClick={handleJoin} disabled={loading || joinCode.length !== 6} className="mt-4 w-full rounded-lg border border-slate-600 bg-slate-800 px-5 py-3 font-medium text-white hover:bg-slate-700 disabled:opacity-50">
            Join room
          </button>
        </section>
      </div>
    </main>
  );
}
