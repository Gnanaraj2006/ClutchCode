import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { submitCodeSchema } from "@/lib/validators";
import { enforceRateLimit } from "@/lib/rate-limit";
import { runAgainstCases } from "@/lib/judge0";
import { finalizeMatch } from "@/lib/finalize";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = submitCodeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
    const { matchId, problemId, language, sourceCode } = parsed.data;

    const maxBytes = Number(process.env.MAX_SOURCE_BYTES ?? 65536);
    if (Buffer.byteLength(sourceCode, "utf8") > maxBytes) {
      return NextResponse.json({ error: "Source code too large" }, { status: 400 });
    }

    const limit = await enforceRateLimit({ userId: user.id, endpoint: "submit" });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Please wait ${Math.ceil(limit.retryAfterMs / 1000)}s before submitting again` },
        { status: 429, headers: { "Retry-After": String(Math.ceil(limit.retryAfterMs / 1000)) } },
      );
    }

    const admin = createAdminClient();
    const { data: player } = await admin.from("match_players").select("team, is_dq").eq("match_id", matchId).eq("user_id", user.id).maybeSingle();
    if (!player) return NextResponse.json({ error: "Not a participant in this match" }, { status: 403 });
    if (player.is_dq) return NextResponse.json({ error: "You are disqualified from this match" }, { status: 403 });

    const { data: match } = await admin.from("matches").select("status, problem_ids, started_at").eq("id", matchId).maybeSingle();
    if (!match || match.status !== "ACTIVE") return NextResponse.json({ error: "Match is not active" }, { status: 400 });
    if (!(match.problem_ids as string[]).includes(problemId)) return NextResponse.json({ error: "Problem not part of this match" }, { status: 400 });

    const { data: problem } = await admin.from("problems").select("time_limit_ms, memory_limit_mb").eq("id", problemId).maybeSingle();
    if (!problem) return NextResponse.json({ error: "Problem not found" }, { status: 404 });

    // Hidden cases fetched server-side with service role (RLS blocks clients).
    const { data: allCases } = await admin
      .from("test_cases")
      .select("input, expected_output, is_hidden")
      .eq("problem_id", problemId)
      .order("ordinal");

    const cases = (allCases ?? []).map((c) => ({ input: c.input, expected_output: c.expected_output }));
    if (cases.length === 0) return NextResponse.json({ error: "No test cases available" }, { status: 500 });

    const result = await runAgainstCases({
      sourceCode,
      language,
      cases,
      cpuTimeLimitSeconds: Math.max(1, Math.floor((problem.time_limit_ms as number) / 1000)),
      memoryLimitKb: (problem.memory_limit_mb as number) * 1024,
      stopOnFirstFailure: true,
    });

    const accepted = result.verdict === "ACCEPTED";
    const first = result.results[0];

    // Save submission
    const { data: submission, error: subErr } = await admin
      .from("submissions")
      .insert({
        match_id: matchId,
        problem_id: problemId,
        user_id: user.id,
        language,
        source_code: sourceCode,
        verdict: result.verdict,
        passed_count: result.passedCount,
        total_count: result.totalCount,
        runtime_ms: result.maxRuntimeMs,
        memory_kb: result.maxMemoryKb,
        stderr: first?.stderr?.slice(0, 4000) ?? first?.compile_output?.slice(0, 4000) ?? null,
      })
      .select("id")
      .single();
    if (subErr) console.error("submission insert error", subErr);

    // Update per-team problem result (attempts, penalties, solve state)
    const { data: pr } = await admin
      .from("match_problem_results")
      .select("*")
      .eq("match_id", matchId)
      .eq("problem_id", problemId)
      .eq("team", player.team)
      .maybeSingle();

    if (pr) {
      const alreadySolved = !!pr.solved_at;
      const solveMs = Math.max(0, Date.now() - new Date(match.started_at as string).getTime());
      const update: Record<string, unknown> = {
        attempts: (pr.attempts ?? 0) + 1,
      };
      if (!accepted) update.wrong_attempts = (pr.wrong_attempts ?? 0) + 1;
      if (accepted && !alreadySolved) {
        update.solved_at = new Date().toISOString();
        update.solved_by_user_id = user.id;
        // Store only raw solve time here. Finalization adds wrong-submission penalties once.
        update.penalty_ms = solveMs;
      }
      const { error: prErr } = await admin.from("match_problem_results").update(update).eq("id", pr.id);
      if (prErr) console.error("problem result update error", prErr);
    }

    // Early finish: all problems solved by both teams OR each team cannot catch up.
    // Simple rule: if every problem has been solved by both teams, finalize.
    const { data: allResults } = await admin
      .from("match_problem_results")
      .select("problem_id, team, solved_at")
      .eq("match_id", matchId);
    const teams: Array<"ALPHA" | "BETA"> = ["ALPHA", "BETA"];
    const allSolved = teams.every((team) =>
      (match.problem_ids as string[]).every((pid) =>
        (allResults ?? []).some((x) => x.team === team && x.problem_id === pid && x.solved_at),
      ),
    );
    if (allSolved) {
      await finalizeMatch(matchId);
    }

    return NextResponse.json({
      verdict: result.verdict,
      passed: result.passedCount,
      total: result.totalCount,
      accepted,
      runtimeMs: result.maxRuntimeMs,
      memoryKb: result.maxMemoryKb,
      submissionId: submission?.id,
      stderr: first?.stderr?.slice(0, 2000) ?? null,
      compileOutput: first?.compile_output?.slice(0, 2000) ?? null,
      stdout: first?.stdout?.slice(0, 2000) ?? null,
    });
  } catch (err) {
    console.error("submit error", err);
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
