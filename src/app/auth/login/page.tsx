import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { Swords } from "lucide-react";

export default function LoginPage() {
  return (
    <main className="arena-bg flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Swords size={28} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Enter the <span className="text-amber-400">Arena</span>
          </h1>
          <p className="mt-2 text-slate-400">Sign in to battle, climb the ladder, and prove your DSA skills.</p>
        </div>
        <div className="glass-panel rounded-2xl p-6">
          <Suspense fallback={<div className="text-sm text-slate-400">Loading...</div>}>
            <LoginForm />
          </Suspense>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">
          By continuing, you agree to compete with integrity. Violations are tracked.
        </p>
      </div>
    </main>
  );
}
