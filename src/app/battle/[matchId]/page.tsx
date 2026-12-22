"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  Timer,
  Swords,
  Shield,
  Flag,
  Loader2,
  CheckCircle2,
  XCircle,
  Wifi,
  WifiOff,
  Clock,
  ExternalLink,
  RefreshCw,
  Crosshair,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { ContestIntegrityGuard } from "@/components/contest-integrity-guard";
import { BrandMark } from "@/components/brand";
import { DifficultyBadge } from "@/components/ui";
import { cn, formatDurationMs, formatMs } from "@/lib/utils";
import { leetCodeTargetForProblem, type LeetCodeTarget } from "@/lib/leetcode";
import {
  BASE_POINTS,
  MAX_SPEED_BONUS,
  calculateTeamScores,
  solvePoints,
} from "@/lib/scoring";
import type {
  Match,
  MatchPlayer,
  MatchProblemResult,
  MatchViolation,
  Problem,
  SampleTestCase,
  TeamSide,
} from "@/lib/types";

function BattleInner() {
  const params = useParams<{ matchId: string }>();
  const matchId = params.matchId;
  const router = useRouter();

  const [match, setMatch] = useState<Match | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [players, setPlayers] = useState<MatchPlayer[]>([]);
  const [problemResults, setProblemResults] = useState<MatchProblemResult[]>([]);
  const [violations, setViolations] = useState<MatchViolation[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [leetcodeHandle, setLeetcodeHandle] = useState<string | null>(null);
  const [activeProblem, setActiveProblem] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyByProblem, setVerifyByProblem] = useState<Record<string, Record<string, unknown>>>({});
  const finalizedRef = useRef(false);
  const finalizeRetryAtRef = useRef(0);
  const profileLoadedRef = useRef(false);

  const syncServerTime = useCallback((serverNowIso: string) => {
    const serverMs = new Date(serverNowIso).getTime();
    if (Number.isFinite(serverMs)) {
      setClockOffsetMs(serverMs - Date.now());
    }
  }, []);

  const loadViolations = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("match_violations")
      .select("*")
      .eq("match_id", matchId)
      .order("created_at", { ascending: true });
    setViolations((data as MatchViolation[]) ?? []);
  }, [matchId]);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      router.push(`/auth/login?next=/battle/${matchId}`);
      return;
    }
    setMe(user.id);

    const { data: m } = await supabase.from("matches").select("*").eq("id", matchId).maybeSingle();
    if (!m) {
      setError("Match not found");
      return;
    }
    const mt = m as Match;
    setMatch(mt);
    if (mt.status === "FINALIZED") {
      router.replace(`/results/${matchId}`);
      return;
    }

    if (!profileLoadedRef.current) {
      const { data: p } = await supabase
        .from("profiles")
        .select("leetcode_handle")
        .eq("id", user.id)
        .maybeSingle();
      setLeetcodeHandle((p?.leetcode_handle as string | null) ?? null);
      profileLoadedRef.current = true;
    }

    const [probRes, playerRes, resultRes, violationRes] = await Promise.all([
      supabase.from("problems").select("*").in("id", mt.problem_ids),
      supabase
        .from("match_players")
        .select("*, profile:profiles!match_players_user_id_fkey(username, avatar_url)")
        .eq("match_id", matchId),
      supabase.from("match_problem_results").select("*").eq("match_id", matchId),
      supabase
        .from("match_violations")
        .select("*")
        .eq("match_id", matchId)
        .order("created_at", { ascending: true }),
    ]);

    const probs = (probRes.data as Problem[]) ?? [];
    setProblems(mt.problem_ids.map((id) => probs.find((p) => p.id === id)).filter(Boolean) as Problem[]);
    setPlayers((playerRes.data as MatchPlayer[]) ?? []);
    setProblemResults((resultRes.data as MatchProblemResult[]) ?? []);
    setViolations((violationRes.data as MatchViolation[]) ?? []);
  }, [matchId, router]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadedMatchId = match?.id ?? null;

  useEffect(() => {
    if (!isSupabaseConfigured() || !loadedMatchId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`battle:${matchId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "matches", filter: `id=eq.${matchId}` },
        (payload) => {
          const m = payload.new as Match;
          setMatch(m);
          if (m.status === "FINALIZED") router.replace(`/results/${matchId}`);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_problem_results", filter: `match_id=eq.${matchId}` },
        (payload) => {
          if (payload.eventType === "DELETE") return;
          const row = payload.new as MatchProblemResult;
          setProblemResults((prev) => {
            const idx = prev.findIndex((x) => x.id === row.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = row;
              return next;
            }
            return [...prev, row];
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_players", filter: `match_id=eq.${matchId}` },
        (payload) => {
          if (payload.eventType === "DELETE") return;
          const row = payload.new as MatchPlayer;
          setPlayers((prev) => {
            const idx = prev.findIndex((x) => x.user_id === row.user_id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = { ...next[idx], ...row };
              return next;
            }
            return [...prev, row];
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_violations", filter: `match_id=eq.${matchId}` },
        () => {
          void loadViolations();
        },
      )
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadedMatchId, matchId, router, loadViolations]);

  // Realtime is optional for the violations table; polling keeps the score and handle fresh.
  useEffect(() => {
    if (!loadedMatchId) return;
    const t = setInterval(() => void loadViolations(), 8_000);
    const onFocus = () => {
      if (!leetcodeHandle && me) {
        const supabase = createClient();
        supabase
          .from("profiles")
          .select("leetcode_handle")
          .eq("id", me)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.leetcode_handle) setLeetcodeHandle(String(data.leetcode_handle));
          });
      }
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [loadedMatchId, loadViolations, leetcodeHandle, me]);

  const finalize = useCallback(
    async (reason: "time_up" | "all_solved" | "manual") => {
      if (finalizedRef.current) return;
      if (Date.now() < finalizeRetryAtRef.current) return;
      finalizedRef.current = true;
      setFinalizing(true);
      try {
        const res = await fetch("/api/matches/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matchId, reason }),
        });
        if (res.ok) {
          router.replace(`/results/${matchId}`);
        } else {
          finalizedRef.current = false;
          finalizeRetryAtRef.current = Date.now() + 3_000;
          setFinalizing(false);
        }
      } catch {
        finalizedRef.current = false;
        finalizeRetryAtRef.current = Date.now() + 3_000;
        setFinalizing(false);
      }
    },
    [matchId, router],
  );

  const serverNowMs = now + clockOffsetMs;
  const startedAtMs = match?.started_at ? new Date(match.started_at).getTime() : serverNowMs;
  const endsAtMs = match?.ends_at ? new Date(match.ends_at).getTime() : serverNowMs;

  useEffect(() => {
    if (!match?.ends_at || match.status !== "ACTIVE") return;
    if (serverNowMs >= endsAtMs) {
      queueMicrotask(() => {
        void finalize("time_up");
      });
    }
  }, [serverNowMs, endsAtMs, match?.ends_at, match?.status, finalize]);

  const remainingMs = match?.ends_at ? Math.max(0, endsAtMs - serverNowMs) : 0;
  const elapsedMs = match?.started_at ? Math.max(0, Math.min(serverNowMs, endsAtMs) - startedAtMs) : 0;
  const underTwoMinutes = remainingMs < 2 * 60_000;

  const myTeam: TeamSide = players.find((p) => p.user_id === me)?.team ?? "ALPHA";
  const opponentTeam: TeamSide = myTeam === "ALPHA" ? "BETA" : "ALPHA";

  const scores = useMemo(
    () =>
      calculateTeamScores({
        problems,
        results: problemResults,
        violations,
        startedAt: match?.started_at,
        durationMinutes: match?.duration_minutes ?? 30,
      }),
    [problems, problemResults, violations, match?.started_at, match?.duration_minutes],
  );

  const problem = problems[activeProblem];
  const target: LeetCodeTarget | null = problem ? leetCodeTargetForProblem(problem) : null;
  const myResult = problem
    ? problemResults.find((r) => r.problem_id === problem.id && r.team === myTeam)
    : undefined;
  const mySolve = problem && myResult?.solved_at
    ? solvePoints(problem, myResult, match?.started_at, match?.duration_minutes ?? 30)
    : null;
  const liveBonusPreview = problem
    ? Math.max(
        0,
        Math.round(
          MAX_SPEED_BONUS *
            (1 - Math.min(1, elapsedMs / Math.max(1, (match?.duration_minutes ?? 30) * 60_000))),
        ),
      )
    : 0;
  const verifyResult = problem ? verifyByProblem[problem.id] ?? null : null;

  async function handleVerify() {
    if (!problem || verifying) return;
    const pid = problem.id;
    setVerifying(true);
    setVerifyByProblem((prev) => {
      const next = { ...prev };
      delete next[pid];
      return next;
    });
    try {
      const res = await fetch("/api/matches/leetcode-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, problemId: pid }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (typeof data.serverNow === "string") syncServerTime(data.serverNow);
      setVerifyByProblem((prev) => ({ ...prev, [pid]: { ...data, _ok: res.ok } }));
      if (res.ok && data.accepted) {
        if (data.finalized) {
          router.replace(`/results/${matchId}`);
          return;
        }
        const supabase = createClient();
        const [pr, v] = await Promise.all([
          supabase.from("match_problem_results").select("*").eq("match_id", matchId),
          supabase
            .from("match_violations")
            .select("*")
            .eq("match_id", matchId)
            .order("created_at", { ascending: true }),
        ]);
        setProblemResults((pr.data as MatchProblemResult[]) ?? []);
        setViolations((v.data as MatchViolation[]) ?? []);
      }
    } catch (err) {
      setVerifyByProblem((prev) => ({
        ...prev,
        [pid]: { _ok: false, error: err instanceof Error ? err.message : "Verification failed" },
      }));
    } finally {
      setVerifying(false);
    }
  }

  async function handleForfeit() {
    if (!confirm("Forfeit this match? Your opponent will win.")) return;
    const res = await fetch("/api/matches/forfeit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matchId }),
    });
    if (res.ok) router.replace(`/results/${matchId}`);
  }

  if (error) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Battle unavailable</h1>
        <p className="mt-2 text-negative">{error}</p>
      </main>
    );
  }
  if (!match || problems.length === 0) {
    return (
      <main className="mx-auto flex flex-1 items-center justify-center text-muted">
        <Loader2 className="mr-2 animate-spin" size={18} /> Loading arena...
      </main>
    );
  }

  return (
    <ContestIntegrityGuard matchId={matchId} mode="leetcode" onServerTime={syncServerTime}>
      {({ strikes }) => (
        <div className="arena-grid flex h-[100dvh] flex-col overflow-hidden bg-canvas text-ink">
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line-soft bg-surface px-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <BrandMark size={26} className="hidden sm:inline-flex" />
              <div className="flex min-w-0 items-center gap-2">
                <Swords size={15} className="shrink-0 text-accent" />
                <span className="mono truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-muted sm:text-[11px]">
                  {match.mode.replace("SPRINT_", "Sprint ")}
                </span>
                <span className="mono hidden rounded border border-line px-1.5 py-0.5 text-[9px] text-faint sm:inline">
                  {match.is_team_mode ? "2V2" : "1V1"}
                </span>
              </div>
              <div
                className={cn(
                  "mono flex shrink-0 items-center gap-2 rounded-md border px-2.5 py-1.5 text-base font-semibold tabular-nums sm:text-lg",
                  underTwoMinutes
                    ? "border-negative/35 bg-negative/10 text-negative"
                    : "border-signal/25 bg-signal/10 text-signal",
                )}
              >
                <Timer size={14} /> {formatMs(remainingMs)}
              </div>
              <div
                className={cn(
                  "hidden items-center gap-1.5 text-[10px] md:flex",
                  connected ? "text-positive" : "text-faint",
                )}
              >
                {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
                <span className="mono uppercase tracking-wider">{connected ? "Synced" : "Connecting"}</span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <div className="mono flex items-center gap-2 rounded-md border border-line-soft bg-surface-2 px-2 py-1 text-[11px] sm:px-3">
                <span className={cn("font-semibold", myTeam === "ALPHA" ? "text-alpha" : "text-beta")}>
                  {myTeam}
                </span>
                <span className="font-semibold tabular-nums text-ink">{scores[myTeam].points}</span>
                <span className="text-faint">:</span>
                <span className="font-semibold tabular-nums text-ink">{scores[opponentTeam].points}</span>
                <span className={cn("font-semibold", opponentTeam === "ALPHA" ? "text-alpha" : "text-beta")}>
                  {opponentTeam}
                </span>
              </div>
              <div className="mono hidden items-center gap-1.5 rounded-md border border-line-soft bg-surface-2 px-2 py-1 text-[10px] text-muted sm:flex" title="Tab switches logged (no DQ in LeetCode mode)">
                <Shield size={12} className="text-signal" /> {strikes} <span className="hidden lg:inline">switches</span>
              </div>
              <button onClick={handleForfeit} className="btn btn-danger btn-sm" title="Forfeit match">
                <Flag size={13} /> <span className="hidden sm:inline">Forfeit</span>
              </button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <section className="flex min-h-0 flex-col border-b border-line-soft bg-surface lg:w-[40%] lg:border-b-0 lg:border-r">
              <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line-soft bg-surface-2 px-2 py-1.5">
                {problems.map((p, i) => {
                  const pResult = problemResults.find(
                    (r) => r.problem_id === p.id && r.team === myTeam && r.solved_at,
                  );
                  const pPts = pResult
                    ? solvePoints(p, pResult, match.started_at, match.duration_minutes ?? 30).total
                    : null;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setActiveProblem(i)}
                      className={cn(
                        "mono flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-semibold transition-colors",
                        activeProblem === i
                          ? "bg-accent text-accent-ink"
                          : "text-muted hover:bg-surface-3 hover:text-ink",
                      )}
                    >
                      {pResult &&
                        (activeProblem === i ? (
                          <CheckCircle2 size={12} className="text-accent-ink" />
                        ) : (
                          <CheckCircle2 size={12} className="text-positive" />
                        ))}
                      P{i + 1}
                      {pPts != null && (
                        <span className={cn("text-[9px] opacity-80", activeProblem === i ? "text-accent-ink" : "text-positive")}>
                          +{pPts}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
                <div className="eyebrow mb-3">Problem {activeProblem + 1} / {problems.length}</div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-[-0.03em] text-ink">{problem.title}</h1>
                  <DifficultyBadge difficulty={problem.difficulty} />
                  {myResult?.solved_at && (
                    <span className="mono flex items-center gap-1 rounded border border-positive/30 bg-positive/10 px-1.5 py-0.5 text-[9px] text-positive">
                      <CheckCircle2 size={10} /> SOLVED
                    </span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {problem.topics.map((t) => (
                    <span key={t} className="chip" style={{ padding: "3px 8px", fontSize: 10 }}>
                      {t}
                    </span>
                  ))}
                </div>

                <article className="arena-markdown mt-6">
                  <ReactMarkdown>{problem.statement_markdown}</ReactMarkdown>
                </article>

                {problem.constraints_markdown && (
                  <div className="mt-6 rounded-lg border border-line-soft bg-surface-2 p-4">
                    <h2 className="eyebrow mb-2">Constraints</h2>
                    <div className="arena-markdown text-xs">
                      <ReactMarkdown>{problem.constraints_markdown}</ReactMarkdown>
                    </div>
                  </div>
                )}

                <div className="mt-6">
                  <h2 className="eyebrow mb-3">Sample cases</h2>
                  <SampleCases problemId={problem.id} />
                </div>
              </div>
            </section>

            <section className="flex min-h-0 flex-1 flex-col bg-canvas">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line-soft bg-surface px-3 py-2 sm:px-4">
                <div className="flex items-center gap-2">
                  <Crosshair size={15} className="text-accent" />
                  <span className="text-sm font-semibold text-ink">LeetCode judge</span>
                  <span className="mono rounded border border-signal/30 bg-signal/10 px-1.5 py-0.5 text-[9px] text-signal">
                    EXTERNAL
                  </span>
                </div>
                <span className="mono text-[10px] text-faint">{target?.slug}</span>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-9">
                <div className="mx-auto max-w-2xl space-y-5">
                  <div className="animate-enter panel panel-raised p-5 sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="eyebrow">Assigned problem</p>
                        <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
                          {target?.title ?? problem.title}
                        </h2>
                        <p className="mono mt-2 text-[11px] text-faint">
                          {problem.difficulty} · {BASE_POINTS[problem.difficulty]} base pts · up to +{MAX_SPEED_BONUS} speed
                        </p>
                      </div>
                      {mySolve ? (
                        <div className="mono rounded-md border border-positive/30 bg-positive/10 px-3 py-2 text-right text-[10px] text-positive">
                          <div className="text-sm font-semibold">+{mySolve.total} pts</div>
                          <div className="opacity-80">Solved in {formatDurationMs(mySolve.solveMs)}</div>
                        </div>
                      ) : (
                        <div className="mono rounded-md border border-line bg-surface-2 px-3 py-2 text-right text-[10px] text-muted">
                          <div className="flex items-center justify-end gap-1.5 text-sm font-semibold tabular-nums text-ink">
                            <Clock size={12} className="text-accent" /> {formatMs(elapsedMs)}
                          </div>
                          <div className="opacity-80">elapsed · +{liveBonusPreview} speed now</div>
                        </div>
                      )}
                    </div>

                    {target && (
                      <a
                        href={target.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary mt-6 w-full py-3"
                      >
                        Open in LeetCode <ExternalLink size={15} />
                      </a>
                    )}
                    <p className="mt-3 text-center text-[11px] leading-5 text-faint">
                      Solve it, get Accepted, return here, then verify. The clock keeps running.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    {[
                      ["Base", `+${BASE_POINTS[problem.difficulty]}`, "by difficulty"],
                      [
                        mySolve ? "Speed earned" : "Speed bonus",
                        `+${mySolve ? mySolve.bonus : liveBonusPreview}`,
                        mySolve ? `solved in ${formatDurationMs(mySolve.solveMs)}` : `up to +${MAX_SPEED_BONUS} (decays over clock)`,
                      ],
                      [
                        mySolve ? "Problem total" : "Projected total",
                        `${mySolve ? mySolve.total : BASE_POINTS[problem.difficulty] + liveBonusPreview}`,
                        mySolve ? `${mySolve.base} base + ${mySolve.bonus} speed` : `if solved right now`,
                      ],
                    ].map(([label, value, hint]) => (
                      <div key={label} className="panel-quiet p-3.5">
                        <div className="eyebrow">{label}</div>
                        <div className="mono mt-2 text-lg font-semibold tabular-nums text-ink">{value}</div>
                        <div className="mt-1 text-[10px] text-faint">{hint}</div>
                      </div>
                    ))}
                  </div>

                  <div
                    className={cn(
                      "rounded-xl border p-5",
                      leetcodeHandle ? "border-positive/25 bg-positive/5" : "border-signal/25 bg-signal/5",
                    )}
                  >
                    <div className="eyebrow">LeetCode username</div>
                    <div className="mono mt-1 text-lg font-semibold text-ink">{leetcodeHandle || "Not set"}</div>
                    {!leetcodeHandle && (
                      <p className="mt-2 text-sm text-signal">
                        Add your handle in{" "}
                        <Link href="/settings" className="font-semibold underline underline-offset-2">
                          settings
                        </Link>{" "}
                        before verifying.
                      </p>
                    )}
                  </div>

                  <button
                    onClick={handleVerify}
                    disabled={!leetcodeHandle || !target || verifying}
                    className="btn btn-secondary w-full py-3"
                  >
                    {verifying ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                    {verifying
                      ? "Checking LeetCode..."
                      : myResult?.solved_at
                        ? "Re-check solve"
                        : "Verify accepted solve"}
                  </button>

                  {verifyResult && (
                    <div
                      className={cn(
                        "animate-fade rounded-xl border p-5 text-sm",
                        verifyResult._ok
                          ? "border-positive/25 bg-positive/5 text-positive"
                          : "border-negative/25 bg-negative/5 text-negative",
                      )}
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        {verifyResult._ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                        {verifyResult._ok ? "Solve verified" : "Verification failed"}
                      </div>
                      <p className="mt-2 leading-6 text-muted">
                        {verifyResult._ok
                          ? verifyResult.alreadySolved
                            ? "Your team was already credited for this problem."
                            : `+${String(verifyResult.pointsAwarded ?? 0)} points · solved in ${formatDurationMs(Number(verifyResult.solveMs ?? 0))}.`
                          : String(verifyResult.error ?? "Please try again.")}
                      </p>
                      {verifyResult.submissionId ? (
                        <a
                          href={`https://leetcode.com/submissions/detail/${String(verifyResult.submissionId)}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-1 text-accent hover:underline"
                        >
                          View submission <ExternalLink size={12} />
                        </a>
                      ) : null}
                    </div>
                  )}

                  <div className="rounded-xl border border-line-soft bg-surface-2/50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Shield size={14} className="text-signal" />
                        <span className="text-xs font-semibold text-ink">LeetCode mode active</span>
                      </div>
                      <span className="mono text-[10px] text-muted">{strikes} tab switch{strikes === 1 ? "" : "es"}</span>
                    </div>
                    <p className="mt-2 text-[11px] leading-5 text-muted">
                      Leaving this tab to solve on LeetCode is expected — tab switches are logged for transparency and do <strong className="text-ink">not</strong> deduct points or disqualify you.
                      Only Accepted submissions made between match start and end count.
                    </p>
                  </div>

                  <div className="mono flex items-center justify-between border-t border-line-soft pt-4 text-[10px] text-faint">
                    <span className="flex items-center gap-1.5">
                      <Trophy size={12} /> You {scores[myTeam].points} pts ({scores[myTeam].solved}/{problems.length}) · Opponent {scores[opponentTeam].points} pts ({scores[opponentTeam].solved}/{problems.length})
                    </span>
                    <span className="tabular-nums">Clock {formatMs(remainingMs)}</span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {finalizing && (
            <div className="animate-fade fixed inset-0 z-50 flex items-center justify-center bg-canvas/90 backdrop-blur-sm">
              <div className="mono flex items-center gap-2 rounded-lg border border-line bg-surface px-6 py-4 text-xs uppercase tracking-wider text-ink">
                <Loader2 className="animate-spin text-accent" size={16} /> Finalizing match...
              </div>
            </div>
          )}
        </div>
      )}
    </ContestIntegrityGuard>
  );
}

function SampleCases({ problemId }: { problemId: string }) {
  const [cases, setCases] = useState<SampleTestCase[]>([]);
  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("test_cases")
      .select("*")
      .eq("problem_id", problemId)
      .eq("is_hidden", false)
      .order("ordinal")
      .then(({ data }) => setCases((data as SampleTestCase[]) ?? []));
  }, [problemId]);
  return (
    <div className="space-y-3">
      {cases.map((c, i) => (
        <div key={c.id} className="panel-quiet overflow-hidden">
          <div className="mono border-b border-line-soft px-3 py-2 text-[10px] uppercase tracking-wider text-faint">
            Sample {String(i + 1).padStart(2, "0")}
          </div>
          <div className="grid gap-px bg-line-soft sm:grid-cols-2">
            <div className="bg-canvas p-3">
              <div className="eyebrow mb-1.5">Input</div>
              <pre className="mono whitespace-pre-wrap text-[11px] text-alpha">{c.input || "(empty)"}</pre>
            </div>
            <div className="bg-canvas p-3">
              <div className="eyebrow mb-1.5">Output</div>
              <pre className="mono whitespace-pre-wrap text-[11px] text-positive">{c.expected_output || "(empty)"}</pre>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BattlePage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-muted">Loading arena...</div>}>
      <BattleInner />
    </Suspense>
  );
}
