import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

loadEnv({ path: ".env.local" });
loadEnv();

const lcProblemSchema = z.object({
  slug: z.string().min(2).max(140).regex(/^[a-z0-9-]+$/),
  title: z.string().min(2).max(200),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  topics: z.array(z.string().min(1).max(60)).min(1).max(10),
  statement_markdown: z.string().min(10),
  constraints_markdown: z.string(),
  starter_code: z.object({
    java: z.string(),
    cpp: z.string(),
    python: z.string(),
  }),
  time_limit_ms: z.number().int(),
  memory_limit_mb: z.number().int(),
  is_active: z.boolean(),
  leetcode_slug: z.string().optional(),
  leetcode_url: z.string().optional(),
});

const fileSchema = z.object({ problems: z.array(lcProblemSchema).min(1) });

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Missing Supabase env in .env.local");

  const jsonPath = process.env.LEETCODE_PROBLEMS_JSON_PATH || "data/leetcode-problems.json";
  const resolved = path.resolve(process.cwd(), jsonPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Problems file not found: ${resolved}. Run npm run fetch:leetcode first.`);
  }

  const parsed = fileSchema.parse(JSON.parse(fs.readFileSync(resolved, "utf-8")));
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Migration 0004 adds leetcode_slug/leetcode_url; the base schema does not have
  // them. Detect support once so seeding works on both old and migrated databases.
  const probe = await supabase.from("problems").select("leetcode_slug, leetcode_url").limit(1);
  const hasLeetCodeColumns = !probe.error;
  if (!hasLeetCodeColumns) {
    console.log("Base schema detected (no 0004 columns): deriving LeetCode slugs from `lc-` prefixed slugs.");
  }

  const rows = parsed.problems.map((p) => {
    const base: Record<string, unknown> = {
      slug: p.slug,
      title: p.title,
      difficulty: p.difficulty,
      topics: p.topics,
      statement_markdown: p.statement_markdown,
      constraints_markdown: p.constraints_markdown,
      starter_code: p.starter_code,
      time_limit_ms: p.time_limit_ms,
      memory_limit_mb: p.memory_limit_mb,
      is_active: p.is_active,
    };
    if (hasLeetCodeColumns) {
      base.leetcode_slug = p.leetcode_slug ?? p.slug.replace(/^lc-/, "");
      base.leetcode_url = p.leetcode_url ?? `https://leetcode.com/problems/${p.slug.replace(/^lc-/, "")}/`;
    }
    return base;
  });

  let upserted = 0;
  const batchSize = 100;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const { error } = await supabase
      .from("problems")
      .upsert(batch, { onConflict: "slug" })
      .select("id");
    if (error) throw new Error(`Failed to upsert batch ${i / batchSize + 1}: ${error.message}`);
    upserted += batch.length;
    console.log(`  ...${upserted}/${rows.length}`);
  }

  const counts = { EASY: 0, MEDIUM: 0, HARD: 0 };
  for (const p of parsed.problems) counts[p.difficulty]++;
  console.log(`Done. Upserted ${upserted} LeetCode problems (${counts.EASY} Easy, ${counts.MEDIUM} Medium, ${counts.HARD} Hard).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
