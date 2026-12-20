"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import ReactMarkdown from "react-markdown";
import {
  Timer, Swords, Shield, Flag, Play, Send, ChevronDown, ChevronUp, RotateCcw,
  Type, Loader2, CheckCircle2, XCircle, Clock3, Wifi, WifiOff, ExternalLink, RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { ContestIntegrityGuard } from "@/components/contest-integrity-guard";
import { cn, formatMs, formatDurationMs } from "@/lib/utils";
import type { Language, Match, MatchPlayer, MatchProblemResult, Problem, SampleTestCase, Submission } from "@/lib/types";

const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-500">Loading editor...</div>,
});

function BattleInner() {
  const params = useParams<{ matchId: string }>();
  const matchId = params.matchId;
  const router = useRouter();

  const [match, setMatch] = useState<Match | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [players, setPlayers] = useState<MatchPlayer[]>([]);
  const [problemResults, setProblemResults] = useState<MatchProblemResult[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [leetcodeHandle, setLeetcodeHandle] = useState<string | null>(null);
  const [activeProblem, setActiveProblem] = useState(0);
  const [language, setLanguage] = useState<Language>("python");
  const [code, setCode] = useState<Record<string, string>>({});
  const [fontSize, setFontSize] = useState(13);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [consoleTab, setConsoleTab] = useState<"output" | "custom">("output");
  const [customInput, setCustomInput] = useState("");
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runResult, setRunResult] = useState<Record<string, unknown> | null>(null);
  const [submitResult, setSubmitResult] = useState<Record<string, unknown> | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<Record<string, unknown> | null>(null);
  const finalizedRef = useRef(false);
  const languageRef = useRef<Language>("python");
  const profileLoadedRef = useRef(false);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push(`/auth/login?next=/battle/${matchId}`); return; }
    setMe(user.id);

    const { data: m } = await supabase.from("matches").select("*").eq("id", matchId).maybeSingle();
    if (!m) { setError("Match not found"); return; }
    const mt = m as Match;
    setMatch(mt);
    if (mt.status === "FINALIZED") { router.replace(`/results/${matchId}`); return; }

    const { data: p } = await supabase.from("profiles").select("preferred_language, leetcode_handle").eq("id", user.id).maybeSingle();
    if (!profileLoadedRef.current) {
      const preferred = (p?.preferred_language as Language | undefined) ?? "python";
      languageRef.current = preferred;
      setLanguage(preferred);
      setLeetcodeHandle((p?.leetcode_handle as string | null) ?? null);
      profileLoadedRef.current = true;
    }

    const [probRes, playerRes, resultRes, subRes] = await Promise.all([
      supabase.from("problems").select("*").in("id", mt.problem_ids),
      supabase.from("match_players").select("*, profiles!match_players_user_id_fkey(username, avatar_url)").eq("match_id", matchId),
      supabase.from("match_problem_results").select("*").eq("match_id", matchId),
      supabase.from("submissions").select("*").eq("match_id", matchId).order("created_at", { ascending: false }).limit(50),
    ]);
    const probs = (probRes.data as Problem[]) ?? [];
    // Preserve match problem order
    const ordered = mt.problem_ids.map((id) => probs.find((p) => p.id === id)).filter(Boolean) as Problem[];
    setProblems(ordered);
    setPlayers((playerRes.data as MatchPlayer[]) ?? []);
    setProblemResults((resultRes.data as MatchProblemResult[]) ?? []);
    setSubmissions((subRes.data as Submission[]) ?? []);

    const initialCode: Record<string, string> = {};
    for (const pr of ordered) initialCode[pr.id] = pr.starter_code?.[languageRef.current] ?? "";
    setCode(initialCode);
  }, [matchId, router]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Realtime: subscribe to match, problem results, players, submissions
  useEffect(() => {
    if (!isSupabaseConfigured() || !match) return;
    const supabase = createClient();
    const channel = supabase.channel(`battle:${matchId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "matches", filter: `id=eq.${matchId}` }, (payload) => {
        const m = payload.new as Match;
        setMatch(m);
        if (m.status === "FINALIZED") router.replace(`/results/${matchId}`);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "match_problem_results", filter: `match_id=eq.${matchId}` }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const row = payload.new as MatchProblemResult;
        setProblemResults((prev) => {
          const idx = prev.findIndex((x) => x.id === row.id);
          if (idx >= 0) { const next = [...prev]; next[idx] = row; return next; }
          return [...prev, row];
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "match_players", filter: `match_id=eq.${matchId}` }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const row = payload.new as MatchPlayer;
        setPlayers((prev) => {
          const idx = prev.findIndex((x) => x.user_id === row.user_id);
          if (idx >= 0) { const next = [...prev]; next[idx] = row; return next; }
          return [...prev, row];
        });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "submissions", filter: `match_id=eq.${matchId}` }, (payload) => {
        setSubmissions((prev) => [payload.new as Submission, ...prev].slice(0, 50));
      })
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    return () => { supabase.removeChannel(channel); };
  }, [match, matchId, router]);

  const finalize = useCallback(async (reason: "time_up" | "all_solved" | "manual") => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    setFinalizing(true);
    try {
      const res = await fetch("/api/matches/finalize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId, reason }) });
      if (res.ok) router.replace(`/results/${matchId}`);
      else { finalizedRef.current = false; setFinalizing(false); }
    } catch { finalizedRef.current = false; setFinalizing(false); }
  }, [matchId, router]);

  // Timer expiry: server timestamps drive this. Any client can trigger finalize; server is authoritative.
  useEffect(() => {
    if (!match?.ends_at || match.status !== "ACTIVE") return;
    if (now >= new Date(match.ends_at).getTime()) {
      queueMicrotask(() => { void finalize("time_up"); });
    }
  }, [now, match, finalize]);

  const remainingMs = match?.ends_at ? Math.max(0, new Date(match.ends_at).getTime() - now) : 0;
  const underTwoMinutes = remainingMs < 2 * 60_000;

  const myTeam = players.find((p) => p.user_id === me)?.team ?? "ALPHA";
  const opponentTeam = myTeam === "ALPHA" ? "BETA" : "ALPHA";

  const score = useMemo(() => {
    const count = (team: string) => problemResults.filter((r) => r.team === team && r.solved_at).length;
    const penalty = (team: string) => problemResults.filter((r) => r.team === team && r.solved_at).reduce((sum, r) => sum + (r.penalty_ms ?? 0), 0);
    return { mine: count(myTeam), theirs: count(opponentTeam), penaltyMine: penalty(myTeam), penaltyTheirs: penalty(opponentTeam) };
  }, [problemResults, myTeam, opponentTeam]);

  async function handleRun() {
    const problem = problems[activeProblem];
    if (!problem || running) return;
    setRunning(true);
    setRunResult(null);
    setConsoleOpen(true);
    setConsoleTab("output");
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, problemId: problem.id, language, sourceCode: code[problem.id] ?? "", customInput: consoleTab === "custom" && customInput ? customInput : null }),
      });
      setRunResult(await res.json());
    } catch (err) {
      setRunResult({ error: err instanceof Error ? err.message : "Run failed" });
    } finally { setRunning(false); }
  }

  async function handleSubmit() {
    const problem = problems[activeProblem];
    if (!problem || submitting) return;
    setSubmitting(true);
    setSubmitResult(null);
    setConsoleOpen(true);
    setConsoleTab("output");
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, problemId: problem.id, language, sourceCode: code[problem.id] ?? "" }),
      });
      const data = await res.json();
      setSubmitResult(data);
      if (data.accepted) {
        // refresh results
        const supabase = createClient();
        const { data: pr } = await supabase.from("match_problem_results").select("*").eq("match_id", matchId);
        setProblemResults((pr as MatchProblemResult[]) ?? []);
      }
    } catch (err) {
      setSubmitResult({ error: err instanceof Error ? err.message : "Submit failed" });
    } finally { setSubmitting(false); }
  }

  async function handleVerify() {
    const problem = problems[activeProblem];
    if (!problem || verifying) return;
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await fetch("/api/matches/leetcode-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, problemId: problem.id }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      setVerifyResult({ ...data, _ok: res.ok });
      if (res.ok && data.accepted) {
        const supabase = createClient();
        const { data: pr } = await supabase.from("match_problem_results").select("*").eq("match_id", matchId);
        setProblemResults((pr as MatchProblemResult[]) ?? []);
      }
    } catch (err) {
      setVerifyResult({ _ok: false, error: err instanceof Error ? err.message : "Verification failed" });
    } finally { setVerifying(false); }
  }

  async function handleForfeit() {
    if (!confirm("Are you sure you want to forfeit this match? Your opponent will win.")) return;
    const res = await fetch("/api/matches/forfeit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId }) });
    if (res.ok) router.replace(`/results/${matchId}`);
  }

  function setLanguageForAll(lang: Language) {
    languageRef.current = lang;
    setLanguage(lang);
    setCode((prev) => {
      const next = { ...prev };
      for (const p of problems) next[p.id] = p.starter_code?.[lang] ?? "";
      return next;
    });
  }

  const problem = problems[activeProblem];
  if (error) return <main className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-2xl font-bold text-white">Battle unavailable</h1><p className="mt-2 text-rose-300">{error}</p></main>;
  if (!match || problems.length === 0) return <main className="mx-auto flex flex-1 items-center justify-center text-slate-400"><Loader2 className="mr-2 animate-spin" size={18} /> Loading arena...</main>;

  return (
    <ContestIntegrityGuard matchId={matchId} disabled={match.judge_mode === "LEETCODE"}>
      {({ strikes, remaining }) => (
        <div className="flex h-screen flex-col overflow-hidden bg-slate-950">
          {/* Top bar */}
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/80 px-3 md:px-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Swords size={17} className="text-amber-400" />
                <span className="hidden sm:inline">{match.mode.replace("SPRINT_", "Sprint ")}</span>
                <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400">{match.is_team_mode ? "2v2" : "1v1"}</span>
              </div>
              <div className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-lg font-bold tabular-nums", underTwoMinutes ? "bg-rose-500/15 text-rose-400" : "bg-slate-800 text-white")}>
                <Timer size={16} />
                {formatMs(remainingMs)}
              </div>
              <div className={cn("hidden items-center gap-1 text-xs sm:flex", connected ? "text-emerald-400" : "text-slate-500")}>
                {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
                {connected ? "Live" : "Connecting"}
              </div>
            </div>

            <div className="flex items-center gap-3 md:gap-5">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-xs text-slate-400">Score</span>
                <span className="font-bold text-cyan-400">{score.mine}</span>
                <span className="text-slate-600">—</span>
                <span className="font-bold text-rose-400">{score.theirs}</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-300">
                <Shield size={13} />
                <span className="font-semibold">{strikes}/3</span>
                <span className="hidden sm:inline">strikes · {remaining} left</span>
              </div>
              <button onClick={handleForfeit} className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20">
                <Flag size={13} /> <span className="hidden sm:inline">Forfeit</span>
              </button>
            </div>
          </header>

          {/* Split panes */}
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* Left: problem */}
            <section className="flex min-h-0 flex-col border-b border-slate-800 lg:w-[42%] lg:border-b-0 lg:border-r">
              <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800 bg-slate-900/50 px-2 py-1.5">
                {problems.map((p, i) => {
                  const solved = problemResults.some((r) => r.problem_id === p.id && r.team === myTeam && r.solved_at);
                  return (
                    <button key={p.id} onClick={() => setActiveProblem(i)} className={cn("flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium", activeProblem === i ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:bg-slate-800")}>
                      {solved && <CheckCircle2 size={12} className={activeProblem === i ? "text-slate-950" : "text-emerald-400"} />}
                      P{i + 1}
                    </button>
                  );
                })}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-white">{problem.title}</h1>
                  <span className={cn("rounded px-2 py-0.5 text-[10px] font-bold", problem.difficulty === "EASY" ? "bg-emerald-500/15 text-emerald-400" : problem.difficulty === "MEDIUM" ? "bg-amber-500/15 text-amber-400" : "bg-rose-500/15 text-rose-400")}>{problem.difficulty}</span>
                </div>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {problem.topics.map((t) => <span key={t} className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400">{t}</span>)}
                </div>
                <article className="prose-invert max-w-none text-sm leading-7 text-slate-300 [&_code]:rounded [&_code]:bg-slate-800 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-amber-300 [&_h1]:text-white [&_h2]:text-white [&_h3]:text-white [&_li]:text-slate-300 [&_p]:my-2">
                  <ReactMarkdown>{problem.statement_markdown}</ReactMarkdown>
                </article>

                {problem.constraints_markdown && (
                  <div className="mt-6 rounded-lg border border-slate-800 bg-slate-900/60 p-4">
                    <h2 className="mb-2 text-sm font-semibold text-white">Constraints</h2>
                    <div className="prose-invert text-xs leading-6 text-slate-400 [&_code]:text-amber-300">
                      <ReactMarkdown>{problem.constraints_markdown}</ReactMarkdown>
                    </div>
                  </div>
                )}

                <div className="mt-6">
                  <h2 className="mb-3 text-sm font-semibold text-white">Sample test cases</h2>
                  <SampleCases problemId={problem.id} />
                </div>
              </div>
            </section>

            {/* Right: editor + console */}
            <section className="flex min-h-0 flex-1 flex-col">
              {match.judge_mode === "LEETCODE" ? (
                <LeetCodePanel
                  problem={problem}
                  leetcodeHandle={leetcodeHandle}
                  verifying={verifying}
                  verifyResult={verifyResult}
                  onVerify={handleVerify}
                />
              ) : (
              <>
              <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/50 px-3 py-1.5">
                <div className="flex items-center gap-2">
                  <select value={language} onChange={(e) => setLanguageForAll(e.target.value as Language)} className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white outline-none">
                    <option value="python">Python</option>
                    <option value="cpp">C++</option>
                    <option value="java">Java</option>
                  </select>
                  <button onClick={() => setFontSize((f) => Math.min(22, f + 1))} className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white" title="Increase font size"><Type size={14} /></button>
                  <span className="text-xs text-slate-500">{fontSize}px</span>
                  <button onClick={() => setFontSize((f) => Math.max(10, f - 1))} className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white" title="Decrease font size">A−</button>
                  <button onClick={() => setCode((prev) => ({ ...prev, [problem.id]: problem.starter_code?.[language] ?? "" }))} className="flex items-center gap-1 rounded p-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white" title="Reset code"><RotateCcw size={13} /> Reset</button>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handleRun} disabled={running} className="flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50">
                    {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Run
                  </button>
                  <button onClick={handleSubmit} disabled={submitting} className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
                    {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Submit
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1">
                <MonacoEditor
                  height="100%"
                  language={language === "cpp" ? "cpp" : language}
                  theme="vs-dark"
                  value={code[problem.id] ?? ""}
                  onChange={(v) => setCode((prev) => ({ ...prev, [problem.id]: v ?? "" }))}
                  options={{
                    fontSize,
                    minimap: { enabled: false },
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                    tabSize: 4,
                    wordWrap: "on",
                    padding: { top: 12 },
                    fontFamily: "var(--font-geist-mono), monospace",
                  }}
                />
              </div>

              {/* Console */}
              <div className={cn("shrink-0 border-t border-slate-800 bg-slate-900/60", consoleOpen ? "h-52" : "h-10")}>
                <div className="flex h-10 items-center justify-between px-3">
                  <div className="flex items-center gap-3">
                    <button onClick={() => setConsoleOpen(!consoleOpen)} className="flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white">
                      Console {consoleOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                    </button>
                    {consoleOpen && (
                      <div className="flex gap-1">
                        <button onClick={() => setConsoleTab("output")} className={cn("rounded px-2 py-1 text-[11px]", consoleTab === "output" ? "bg-slate-700 text-white" : "text-slate-500 hover:text-slate-300")}>Output</button>
                        <button onClick={() => setConsoleTab("custom")} className={cn("rounded px-2 py-1 text-[11px]", consoleTab === "custom" ? "bg-slate-700 text-white" : "text-slate-500 hover:text-slate-300")}>Custom input</button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-slate-500">
                    <span>Alpha: {score.mine} solved</span>
                    <span>Beta: {score.theirs} solved</span>
                  </div>
                </div>
                {consoleOpen && (
                  <div className="h-[calc(100%-2.5rem)] overflow-y-auto px-3 pb-3 font-mono text-xs">
                    {consoleTab === "custom" ? (
                      <textarea
                        value={customInput}
                        onChange={(e) => setCustomInput(e.target.value)}
                        placeholder="Enter custom input (stdin)..."
                        className="h-full w-full resize-none rounded border border-slate-700 bg-slate-950 p-2 text-slate-200 outline-none focus:border-amber-500"
                      />
                    ) : (
                      <ConsoleOutput runResult={runResult} submitResult={submitResult} submissions={submissions} />
                    )}
                  </div>
                )}
              </div>
              </>
              )}
            </section>
          </div>

          {finalizing && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80">
              <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-6 py-4 text-white"><Loader2 className="animate-spin" size={18} /> Finalizing match...</div>
            </div>
          )}
        </div>
      )}
    </ContestIntegrityGuard>
  );
}

function LeetCodePanel({
  problem,
  leetcodeHandle,
  verifying,
  verifyResult,
  onVerify,
}: {
  problem: Problem;
  leetcodeHandle: string | null;
  verifying: boolean;
  verifyResult: Record<string, unknown> | null;
  onVerify: () => void;
}) {
  const url = problem.leetcode_url
    ?? (problem.leetcode_slug ? `https://leetcode.com/problems/${problem.leetcode_slug}/` : null);
  const ok = verifyResult?._ok === true;
  const failed = !!verifyResult && !ok;
  const submissionId = verifyResult?.submissionId ? String(verifyResult.submissionId) : null;

  return (
    <>
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/50 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white">LeetCode judging</span>
          <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">EXTERNAL</span>
        </div>
        {url && (
          <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700">
            Open problem <ExternalLink size={12} />
          </a>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <div>
            <h2 className="text-2xl font-bold text-white">{problem.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              This battle uses LeetCode for judging. Solve the problem on LeetCode, get an <strong className="text-emerald-300">Accepted</strong> submission during the match window, then verify here to score your team.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">How it works</div>
            <ol className="space-y-3 text-sm text-slate-300">
              <li><span className="mr-2 font-bold text-amber-400">1.</span> Open the problem on LeetCode and submit your solution.</li>
              <li><span className="mr-2 font-bold text-amber-400">2.</span> Return to DSA Arena and click <strong>Verify solve</strong>.</li>
              <li><span className="mr-2 font-bold text-amber-400">3.</span> We check your recent accepted submissions through LeetCode public data.</li>
            </ol>
          </div>

          <div className={cn("rounded-xl border p-5", leetcodeHandle ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5")}>
            <div className="text-xs uppercase tracking-wider text-slate-400">LeetCode username</div>
            <div className="mt-1 text-lg font-semibold text-white">{leetcodeHandle || "Not set"}</div>
            {!leetcodeHandle && (
              <p className="mt-2 text-sm text-amber-200">
                Add your LeetCode username in <Link href="/settings" className="font-semibold underline hover:text-amber-100">settings</Link> before verifying.
              </p>
            )}
          </div>

          <button
            onClick={onVerify}
            disabled={!leetcodeHandle || !url || verifying}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-semibold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {verifying ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            {verifying ? "Checking LeetCode..." : "Verify solve"}
          </button>

          {verifyResult && (
            <div className={cn("rounded-xl border p-5 text-sm", ok ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-100" : "border-rose-500/30 bg-rose-500/5 text-rose-100")}>
              <div className="flex items-center gap-2 font-semibold">
                {ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                {ok ? "Accepted submission verified" : "Verification failed"}
              </div>
              <p className="mt-2 leading-6 text-slate-300">
                {ok
                  ? verifyResult.alreadySolved
                    ? "Your team was already credited for this problem."
                    : `Solved at ${String(verifyResult.solvedAt ?? "")}. Your team has been credited.`
                  : String(verifyResult.error ?? "Please try again.")}
              </p>
              {submissionId && (
                <a
                  href={`https://leetcode.com/submissions/detail/${submissionId}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-amber-300 hover:text-amber-200"
                >
                  View submission <ExternalLink size={12} />
                </a>
              )}
            </div>
          )}

          {failed && (
            <p className="text-xs leading-5 text-slate-500">
              Verification uses LeetCode&apos;s public recent-accepted endpoint. If your submission is older than this match, private, or outside the recent list, it cannot be verified.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function SampleCases({ problemId }: { problemId: string }) {
  const [cases, setCases] = useState<SampleTestCase[]>([]);
  useEffect(() => {
    const supabase = createClient();
    supabase.from("test_cases").select("*").eq("problem_id", problemId).eq("is_hidden", false).order("ordinal").then(({ data }) => setCases((data as SampleTestCase[]) ?? []));
  }, [problemId]);
  return (
    <div className="space-y-3">
      {cases.map((c, i) => (
        <div key={c.id} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <div className="mb-1.5 text-xs font-semibold text-slate-400">Sample {i + 1}</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">Input</div>
              <pre className="whitespace-pre-wrap rounded bg-slate-950 p-2 font-mono text-xs text-cyan-300">{c.input || "(empty)"}</pre>
            </div>
            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">Output</div>
              <pre className="whitespace-pre-wrap rounded bg-slate-950 p-2 font-mono text-xs text-emerald-300">{c.expected_output || "(empty)"}</pre>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BattlePage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-slate-400">Loading arena...</div>}>
      <BattleInner />
    </Suspense>
  );
}

function ConsoleOutput({ runResult, submitResult, submissions }: { runResult: Record<string, unknown> | null; submitResult: Record<string, unknown> | null; submissions: Submission[] }) {
  const active = submitResult ?? runResult;
  if (active) {
    const verdict = String(active.verdict ?? "ERROR");
    const ok = verdict === "ACCEPTED";
    return (
      <div className="space-y-2 py-2">
        <div className={cn("flex items-center gap-2 font-semibold", ok ? "text-emerald-400" : "text-rose-400")}>
          {ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
          {verdict.replaceAll("_", " ")}
          {active.passed != null && <span className="font-normal text-slate-400">({String(active.passed)}/{String(active.total)} cases passed)</span>}
          {active.runtimeMs != null && <span className="flex items-center gap-1 font-normal text-slate-500"><Clock3 size={11} /> {formatDurationMs(Number(active.runtimeMs))}</span>}
        </div>
        {active.error ? <pre className="whitespace-pre-wrap text-rose-300">{String(active.error)}</pre> : null}
        {active.compileOutput ? <pre className="whitespace-pre-wrap rounded bg-slate-950 p-2 text-amber-300">{String(active.compileOutput)}</pre> : null}
        {active.stderr ? <pre className="whitespace-pre-wrap rounded bg-slate-950 p-2 text-rose-300">{String(active.stderr)}</pre> : null}
        {active.stdout ? <pre className="whitespace-pre-wrap rounded bg-slate-950 p-2 text-slate-200">{String(active.stdout)}</pre> : null}
        {Array.isArray(active.cases) && (
          <div className="space-y-1">
            {(active.cases as Array<Record<string, unknown>>).map((c) => (
              <div key={String(c.case)} className={cn("rounded px-2 py-1", c.verdict === "ACCEPTED" ? "bg-emerald-500/5 text-emerald-300" : "bg-rose-500/5 text-rose-300")}>
                Case {String(c.case)}: {String(c.verdict).replaceAll("_", " ")}
                {c.stdout ? <pre className="mt-1 whitespace-pre-wrap text-slate-400">Got: {String(c.stdout)} | Expected: {String(c.expected)}</pre> : null}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (submissions.length === 0) return <div className="py-4 text-slate-500">Run or submit your code to see output here.</div>;
  return (
    <div className="space-y-1 py-2">
      {submissions.slice(0, 8).map((s) => (
        <div key={s.id} className="flex items-center justify-between rounded bg-slate-950/60 px-2 py-1">
          <span className={cn(s.verdict === "ACCEPTED" ? "text-emerald-400" : "text-rose-400")}>{s.verdict.replaceAll("_", " ")}</span>
          <span className="text-slate-500">{s.passed_count}/{s.total_count} · {new Date(s.created_at).toLocaleTimeString()}</span>
        </div>
      ))}
    </div>
  );
}
