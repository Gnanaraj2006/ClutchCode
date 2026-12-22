import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runCodeSchema } from "@/lib/validators";
import { enforceRateLimit } from "@/lib/rate-limit";
import { runAgainstCases } from "@/lib/judge0";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = runCodeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
    const { matchId, problemId, language, sourceCode, customInput } = parsed.data;

    const maxBytes = Number(process.env.MAX_SOURCE_BYTES ?? 65536);
    if (Buffer.byteLength(sourceCode, "utf8") > maxBytes) {
      return NextResponse.json({ error: "Source code too large" }, { status: 400 });
    }

    const limit = await enforceRateLimit({ userId: user.id, endpoint: "run" });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Please wait ${Math.ceil(limit.retryAfterMs / 1000)}s before running again` },
        { status: 429, headers: { "Retry-After": String(Math.ceil(limit.retryAfterMs / 1000)) } },
      );
    }

    const admin = createAdminClient();
    const { data: player } = await admin.from("match_players").select("match_id").eq("match_id", matchId).eq("user_id", user.id).maybeSingle();
    if (!player) return NextResponse.json({ error: "Not a participant in this match" }, { status: 403 });

    const { data: match } = await admin.from("matches").select("status, problem_ids").eq("id", matchId).maybeSingle();
    if (!match || match.status !== "ACTIVE") return NextResponse.json({ error: "Match is not active" }, { status: 400 });
    if (!(match.problem_ids as string[]).includes(problemId)) return NextResponse.json({ error: "Problem not part of this match" }, { status: 400 });

    const { data: problem } = await admin.from("problems").select("time_limit_ms, memory_limit_mb").eq("id", problemId).maybeSingle();
    if (!problem) return NextResponse.json({ error: "Problem not found" }, { status: 404 });

    let cases: { input: string; expected_output: string }[];
    if (customInput != null) {
      cases = [{ input: customInput, expected_output: "" }];
    } else {
      // Only sample (non-hidden) cases for /api/run
      const { data: sampleCases } = await admin
        .from("test_cases")
        .select("input, expected_output")
        .eq("problem_id", problemId)
        .eq("is_hidden", false)
        .order("ordinal");
      cases = (sampleCases ?? []).map((c) => ({ input: c.input, expected_output: c.expected_output }));
    }
    if (cases.length === 0) return NextResponse.json({ error: "No test cases available" }, { status: 400 });

    const result = await runAgainstCases({
      sourceCode,
      language,
      cases,
      cpuTimeLimitSeconds: Math.max(1, Math.floor((problem.time_limit_ms as number) / 1000)),
      memoryLimitKb: (problem.memory_limit_mb as number) * 1024,
      stopOnFirstFailure: false,
    });

    const isCustom = customInput != null;
    const output = result.results[0];
    return NextResponse.json({
      verdict: result.verdict,
      passed: result.passedCount,
      total: result.totalCount,
      cases: result.results.map((r, i) => ({
        case: i + 1,
        verdict: r.verdict,
        stdout: r.stdout,
        expected: r.expected,
        stderr: r.stderr,
        compileOutput: r.compile_output,
        timeMs: r.timeMs,
      })),
      stdout: isCustom ? (output?.stdout ?? "") : undefined,
      stderr: isCustom ? (output?.stderr ?? "") : undefined,
      compileOutput: isCustom ? (output?.compile_output ?? "") : undefined,
      runtimeMs: result.maxRuntimeMs,
      memoryKb: result.maxMemoryKb,
    });
  } catch (err) {
    console.error("run error", err);
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
