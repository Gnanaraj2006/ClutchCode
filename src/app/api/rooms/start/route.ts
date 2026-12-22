import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureProfile } from "@/lib/supabase/profile";
import { expandTopicFilters, isSelectableLeetCodeProblem } from "@/lib/leetcode";
import type { Problem } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { roomId } = await request.json();
    if (!roomId) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const admin = createAdminClient();
    const { data: room } = await admin.from("rooms").select("*").eq("id", roomId).maybeSingle();
    if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
    if (room.creator_id !== user.id) return NextResponse.json({ error: "Only the creator can start the match" }, { status: 403 });
    if (room.status !== "OPEN") return NextResponse.json({ error: "Room already started or closed" }, { status: 400 });

    const { data: participants } = await admin
      .from("room_participants")
      .select("user_id, team, is_ready")
      .eq("room_id", roomId);

    const expectedPlayers = room.is_team_mode ? 4 : 2;
    if ((participants ?? []).length !== expectedPlayers) {
      return NextResponse.json({ error: `Need exactly ${expectedPlayers} players to start` }, { status: 400 });
    }
    if ((participants ?? []).some((p) => !p.is_ready)) {
      return NextResponse.json({ error: "All players must be ready" }, { status: 400 });
    }

    const alpha = (participants ?? []).filter((p) => p.team === "ALPHA").length;
    const beta = (participants ?? []).filter((p) => p.team === "BETA").length;
    if (alpha !== beta) {
      return NextResponse.json({ error: "Teams must be balanced" }, { status: 400 });
    }

    // Select real, free LeetCode-compatible problems only (exclude local drill rows
    // that may 404, require Premium, or mismatch difficulty on LeetCode).
    // Uses select("*") so optional migration 0004 columns (leetcode_slug/leetcode_url)
    // are picked up automatically when present without failing when absent.
    const userIds = (participants ?? []).map((p) => p.user_id as string);
    let query = admin.from("problems").select("*").eq("is_active", true);
    if (room.difficulty_mode !== "MIXED") query = query.eq("difficulty", room.difficulty_mode);
    const expandedTopics = expandTopicFilters((room.topics as string[]) ?? []);
    if (expandedTopics.length > 0) query = query.overlaps("topics", expandedTopics);
    const { data: candidates, error: pErr } = await query.limit(1000);
    if (pErr || !candidates) {
      console.error("problem selection error", pErr);
      return NextResponse.json({ error: "Failed to select problems" }, { status: 500 });
    }

    const leetcodeCandidates = (candidates as Problem[]).filter((p) =>
      isSelectableLeetCodeProblem(p),
    );

    if (leetcodeCandidates.length < room.problem_count) {
      return NextResponse.json(
        {
          error: `Not enough verified LeetCode problems match your filters (found ${leetcodeCandidates.length}, need ${room.problem_count}). Try broadening difficulty or topics.`,
        },
        { status: 400 },
      );
    }

    const { data: recent } = await admin
      .from("match_players")
      .select("match_id, matches!inner(problem_ids)")
      .in("user_id", userIds)
      .limit(100);
    const recentIds = new Set<string>();
    for (const row of (recent ?? []) as Array<Record<string, unknown>>) {
      const m = row.matches as { problem_ids?: string[] } | { problem_ids?: string[] }[] | null;
      const mo = Array.isArray(m) ? m[0] : m;
      for (const id of mo?.problem_ids ?? []) recentIds.add(id);
    }

    let pool = leetcodeCandidates.filter((p) => !recentIds.has(p.id));
    if (pool.length < room.problem_count) pool = [...leetcodeCandidates];

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const problemIds = pool.slice(0, room.problem_count).map((p) => p.id);

    const now = new Date();
    const endsAt = new Date(now.getTime() + Number(room.duration_minutes) * 60_000);

    const { data: match, error: mErr } = await admin
      .from("matches")
      .insert({
        room_id: room.id,
        mode: room.mode,
        is_team_mode: room.is_team_mode,
        status: "ACTIVE",
        problem_ids: problemIds,
        duration_minutes: room.duration_minutes,
        started_at: now.toISOString(),
        ends_at: endsAt.toISOString(),
      })
      .select()
      .single();

    if (mErr || !match) {
      console.error("create match error", mErr);
      return NextResponse.json({ error: "Failed to create match" }, { status: 500 });
    }

    // Backfill profiles for users created before the signup trigger existed.
    for (const userId of userIds) {
      const { data: existing } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
      if (!existing) {
        const { data: authUserData } = await admin.auth.admin.getUserById(userId);
        const prepared = await ensureProfile(admin, {
          id: userId,
          email: authUserData?.user?.email,
          user_metadata: authUserData?.user?.user_metadata,
        });
        if (!prepared.ok) {
          await admin.from("matches").delete().eq("id", match.id);
          return NextResponse.json({ error: "Failed to prepare a player profile" }, { status: 500 });
        }
      }
    }

    // Snapshot ratings for all players
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, rating_1v1, rating_2v2")
      .in("id", userIds);
    const ratingField = room.is_team_mode ? "rating_2v2" : "rating_1v1";

    const playerRows = (participants ?? []).map((p) => {
      const prof = (profiles ?? []).find((x) => x.id === p.user_id);
      return {
        match_id: match.id,
        user_id: p.user_id,
        team: p.team,
        rating_before: (prof as Record<string, number>)?.[ratingField] ?? 1200,
      };
    });
    const { error: mpErr } = await admin.from("match_players").insert(playerRows);
    if (mpErr) {
      console.error("insert match players error", mpErr);
      await admin.from("matches").delete().eq("id", match.id);
      return NextResponse.json({ error: "Failed to initialize match players" }, { status: 500 });
    }

    // Initialize per-problem per-team results
    const problemResults = problemIds.flatMap((pid) =>
      (["ALPHA", "BETA"] as const).map((team) => ({
        match_id: match.id,
        problem_id: pid,
        team,
        attempts: 0,
        wrong_attempts: 0,
        penalty_ms: 0,
      })),
    );
    const { error: prErr } = await admin.from("match_problem_results").insert(problemResults);
    if (prErr) {
      console.error("insert problem results error", prErr);
      await admin.from("matches").delete().eq("id", match.id);
      return NextResponse.json({ error: "Failed to initialize problem results" }, { status: 500 });
    }

    await admin.from("rooms").update({ status: "IN_MATCH", started_at: now.toISOString() }).eq("id", room.id);

    return NextResponse.json({ matchId: match.id });
  } catch (err) {
    console.error("rooms/start error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
