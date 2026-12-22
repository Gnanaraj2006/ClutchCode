import type { Problem } from "@/lib/types";

export interface LeetCodeTarget {
  slug: string;
  title: string;
  url: string;
}

/**
 * Verified free LeetCode problems shipped in the base seed (`data/problems.json`)
 * whose title, slug, and difficulty match LeetCode exactly.
 */
const VERIFIED_BASE_SLUGS = new Set<string>([
  "two-sum",
  "valid-parentheses",
  "binary-search",
  "maximum-depth-of-binary-tree",
  "container-with-most-water",
  "longest-substring-without-repeating-characters",
  "coin-change",
  "number-of-islands",
  "merge-k-sorted-lists",
  "sliding-window-maximum",
  "trapping-rain-water",
  "minimum-window-substring",
]);

/**
 * Local drill problems mapped to a verified free parent ONLY when displaying
 * legacy/existing matches that already referenced a drill row.
 */
const LEGACY_DRILL_TITLE_MAP: Record<string, string> = {
  "Coin Change": "coin-change",
  "Range Sum Query": "range-sum-query-immutable",
  "Rotate Array Left": "rotate-array",
  "Search Insert Position": "search-insert-position",
  "First Missing Positive": "first-missing-positive",
  "Product of Array Except Self": "product-of-array-except-self",
  "Sliding Window Maximum": "sliding-window-maximum",
  "Trapping Rain Water": "trapping-rain-water",
};

const TOPIC_ALIASES: Record<string, string[]> = {
  Arrays: ["Arrays", "Array"],
  Array: ["Array", "Arrays"],
  "Hash Map": ["Hash Map", "Hash Table", "Hash Function"],
  "Hash Table": ["Hash Table", "Hash Map"],
  Graphs: [
    "Graphs", "Graph", "Graph Theory", "Bipartite Graph", "Directed Acyclic Graph",
    "Topological Sort", "Shortest Path", "Eulerian Path", "Eulerian Circuit",
    "Dijkstra's Algorithm", "Bellman–Ford Algorithm", "Kosaraju's Algorithm",
    "Tarjan's SCC Algorithm",
  ],
  Graph: ["Graph", "Graphs", "Graph Theory"],
  Trees: [
    "Trees", "Tree", "Binary Tree", "Binary Search Tree", "Trie",
    "Segment Tree", "Binary Indexed Tree", "Lowest Common Ancestor",
  ],
  Tree: ["Tree", "Trees", "Binary Tree"],
  Heap: ["Heap", "Heap (Priority Queue)", "Monotonic Queue"],
  "Heap (Priority Queue)": ["Heap (Priority Queue)", "Heap"],
  "Two Pointers": ["Two Pointers"],
  "Sliding Window": ["Sliding Window", "Monotonic Stack"],
  Stack: ["Stack", "Monotonic Stack"],
  "Binary Search": ["Binary Search", "Binary Search Tree"],
  "Dynamic Programming": ["Dynamic Programming", "Memoization", "Knapsack Problem", "0-1 Knapsack", "DP on Trees"],
  String: ["String", "String Matching", "Bracket Sequences", "Z Algorithm"],
  Matrix: ["Matrix", "Sweep Line"],
};

export function expandTopicFilters(topics: string[]): string[] {
  const expanded = new Set<string>();
  for (const topic of topics) {
    const aliases = TOPIC_ALIASES[topic];
    if (aliases) {
      for (const a of aliases) expanded.add(a);
    } else {
      expanded.add(topic);
    }
  }
  return Array.from(expanded);
}

function stripLeadingNumber(title: string): string {
  return title.replace(/^\d+\.\s*/, "").trim();
}

function stripDrillSuffix(title: string): string {
  return title
    .replace(/\s+Drill\s*#\s*\d+\s*$/i, "")
    .replace(/\s+#\s*\d+\s*$/i, "")
    .trim();
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function slugFromUrl(url: string): string | null {
  const match = url.match(/leetcode\.com\/problems\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]).replace(/\/$/, "") : null;
}

export function isDrillProblem(problem: Pick<Problem, "slug" | "title">): boolean {
  return /\bdrill\s*#\s*\d+/i.test(problem.title) || /-\d{3}$/.test(problem.slug);
}

/**
 * True when a problem is safe to select for live LeetCode-verified sprint matches:
 * either it carries a seeded `leetcode_slug` (from migration 0004 + seed:leetcode),
 * or it is one of the verified free base problems. Local drill variations are
 * excluded because many map to nonexistent or paid-only LeetCode slugs or have
 * mismatched difficulties.
 */
export function isSelectableLeetCodeProblem(
  problem: Pick<Problem, "slug" | "title" | "leetcode_slug" | "leetcode_url">,
): boolean {
  if (problem.leetcode_slug && /^[a-z0-9-]+$/.test(problem.leetcode_slug)) {
    return true;
  }
  if (problem.leetcode_url && slugFromUrl(problem.leetcode_url)) {
    return true;
  }
  if (isDrillProblem(problem)) return false;
  // Real LeetCode problems seeded from the official problem list use `lc-<title-slug>`.
  // This keeps them selectable even when migration 0004 columns are absent.
  if (/^lc-[a-z0-9-]+$/.test(problem.slug)) return true;
  return VERIFIED_BASE_SLUGS.has(problem.slug);
}

/** Resolve the real LeetCode problem this arena problem represents. */
export function leetCodeTargetForProblem(
  problem: Pick<Problem, "slug" | "title" | "leetcode_slug" | "leetcode_url">,
): LeetCodeTarget {
  const urlSlug = problem.leetcode_url ? slugFromUrl(problem.leetcode_url) : null;
  const baseTitle = stripDrillSuffix(stripLeadingNumber(problem.title));
  const seededSlug = /^lc-([a-z0-9-]+)$/.exec(problem.slug)?.[1];
  const slug =
    urlSlug
    ?? problem.leetcode_slug
    ?? seededSlug
    ?? (VERIFIED_BASE_SLUGS.has(problem.slug) ? problem.slug : undefined)
    ?? LEGACY_DRILL_TITLE_MAP[baseTitle]
    ?? slugify(baseTitle);

  return {
    slug,
    title: baseTitle,
    url: problem.leetcode_url ?? `https://leetcode.com/problems/${slug}/`,
  };
}

export function normalizeLeetCodeTitle(title: string): string {
  return stripLeadingNumber(title).toLowerCase().replace(/[^a-z0-9]/g, "");
}
