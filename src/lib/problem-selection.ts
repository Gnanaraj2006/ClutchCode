import type { SupabaseClient } from "@supabase/supabase-js";
import { expandTopicFilters, isSelectableLeetCodeProblem } from "@/lib/leetcode";
import type { DifficultyMode, Problem } from "@/lib/types";

export type ProblemSelectionResult =
  | { problems: Problem[]; error: null; relaxed: boolean }
  | { problems: null; error: string; relaxed: boolean };

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Picks `problemCount` verified LeetCode problems, progressively relaxing
 * topics and difficulty if a very narrow filter cannot satisfy the request.
 * Every candidate is checked with `isSelectableLeetCodeProblem` so no broken,
 * premium, or synthetic drill problem is ever assigned to a battle.
 */
export async function selectMatchProblems(
  admin: SupabaseClient,
  params: {
    difficultyMode: DifficultyMode;
    topics: string[];
    problemCount: number;
    excludeIds?: Iterable<string>;
  },
): Promise<ProblemSelectionResult> {
  const baseDifficulty = params.difficultyMode === "MIXED" ? null : params.difficultyMode;
  const expandedTopics = expandTopicFilters(params.topics);
  const exclude = new Set(params.excludeIds ?? []);

  const stages: Array<{ difficulty: string | null; topics: string[] }> = [
    { difficulty: baseDifficulty, topics: expandedTopics },
    { difficulty: baseDifficulty, topics: [] },
    { difficulty: null, topics: expandedTopics },
    { difficulty: null, topics: [] },
  ];

  const seen = new Set<string>();
  const uniqueStages = stages.filter((stage) => {
    const key = `${stage.difficulty ?? "ANY"}|${stage.topics.join(",")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  let lastFound = 0;
  for (let index = 0; index < uniqueStages.length; index++) {
    const stage = uniqueStages[index];
    let query = admin.from("problems").select("*").eq("is_active", true);
    if (stage.difficulty) query = query.eq("difficulty", stage.difficulty);
    if (stage.topics.length > 0) query = query.overlaps("topics", stage.topics);

    const { data, error } = await query.limit(1000);
    if (error) {
      return { problems: null, error: `Failed to fetch problems: ${error.message}`, relaxed: false };
    }

    const valid = ((data ?? []) as Problem[]).filter(isSelectableLeetCodeProblem);
    lastFound = Math.max(lastFound, valid.length);
    const fresh = exclude.size > 0 ? valid.filter((p) => !exclude.has(p.id)) : valid;
    const pool = fresh.length >= params.problemCount ? fresh : valid;

    if (pool.length >= params.problemCount) {
      return { problems: shuffle([...pool]).slice(0, params.problemCount), error: null, relaxed: index > 0 };
    }
  }

  return {
    problems: null,
    error: `Not enough verified LeetCode problems available (found ${lastFound}, need ${params.problemCount}). Run npm run fetch:leetcode && npm run seed:leetcode.`,
    relaxed: true,
  };
}
