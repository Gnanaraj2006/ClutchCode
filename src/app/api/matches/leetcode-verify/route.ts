import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { leetcodeVerifySchema } from "@/lib/validators";
import { enforceRateLimit } from "@/lib/rate-limit";
import { finalizeMatch } from "@/lib/finalize";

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
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = leetcodeVerifySchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const { matchId, problemId } = parsed.data;

    const limit = await enforceRateLimit({ userId: user.id, endpoint: "leetcode_verify" });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Please wait ${Math.ceil(limit.retryAfterMs / 1000)}s before verifying again` },
        { status: 429, headers: { "Retry-After": String(Math.ceil(limit.retryAfterMs / 1000)) } },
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
      .select("status, judge_mode, problem_ids, started_at, ends_at")
      .eq("id", matchId)
      .maybeSingle();
    if (!match || match.status !== "ACTIVE") return NextResponse.json({ error: "Match is not active" }, { status: 400 });
    if (match.judge_mode !== "LEETCODE") return NextResponse.json({ error: "This match does not use LeetCode judging" }, { status: 400 });
    if (!(match.problem_ids as string[]).includes(problemId)) {
      return NextResponse.json({ error: "Problem not part of this match" }, { status: 400 });
    }

    const { data: problem } = await admin
      .from("problems")
      .select("leetcode_slug, leetcode_url, title")
      .eq("id", problemId)
      .maybeSingle();
    if (!problem?.leetcode_slug) return NextResponse.json({ error: "Problem has no LeetCode slug" }, { status: 400 });

    const { data: profile } = await admin
      .from("profiles")
      .select("leetcode_handle")
      .eq("id", user.id)
      .maybeSingle();
    const handle = String(profile?.leetcode_handle ?? "").trim();
    if (!handle) {
      return NextResponse.json({ error: "Set your LeetCode username in your profile first" }, { status: 400 });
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
    });
    if (!lcRes.ok) {
      return NextResponse.json({ error: `LeetCode verification unavailable (${lcRes.status})` }, { status: 502 });
    }
    const lcJson = (await lcRes.json()) as {
      errors?: { message: string }[];
      data?: { recentAcSubmissionList?: RecentSubmission[] | null };
    };
    if (lcJson.errors?.length) {
      return NextResponse.json({ error: lcJson.errors[0]?.message ?? "LeetCode verification failed" }, { status: 502 });
    }

    const startMs = new Date(match.started_at as string).getTime();
    const endMs = match.ends_at ? new Date(match.ends_at as string).getTime() : Date.now();
    const submission = (lcJson.data?.recentAcSubmissionList ?? []).find((s) => {
      if (s.titleSlug !== problem.leetcode_slug) return false;
      const ts = Number(s.timestamp) * 1000;
      // Small skew allowance for clock differences.
      return ts >= startMs - 5000 && ts <= endMs + 5000;
    });

    if (!submission) {
      return NextResponse.json(
        { error: `No accepted LeetCode submission for "${problem.title}" was found during this match window.` },
        { status: 404 },
      );
    }

    const solvedAtMs = Number(submission.timestamp) * 1000;
    const solvedAt = new Date(solvedAtMs).toISOString();
    const solveMs = Math.max(0, solvedAtMs - startMs);

    const { data: pr } = await admin
      .from("match_problem_results")
      .select("*")
      .eq("match_id", matchId)
      .eq("problem_id", problemId)
      .eq("team", player.team)
      .maybeSingle();

    if (!pr) return NextResponse.json({ error: "Problem result row not found" }, { status: 500 });

    if (!pr.solved_at) {
      const { error: prErr } = await admin
        .from("match_problem_results")
        .update({
          solved_at: solvedAt,
          solved_by_user_id: user.id,
          attempts: (pr.attempts ?? 0) + 1,
          penalty_ms: solveMs,
          verification_method: "LEETCODE_GRAPHQL",
          leetcode_submission_id: String(submission.id),
        })
        .eq("id", pr.id);
      if (prErr) return NextResponse.json({ error: `Failed to record solve: ${prErr.message}` }, { status: 500 });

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
          penalty_ms: Number(mp?.penalty_ms ?? 0) + solveMs,
        })
        .eq("match_id", matchId)
        .eq("user_id", user.id);
    }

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
    if (allSolved) await finalizeMatch(matchId);

    return NextResponse.json({
      ok: true,
      accepted: true,
      alreadySolved: !!pr.solved_at,
      solvedAt,
      submissionId: String(submission.id),
      title: submission.title,
      leetcodeUrl: problem.leetcode_url ?? `https://leetcode.com/problems/${problem.leetcode_slug}/`,
    });
  } catch (err) {
    console.error("leetcode/verify error", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Internal server error" }, { status: 500 });
  }
}
