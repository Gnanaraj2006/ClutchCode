"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import type { Language } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface SettingsInitial {
  username: string;
  display_name: string | null;
  bio: string | null;
  preferred_language: Language;
  github_handle: string | null;
  leetcode_handle: string | null;
  codeforces_handle: string | null;
}

export function SettingsForm({ initial }: { initial: SettingsInitial }) {
  const router = useRouter();
  const [form, setForm] = useState({
    display_name: initial.display_name ?? "",
    bio: initial.bio ?? "",
    preferred_language: initial.preferred_language,
    github_handle: initial.github_handle ?? "",
    leetcode_handle: initial.leetcode_handle ?? "",
    codeforces_handle: initial.codeforces_handle ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function setField<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: form.display_name.trim() || null,
          bio: form.bio,
          preferred_language: form.preferred_language,
          github_handle: form.github_handle.trim() || null,
          leetcode_handle: form.leetcode_handle.trim() || null,
          codeforces_handle: form.codeforces_handle.trim() || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not save settings");
      setMessage({ ok: true, text: "Settings saved." });
      router.refresh();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Could not save settings" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="glass-panel rounded-2xl p-6 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Display name">
          <input
            value={form.display_name}
            onChange={(e) => setField("display_name", e.target.value)}
            maxLength={50}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
            placeholder="Your name"
          />
        </Field>

        <Field label="Preferred language">
          <select
            value={form.preferred_language}
            onChange={(e) => setField("preferred_language", e.target.value as Language)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
          >
            <option value="python">Python</option>
            <option value="cpp">C++</option>
            <option value="java">Java</option>
          </select>
        </Field>

        <Field label="LeetCode username" hint="Required for LeetCode-link battles" accent>
          <input
            value={form.leetcode_handle}
            onChange={(e) => setField("leetcode_handle", e.target.value)}
            maxLength={50}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
            placeholder="e.g. lee215"
          />
        </Field>

        <Field label="GitHub username">
          <input
            value={form.github_handle}
            onChange={(e) => setField("github_handle", e.target.value)}
            maxLength={39}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
            placeholder="octocat"
          />
        </Field>

        <Field label="Codeforces handle">
          <input
            value={form.codeforces_handle}
            onChange={(e) => setField("codeforces_handle", e.target.value)}
            maxLength={50}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
            placeholder="handle"
          />
        </Field>

        <Field label="Bio">
          <textarea
            value={form.bio}
            onChange={(e) => setField("bio", e.target.value)}
            maxLength={280}
            rows={3}
            className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
            placeholder="A short bio"
          />
        </Field>
      </div>

      {message && (
        <p className={cn("mt-5 rounded-lg border px-4 py-3 text-sm", message.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "border-rose-500/30 bg-rose-500/10 text-rose-200")}>
          {message.text}
        </p>
      )}

      <div className="mt-7 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? "Saving..." : "Save settings"}
        </button>
        <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-5 py-2.5 text-sm text-slate-300 hover:bg-slate-800">
          <ArrowLeft size={16} /> Back to dashboard
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  accent,
  children,
}: {
  label: string;
  hint?: string;
  accent?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className={cn("mb-2 block text-xs font-medium uppercase tracking-wider", accent ? "text-amber-400" : "text-slate-400")}>
        {label}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}
