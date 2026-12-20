import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { selectProblemsSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const parsed = selectProblemsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
    }

    const { difficultyMode, problemCount, topics, excludeProblemIds, excludeUserIds } = parsed.data;
    const admin = createAdminClient();

    // Exclude recently played problems for users in the room (last 20 matches per user)
    const recentProblemIds = new Set<string>(excludeProblemIds);
    const userIdsToCheck = Array.from(new Set([user.id, ...excludeUserIds]));
    if (userIdsToCheck.length > 0) {
      const { data: recentMatches } = await admin
        .from("match_players")
        .select("match_id, matches!inner(problem_ids, created_at)")
        .in("user_id", userIdsToCheck)
        .order("match_id", { ascending: false })
        .limit(50);

      // The join shape from supabase-js can be array/object depending on typing; handle both.
      for (const row of (recentMatches ?? []) as Array<Record<string, unknown>>) {
        const m = row.matches as { problem_ids?: string[] } | { problem_ids?: string[] }[] | null;
        const matchObj = Array.isArray(m) ? m[0] : m;
        for (const pid of matchObj?.problem_ids ?? []) recentProblemIds.add(pid);
      }
    }

    let query = admin
      .from("problems")
      .select("id, slug, title, difficulty, topics")
      .eq("is_active", true);

    if (difficultyMode !== "MIXED") {
      query = query.eq("difficulty", difficultyMode);
    }
    if (topics.length > 0) {
      // Overlaps any of the requested topics
      query = query.overlaps("topics", topics);
    }

    const { data: candidates, error } = await query.limit(1000);
    if (error) {
      console.error("select-problems query error", error);
      return NextResponse.json({ error: "Failed to fetch problems" }, { status: 500 });
    }

    let pool = (candidates ?? []).filter((p) => !recentProblemIds.has(p.id));

    // If exclusion leaves too few, relax exclusion (but keep difficulty/topics filters).
    if (pool.length < problemCount) {
      pool = candidates ?? [];
    }

    if (pool.length < problemCount) {
      return NextResponse.json(
        { error: `Not enough problems available for the selected filters (found ${pool.length}, need ${problemCount})` },
        { status: 400 },
      );
    }

    // Random selection
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const selected = pool.slice(0, problemCount);

    return NextResponse.json({
      problems: selected.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        difficulty: p.difficulty,
        topics: p.topics,
      })),
    });
  } catch (err) {
    console.error("select-problems error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
