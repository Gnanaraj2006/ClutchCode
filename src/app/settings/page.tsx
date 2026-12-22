import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { Language } from "@/lib/types";
import { SettingsForm, type SettingsInitial } from "./settings-form";
import { PageHeader } from "@/components/ui";

export default async function SettingsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Supabase is not configured</h1>
        <p className="mt-3 text-sm text-muted">Add your Supabase values to <code className="mono rounded border border-line bg-surface-2 px-1.5 py-0.5 text-accent">.env.local</code> first.</p>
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
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 pt-10 sm:px-8">
      <PageHeader
        eyebrow="Settings / identity"
        title="Player settings."
        description="Update your profile, preferred language, and judging handles."
        actions={initial.username ? <Link href={`/profile/${initial.username}`} className="btn btn-secondary btn-sm">Public profile <ArrowUpRight size={13} /></Link> : undefined}
      />

      <div className="mt-8">
        <SettingsForm initial={initial} />
      </div>

      <div className="mt-5 rounded-xl border border-signal/20 bg-signal/5 p-5 text-sm leading-6 text-muted">
        <strong className="text-signal">LeetCode-link battles:</strong> set your LeetCode username here before joining.
        During these battles, solve the assigned problem on LeetCode, get an Accepted submission, then click
        <strong className="text-ink"> Verify solve</strong> in the arena. Verification uses public recent-accepted data.
      </div>
    </main>
  );
}
