import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

loadEnv({ path: ".env.local" });
loadEnv();

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Missing Supabase env in .env.local");

  const jsonPath = process.env.LEETCODE_PROBLEMS_JSON_PATH || "data/leetcode-problems.json";
  const resolved = path.resolve(process.cwd(), jsonPath);
  if (!fs.existsSync(resolved)) throw new Error(`Problems file not found: ${resolved}. Run npm run fetch:leetcode first.`);

  const raw = JSON.parse(fs.readFileSync(resolved, "utf-8")) as {
    problems: Array<Record<string, unknown> & { slug: string }>;
  };
  if (!Array.isArray(raw.problems) || raw.problems.length === 0) throw new Error("No problems in file");

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let upserted = 0;
  for (const p of raw.problems) {
    const { error } = await supabase.from("problems").upsert(p, { onConflict: "slug" });
    if (error) throw new Error(`Failed to upsert ${p.slug}: ${error.message}`);
    upserted++;
    if (upserted % 50 === 0) console.log(`  ...${upserted}/${raw.problems.length}`);
  }

  console.log(`Done. Upserted ${upserted} LeetCode problems.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
