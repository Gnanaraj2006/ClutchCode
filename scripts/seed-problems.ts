import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

// Next.js uses .env.local; load it before the generic .env fallback.
loadEnv({ path: ".env.local" });
loadEnv();

const difficultySchema = z.enum(["EASY", "MEDIUM", "HARD"]);

const seedTestCaseSchema = z.object({
  input: z.string(),
  expected_output: z.string(),
  is_hidden: z.boolean(),
  ordinal: z.number().int().min(0).optional(),
});

const seedProblemSchema = z.object({
  slug: z.string().min(2).max(120).regex(/^[a-z0-9-]+$/),
  title: z.string().min(2).max(200),
  difficulty: difficultySchema,
  topics: z.array(z.string().min(1).max(40)).min(1).max(10),
  statement_markdown: z.string().min(20),
  constraints_markdown: z.string().default(""),
  starter_code: z.object({
    java: z.string().min(1),
    cpp: z.string().min(1),
    python: z.string().min(1),
  }),
  time_limit_ms: z.number().int().min(500).max(10000).default(2000),
  memory_limit_mb: z.number().int().min(64).max(1024).default(256),
  is_active: z.boolean().default(true),
  test_cases: z.array(seedTestCaseSchema).min(2),
});

const seedProblemsFileSchema = z.object({
  problems: z.array(seedProblemSchema).min(1),
});

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  const jsonPath = process.env.PROBLEMS_JSON_PATH || "data/problems.json";
  const resolved = path.resolve(process.cwd(), jsonPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Problems file not found: ${resolved}`);
  }

  const raw = JSON.parse(fs.readFileSync(resolved, "utf-8"));
  const parsed = seedProblemsFileSchema.parse(raw);

  // Check duplicate slugs in file
  const slugs = new Set<string>();
  for (const p of parsed.problems) {
    if (slugs.has(p.slug)) throw new Error(`Duplicate slug in file: ${p.slug}`);
    slugs.add(p.slug);
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  console.log(`Seeding ${parsed.problems.length} problems from ${jsonPath}...`);
  let upserted = 0;

  for (const p of parsed.problems) {
    const { test_cases, ...problem } = p;
    const { data: problemRow, error: problemErr } = await supabase
      .from("problems")
      .upsert(problem, { onConflict: "slug" })
      .select("id")
      .single();

    if (problemErr || !problemRow) {
      throw new Error(`Failed to upsert problem ${p.slug}: ${problemErr?.message}`);
    }

    // Replace test cases for this problem (simple, idempotent)
    const { error: delErr } = await supabase.from("test_cases").delete().eq("problem_id", problemRow.id);
    if (delErr) throw new Error(`Failed to clear test cases for ${p.slug}: ${delErr.message}`);

    const rows = test_cases.map((tc, i) => ({
      problem_id: problemRow.id,
      input: tc.input,
      expected_output: tc.expected_output,
      is_hidden: tc.is_hidden,
      ordinal: tc.ordinal ?? i,
    }));

    const { error: tcErr } = await supabase.from("test_cases").insert(rows);
    if (tcErr) throw new Error(`Failed to insert test cases for ${p.slug}: ${tcErr.message}`);

    upserted++;
    if (upserted % 25 === 0) console.log(`  ...${upserted}/${parsed.problems.length}`);
  }

  console.log(`Done. Upserted ${upserted} problems.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
