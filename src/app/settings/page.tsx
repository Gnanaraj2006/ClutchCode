import { redirect } from "next/navigation";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { Language } from "@/lib/types";
import { SettingsForm, type SettingsInitial } from "./settings-form";

export default async function SettingsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-white">Supabase is not configured</h1>
        <p className="mt-3 text-slate-400">Add your Supabase values to <code className="rounded bg-slate-800 px-1">.env.local</code> first.</p>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login?next=/settings");

  const { data } = await supabase
    .from("profiles")
    .select(
      "username, display_name, bio, preferred_language, github_handle, leetcode_handle, codeforces_handle",
    )
    .eq("id", user.id)
    .maybeSingle();

  const row = (data ?? {}) as Record<string, unknown>;
  const initial: SettingsInitial = {
    username: String(row.username ?? ""),
    display_name: row.display_name ? String(row.display_name) : null,
    bio: row.bio ? String(row.bio) : null,
    preferred_language: (row.preferred_language as Language) ?? "python",
    github_handle: row.github_handle ? String(row.github_handle) : null,
    leetcode_handle: row.leetcode_handle ? String(row.leetcode_handle) : null,
    codeforces_handle: row.codeforces_handle ? String(row.codeforces_handle) : null,
  };

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-white">
            <Settings2 className="text-amber-400" /> Settings
          </h1>
          <p className="mt-1 text-slate-400">Update your profile and judging handles.</p>
        </div>
        {initial.username && (
          <Link href={`/profile/${initial.username}`} className="text-sm text-amber-400 hover:underline">
            View public profile
          </Link>
        )}
      </div>

      <SettingsForm initial={initial} />

      <div className="mt-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm leading-6 text-slate-300">
        <strong className="text-amber-300">LeetCode-link battles:</strong> set your LeetCode username here before joining.
        During a LeetCode battle, solve the assigned problem on LeetCode, get an Accepted submission, then click
        <strong className="text-white"> Verify solve</strong> in the arena. Verification uses LeetCode public recent-accepted data.
      </div>
    </main>
  );
}
