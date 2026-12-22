"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save, CheckCircle2, XCircle } from "lucide-react";
import type { Language } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SectionTitle } from "@/components/ui";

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
    <form onSubmit={handleSubmit} className="panel animate-enter p-6 sm:p-8">
      <SectionTitle index="01" title="Profile" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Display name">
          <input value={form.display_name} onChange={(e) => setField("display_name", e.target.value)} maxLength={50} className="field" placeholder="Your name" />
        </Field>

        <Field label="Preferred language">
          <select value={form.preferred_language} onChange={(e) => setField("preferred_language", e.target.value as Language)} className="field">
            <option value="python">Python</option>
            <option value="cpp">C++</option>
            <option value="java">Java</option>
          </select>
        </Field>

        <Field label="LeetCode username" hint="Username or full profile URL · required for battles" accent>
          <input value={form.leetcode_handle} onChange={(e) => setField("leetcode_handle", e.target.value)} maxLength={200} className="field mono" placeholder="e.g. lee215 or leetcode.com/u/lee215" />
        </Field>

        <Field label="GitHub username">
          <input value={form.github_handle} onChange={(e) => setField("github_handle", e.target.value)} maxLength={39} className="field mono" placeholder="octocat" />
        </Field>

        <Field label="Codeforces handle">
          <input value={form.codeforces_handle} onChange={(e) => setField("codeforces_handle", e.target.value)} maxLength={50} className="field mono" placeholder="handle" />
        </Field>

        <Field label="Bio" hint={`${form.bio.length}/280`}>
          <textarea value={form.bio} onChange={(e) => setField("bio", e.target.value)} maxLength={280} rows={3} className="field resize-none" placeholder="A short bio" />
        </Field>
      </div>

      {message && (
        <p className={cn("animate-fade mt-6 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm", message.ok ? "border-positive/25 bg-positive/10 text-positive" : "border-negative/25 bg-negative/10 text-negative")}>
          {message.ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />} {message.text}
        </p>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line-soft pt-6">
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? "Saving..." : "Save settings"}
        </button>
        <Link href="/dashboard" className="btn btn-ghost">
          <ArrowLeft size={15} /> Back to dashboard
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
      <span className={cn("label", accent && "text-accent")}>{label}</span>
      {children}
      {hint && <span className="mono mt-1.5 block text-[10px] text-faint">{hint}</span>}
    </label>
  );
}
