import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { leetcodeVerifySchema } from "@/lib/validators";
import { enforceRateLimit } from "@/lib/rate-limit";
import { finalizeMatch } from "@/lib/finalize";
import { leetCodeTargetForProblem, normalizeLeetCodeTitle } from "@/lib/leetcode";
import { calculateTeamScores, solvePoints } from "@/lib/scoring";
import type { MatchProblemResult, MatchViolation, Problem } from "@/lib/types";

export const maxDuration = 30;

const RECENT_AC_QUERY = `
  query recentAcSubmissions($username: String!, $limit: Int!) {
    recentAcSubmissionList(username: $username, limit: $limit) {
      id
      title
      titleSlug
      timestamp
    }
  }
`;

interface RecentSubmission {
  id: string;
  title: string;
  titleSlug: string;
  timestamp: string;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = leetcodeVerifySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const { matchId, problemId } = parsed.data;

    const limit = await enforceRateLimit({ userId: user.id, endpoint: "leetcode_verify" });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Please wait ${Math.ceil(limit.retryAfterMs / 1000)}s before verifying again` },
        {
          status: 429,
          headers: { "Retry-After": String(Math.ceil(limit.retryAfterMs / 1000)) },
        },
      );
    }

    const admin = createAdminClient();

    const { data: player } = await admin
      .from("match_players")
      .select("team, is_dq")
      .eq("match_id", matchId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!player) return NextResponse.json({ error: "Not a participant in this match" }, { status: 403 });
    if (player.is_dq) return NextResponse.json({ error: "You are disqualified from this match" }, { status: 403 });

    const { data: match } = await admin
      .from("matches")
      .select("status, problem_ids, started_at, ends_at, duration_minutes")
      .eq("id", matchId)
      .maybeSingle();
    if (!match || match.status !== "ACTIVE") {
      return NextResponse.json({ error: "Match is not active" }, { status: 400 });
    }
    if (!(match.problem_ids as string[]).includes(problemId)) {
      return NextResponse.json({ error: "Problem not part of this match" }, { status: 400 });
    }

    // select("*") picks up leetcode_slug/leetcode_url if migration 0004 is applied
    // while still working safely against the base schema.
    const { data: problemRow } = await admin
      .from("problems")
      .select("*")
      .eq("id", problemId)
      .maybeSingle();
    if (!problemRow) return NextResponse.json({ error: "Problem not found" }, { status: 404 });
    const problem = problemRow as Problem;
    const target = leetCodeTargetForProblem(problem);

    const { data: profile } = await admin
      .from("profiles")
      .select("leetcode_handle")
      .eq("id", user.id)
      .maybeSingle();
    const handle = String(profile?.leetcode_handle ?? "").trim();
    if (!handle) {
      return NextResponse.json(
        { error: "Set your LeetCode username in Settings before verifying." },
        { status: 400 },
      );
    }

    const lcRes = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://leetcode.com",
        "User-Agent": "DSA-Arena/1.0",
      },
      body: JSON.stringify({
        query: RECENT_AC_QUERY,
        operationName: "recentAcSubmissions",
        variables: { username: handle, limit: 30 },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!lcRes.ok) {
      return NextResponse.json(
        { error: `LeetCode verification unavailable (${lcRes.status})` },
        { status: 502 },
      );
    }
    const lcJson = (await lcRes.json()) as {
      errors?: { message: string }[];
      data?: { recentAcSubmissionList?: RecentSubmission[] | null };
    };
    if (lcJson.errors?.length) {
      return NextResponse.json(
        { error: lcJson.errors[0]?.message ?? "LeetCode verification failed" },
        { status: 502 },
      );
    }

    const startMs = new Date(match.started_at as string).getTime();
    const endMs = match.ends_at ? new Date(match.ends_at as string).getTime() : Date.now();
    const expectedTitle = normalizeLeetCodeTitle(target.title);

    // Pick the EARLIEST accepted submission inside the match window so a user
    // who re-submits a cleaner solution later keeps their faster solve time.
    const matching = (lcJson.data?.recentAcSubmissionList ?? [])
      .filter((s) => {
        const titleMatch = normalizeLeetCodeTitle(s.title) === expectedTitle;
        const slugMatch = s.titleSlug === target.slug;
        if (!titleMatch && !slugMatch) return false;
        const ts = Number(s.timestamp) * 1000;
        // Small skew allowance for clock differences.
        return Number.isFinite(ts) && ts >= startMs - 5_000 && ts <= endMs + 5_000;
      })
      .sort((a, b) => Number(a.timestamp) - Number(b.timestamp));

    const submission = matching[0];

    if (!submission) {
      return NextResponse.json(
        {
          error: `No accepted LeetCode submission for "${target.title}" was found during this match window for @${handle}.`,
          leetcodeUrl: target.url,
          handle,
          serverNow: new Date().toISOString(),
        },
        { status: 404 },
      );
    }

    const solvedAtMs = Math.max(startMs, Math.min(endMs, Number(submission.timestamp) * 1000));
    const solvedAt = new Date(solvedAtMs).toISOString();
    const rawSolveMs = Math.max(0, solvedAtMs - startMs);

    const { data: pr } = await admin
      .from("match_problem_results")
      .select("*")
      .eq("match_id", matchId)
      .eq("problem_id", problemId)
      .eq("team", player.team)
      .maybeSingle();

    if (!pr) return NextResponse.json({ error: "Problem result row not found" }, { status: 500 });

    let claimedNow = false;
    let effectiveResult = pr as MatchProblemResult;

    if (!pr.solved_at) {
      const updatePayload: Record<string, unknown> = {
        solved_at: solvedAt,
        solved_by_user_id: user.id,
        attempts: Number(pr.attempts ?? 0) + 1,
        penalty_ms: rawSolveMs,
      };
      // Include optional migration 0004 columns only if present on the row.
      if ("verification_method" in pr) updatePayload.verification_method = "LEETCODE";
      if ("leetcode_submission_id" in pr) updatePayload.leetcode_submission_id = String(submission.id);

      // Atomic conditional claim so concurrent teammate clicks cannot double-credit.
      const { data: claimed, error: prErr } = await admin
        .from("match_problem_results")
        .update(updatePayload)
        .eq("id", pr.id)
        .is("solved_at", null)
        .select("*")
        .maybeSingle();

      if (prErr) {
        return NextResponse.json({ error: `Failed to record solve: ${prErr.message}` }, { status: 500 });
      }

      if (claimed) {
        claimedNow = true;
        effectiveResult = claimed as MatchProblemResult;

        const { data: mp } = await admin
          .from("match_players")
          .select("solved_count, penalty_ms")
          .eq("match_id", matchId)
          .eq("user_id", user.id)
          .maybeSingle();

        await admin
          .from("match_players")
          .update({
            solved_count: Number(mp?.solved_count ?? 0) + 1,
            last_solve_at: solvedAt,
            penalty_ms: Number(mp?.penalty_ms ?? 0) + rawSolveMs,
          })
          .eq("match_id", matchId)
          .eq("user_id", user.id);
      } else {
        const { data: refreshed } = await admin
          .from("match_problem_results")
          .select("*")
          .eq("id", pr.id)
          .maybeSingle();
        if (refreshed) effectiveResult = refreshed as MatchProblemResult;
      }
    }

    const awarded = solvePoints(
      problem,
      effectiveResult,
      match.started_at as string | null,
      Number(match.duration_minutes ?? 30),
    );

    const [allResults, violations, scoreProblems] = await Promise.all([
      admin.from("match_problem_results").select("*").eq("match_id", matchId),
      admin.from("match_violations").select("*").eq("match_id", matchId),
      admin.from("problems").select("id, difficulty").in("id", match.problem_ids as string[]),
    ]);

    const scores = calculateTeamScores({
      problems: (scoreProblems.data ?? []) as Array<{ id: string; difficulty: "EASY" | "MEDIUM" | "HARD" }>,
      results: (allResults.data ?? []) as MatchProblemResult[],
      violations: (violations.data ?? []) as MatchViolation[],
      startedAt: match.started_at as string | null,
      durationMinutes: Number(match.duration_minutes ?? 30),
    });

    const teams: Array<"ALPHA" | "BETA"> = ["ALPHA", "BETA"];
    const allSolved = teams.every((team) =>
      (match.problem_ids as string[]).every((pid) =>
        (allResults.data ?? []).some(
          (x) => x.team === team && x.problem_id === pid && x.solved_at,
        ),
      ),
    );
    let finalized = false;
    if (allSolved) {
      await finalizeMatch(matchId);
      finalized = true;
    }

    return NextResponse.json({
      ok: true,
      accepted: true,
      alreadySolved: !claimedNow,
      finalized,
      solvedAt: effectiveResult.solved_at ?? solvedAt,
      solveMs: awarded.solveMs,
      submissionId: String(submission.id),
      title: submission.title,
      leetcodeUrl: target.url,
      pointsAwarded: claimedNow ? awarded.total : 0,
      pointsBreakdown: awarded,
      scores,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    console.error("leetcode/verify error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 },
    );
  }
}
