import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { ShieldCheck, Timer, Trophy } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { getSupabasePublicKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

async function getEnabledProviders(): Promise<{ github: boolean; google: boolean }> {
  if (!isSupabaseConfigured()) return { github: false, google: false };
  const url = getSupabaseUrl();
  const key = getSupabasePublicKey();
  if (!url || !key) return { github: false, google: false };
  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { github: false, google: false };
    const data = (await res.json()) as { external?: Record<string, boolean> };
    return {
      github: Boolean(data.external?.github),
      google: Boolean(data.external?.google),
    };
  } catch {
    return { github: false, google: false };
  }
}

export default async function LoginPage() {
  const providers = await getEnabledProviders();

  return (
    <main className="arena-grid relative isolate flex flex-1 items-center justify-center px-4 py-14 sm:px-8">
      <div className="relative grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface/90 shadow-2xl lg:grid-cols-[0.9fr_1.1fr]">
        <div className="hidden flex-col justify-between border-r border-line-soft p-9 lg:flex">
          <div>
            <BrandMark size={34} />
            <p className="eyebrow mt-10">Arena access / 01</p>
            <h1 className="mt-3 text-3xl font-semibold leading-[1.1] tracking-[-0.045em] text-ink">
              Enter the arena.
              <br />
              <span className="text-accent">Prove the solve.</span>
            </h1>
            <p className="mt-4 text-sm leading-6 text-muted">
              Sign in to battle, climb the ladder, and keep a record of every decisive solve.
            </p>
          </div>
          <div className="space-y-3 border-t border-line-soft pt-6">
            {[
              { icon: <Timer size={14} />, text: "Sprints from 15 to 45 minutes" },
              { icon: <ShieldCheck size={14} />, text: "Integrity-enforced arenas" },
              { icon: <Trophy size={14} />, text: "Elo ratings for 1v1 and 2v2" },
            ].map((item) => (
              <div key={item.text} className="mono flex items-center gap-2 text-[11px] text-faint">
                <span className="text-accent">{item.icon}</span> {item.text}
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 sm:p-9">
          <div className="mb-7 lg:hidden">
            <BrandMark size={32} />
            <h1 className="mt-5 text-2xl font-semibold tracking-[-0.04em] text-ink">Enter the arena</h1>
            <p className="mt-1.5 text-sm text-muted">Sign in to battle and climb the ladder.</p>
          </div>
          <Suspense fallback={<div className="text-sm text-muted">Loading...</div>}>
            <LoginForm enabledProviders={providers} />
          </Suspense>
          <p className="mt-6 text-center text-[11px] leading-5 text-faint">
            By continuing, you agree to compete with integrity. Violations are tracked.
          </p>
        </div>
      </div>
    </main>
  );
}
