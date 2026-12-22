import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { selectProblemsSchema } from "@/lib/validators";
import { selectMatchProblems } from "@/lib/problem-selection";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => null);
    const parsed = selectProblemsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
    }

    const { difficultyMode, problemCount, topics, excludeProblemIds, excludeUserIds } = parsed.data;
    const admin = createAdminClient();

    // Exclude recently played problems for users in the room (last 50 match rows)
    const recentProblemIds = new Set<string>(excludeProblemIds);
    const userIdsToCheck = Array.from(new Set([user.id, ...excludeUserIds]));
    if (userIdsToCheck.length > 0) {
      const { data: recentMatches } = await admin
        .from("match_players")
        .select("match_id, matches!inner(problem_ids, created_at)")
        .in("user_id", userIdsToCheck)
        .order("match_id", { ascending: false })
        .limit(50);

      for (const row of (recentMatches ?? []) as Array<Record<string, unknown>>) {
        const m = row.matches as { problem_ids?: string[] } | { problem_ids?: string[] }[] | null;
        const matchObj = Array.isArray(m) ? m[0] : m;
        for (const pid of matchObj?.problem_ids ?? []) recentProblemIds.add(pid);
      }
    }

    const selection = await selectMatchProblems(admin, {
      difficultyMode,
      topics,
      problemCount,
      excludeIds: recentProblemIds,
    });
    if (selection.error || !selection.problems) {
      return NextResponse.json({ error: selection.error }, { status: 400 });
    }

    return NextResponse.json({
      problems: selection.problems.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        difficulty: p.difficulty,
        topics: p.topics,
      })),
      relaxed: selection.relaxed,
    });
  } catch (err) {
    console.error("select-problems error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
