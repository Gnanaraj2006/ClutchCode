import { config as loadEnv } from "dotenv";
import fs from "node:fs";
import path from "node:path";

loadEnv({ path: ".env.local" });
loadEnv();

const QUERY = `
query problemsetQuestionList(
  $categorySlug: String
  $limit: Int
  $skip: Int
  $filters: QuestionListFilterInput
) {
  problemsetQuestionList: questionList(
    categorySlug: $categorySlug
    limit: $limit
    skip: $skip
    filters: $filters
  ) {
    total: totalNum
    questions: data {
      difficulty
      questionFrontendId
      title
      titleSlug
      isPaidOnly
      topicTags { name }
    }
  }
}
`;

interface LeetCodeQuestion {
  difficulty: "Easy" | "Medium" | "Hard";
  questionFrontendId: string;
  title: string;
  titleSlug: string;
  isPaidOnly: boolean;
  topicTags: { name: string }[];
}

const difficultyMap = {
  Easy: "EASY",
  Medium: "MEDIUM",
  Hard: "HARD",
} as const;

// Keep official LeetCode tags and add the arena's canonical topic labels so
// every lobby topic filter finds matching problems reliably.
const TOPIC_CANONICAL: Record<string, string[]> = {
  Array: ["Arrays"],
  "Hash Table": ["Hash Map"],
  "Graph Theory": ["Graphs"],
  Tree: ["Trees"],
  "Binary Tree": ["Trees"],
  "Binary Search Tree": ["Trees", "Binary Search"],
  "Heap (Priority Queue)": ["Heap"],
  "Monotonic Stack": ["Stack", "Sliding Window"],
  "Monotonic Queue": ["Heap", "Sliding Window"],
  "Depth-First Search": ["Graphs"],
  "Breadth-First Search": ["Graphs"],
  Trie: ["Trees", "String"],
  "Segment Tree": ["Trees"],
  "String Matching": ["String"],
  "Bracket Sequences": ["String", "Stack"],
  "Topological Sort": ["Graphs"],
  "Shortest Path": ["Graphs"],
};

function buildTopics(tags: { name: string }[]): string[] {
  const result: string[] = [];
  for (const tag of tags) {
    if (tag.name && !result.includes(tag.name)) result.push(tag.name);
    for (const extra of TOPIC_CANONICAL[tag.name] ?? []) {
      if (!result.includes(extra)) result.push(extra);
    }
  }
  return result.slice(0, 10);
}

async function main() {
  const target = Number(process.env.LEETCODE_PROBLEM_COUNT ?? 650);
  const page = 100;
  const questions: LeetCodeQuestion[] = [];
  let skip = 0;
  let total = 0;

  while (questions.length < target) {
    const res = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://leetcode.com",
      },
      body: JSON.stringify({
        query: QUERY,
        operationName: "problemsetQuestionList",
        variables: { categorySlug: "algorithms", limit: page, skip, filters: {} },
      }),
    });
    if (!res.ok) throw new Error(`LeetCode GraphQL error ${res.status}: ${await res.text()}`);
    const json = (await res.json()) as {
      errors?: { message: string }[];
      data?: {
        problemsetQuestionList?: {
          total: number;
          questions: LeetCodeQuestion[] | null;
        };
      };
    };
    if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
    const list = json.data?.problemsetQuestionList;
    if (!list?.questions?.length) break;
    total = list.total;
    for (const q of list.questions) {
      if (!q.isPaidOnly) questions.push(q);
      if (questions.length >= target) break;
    }
    skip += page;
    if (skip >= total) break;
  }

  const problems = questions.map((q) => {
    const url = `https://leetcode.com/problems/${q.titleSlug}/`;
    return {
      slug: `lc-${q.titleSlug}`,
      title: `${q.questionFrontendId}. ${q.title}`,
      difficulty: difficultyMap[q.difficulty],
      topics: buildTopics(q.topicTags),
      statement_markdown: `Solve [${q.title} on LeetCode](${url}) in DSA Arena mode. Submit accepted code on LeetCode, then return here and click **Verify solve** to score the battle.\n\nLeetCode owns the problem statement and judging for this mode.`,
      constraints_markdown: "Constraints are shown on the LeetCode problem page.",
      starter_code: {
        java: `// Solve on LeetCode: ${url}`,
        cpp: `// Solve on LeetCode: ${url}`,
        python: `# Solve on LeetCode: ${url}`,
      },
      time_limit_ms: 2000,
      memory_limit_mb: 256,
      is_active: true,
      leetcode_slug: q.titleSlug,
      leetcode_url: url,
    };
  });

  const out = path.resolve(process.cwd(), process.env.LEETCODE_PROBLEMS_JSON_PATH || "data/leetcode-problems.json");
  fs.writeFileSync(out, JSON.stringify({ problems }, null, 2));
  console.log(`Fetched ${problems.length} free LeetCode problems to ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
