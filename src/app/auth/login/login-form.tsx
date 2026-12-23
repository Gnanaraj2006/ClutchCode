"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useSearchParams } from "next/navigation";
import { Mail, Loader2, Eye, EyeOff, ArrowRight, CheckCircle2, XCircle, KeyRound } from "lucide-react";
import { cn, sanitizeNextPath } from "@/lib/utils";

interface EnabledProviders {
  github: boolean;
  google: boolean;
}

function getEmailAuthErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function LoginForm({
  enabledProviders = { github: false, google: false },
}: {
  enabledProviders?: EnabledProviders;
}) {
  const configured = isSupabaseConfigured();
  const supabase = useMemo(() => (configured ? createClient() : null), [configured]);
  const searchParams = useSearchParams();
  const next = sanitizeNextPath(searchParams.get("next"), "/dashboard");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [loading, setLoading] = useState(false);
  const [canResend, setCanResend] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [inboxEmail, setInboxEmail] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const hasAnyOAuth = configured || enabledProviders.github || enabledProviders.google;

  function getRedirectTo(path = next) {
    // Prefer the configured site URL (works on Vercel + locally when set);
    // fall back to the current browser origin for local dev convenience.
    const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
    const origin =
      configured || (typeof window !== "undefined" ? window.location.origin : "");
    return `${origin}/auth/callback?next=${encodeURIComponent(path)}`;
  }

  async function signInWithOAuth(provider: "github" | "google") {
    if (!supabase) {
      setMessage({ type: "error", text: "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and a publishable/anon key." });
      return;
    }
    if (!enabledProviders[provider]) {
      setMessage({
        type: "error",
        text: `${provider === "github" ? "GitHub" : "Google"} sign-in is not enabled in Supabase Auth yet. Use email & password below.`,
      });
      return;
    }
    setLoading(true);
    setMessage(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: getRedirectTo(next) },
    });
    if (error) {
      setMessage({ type: "error", text: error.message });
      setLoading(false);
    }
  }

  async function handleResendConfirmation(targetEmail = (inboxEmail ?? email).trim()) {
    if (!targetEmail || resendCooldown > 0) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: targetEmail, next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not resend confirmation email.");
      setCanResend(false);
      setResendCooldown(60);
      setInboxEmail(targetEmail);
      setMessage({
        type: "success",
        text: data.message ?? "Confirmation email sent. Check your inbox and spam folder.",
      });
    } catch (err: unknown) {
      setMessage({ type: "error", text: getEmailAuthErrorMessage(err, "Could not resend confirmation email.") });
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      setMessage({ type: "error", text: "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and a publishable/anon key." });
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setMessage({ type: "error", text: "Please enter your email address." });
      return;
    }

    setLoading(true);
    setMessage(null);
    setCanResend(false);
    try {
      if (mode === "forgot") {
        const res = await fetch("/api/auth/forgot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email: trimmedEmail }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
        if (!res.ok) throw new Error(data.error ?? "Could not send password reset email.");
        setInboxEmail(trimmedEmail);
        setCanResend(false);
        setResendCooldown(60);
        setMessage({
          type: "success",
          text: data.message ?? "Password reset link sent. Check your email to choose a new password.",
        });
      } else if (mode === "signup") {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email: trimmedEmail, password, next }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          message?: string;
          signedIn?: boolean;
          redirectTo?: string;
        };
        if (!res.ok) {
          if (data.code === "email_delivery_failed" || data.code === "already_exists") {
            setCanResend(true);
            setInboxEmail(trimmedEmail);
            if (data.code === "already_exists") setResendCooldown(0);
          }
          throw new Error(data.error ?? "Could not create account.");
        }
        if (data.signedIn) {
          window.location.href = data.redirectTo ?? next;
          return;
        }
        setInboxEmail(trimmedEmail);
        setCanResend(true);
        setResendCooldown(60);
        setMessage({
          type: "success",
          text: data.message ?? "Check your email to confirm your account, then sign in.",
        });
      } else {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email: trimmedEmail, password, next }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          redirectTo?: string;
        };
        if (!res.ok) {
          if (data.code === "email_not_confirmed") {
            setCanResend(true);
            setInboxEmail(trimmedEmail);
            setResendCooldown(0);
          }
          throw new Error(data.error ?? "Authentication failed.");
        }
        window.location.href = data.redirectTo ?? next;
        return;
      }
    } catch (err: unknown) {
      setMessage({ type: "error", text: getEmailAuthErrorMessage(err, "Authentication failed") });
    } finally {
      setLoading(false);
    }
  }

  const showInbox = inboxEmail !== null && mode !== "signin";

  if (showInbox) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-line-soft bg-surface-2/60 p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
            <Mail size={20} />
          </div>
          <p className="eyebrow">Check your inbox</p>
          <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-ink">
            {mode === "forgot" ? "Reset link sent" : "Confirm your email"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            We sent a {mode === "forgot" ? "password reset" : "confirmation"} link to{" "}
            <span className="font-medium text-ink">{inboxEmail}</span>. Open it to continue.
          </p>
          <p className="mt-2 text-[11px] leading-5 text-faint">
            Don&apos;t see it? Check spam/promotions. The link works on any device.
          </p>
        </div>

        {message && (
          <div className={cn("animate-fade flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-5", message.type === "error" ? "border-negative/25 bg-negative/10 text-negative" : "border-positive/25 bg-positive/10 text-positive")}>
            {message.type === "error" ? <XCircle size={14} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={14} className="mt-0.5 shrink-0" />}
            <span>{message.text}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => handleResendConfirmation(inboxEmail)}
          disabled={loading || resendCooldown > 0}
          className="btn btn-secondary w-full py-3"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
          {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend email"}
        </button>

        <div className="flex items-center justify-between gap-3 text-xs">
          <button
            type="button"
            onClick={() => { setInboxEmail(null); setMessage(null); setCanResend(false); }}
            className="text-muted transition-colors hover:text-ink"
          >
            Use a different email
          </button>
          <button
            type="button"
            onClick={() => { setMode("signin"); setInboxEmail(null); setMessage(null); setCanResend(false); }}
            className="font-semibold text-accent transition-colors hover:underline"
          >
            Back to sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {hasAnyOAuth ? (
        <>
          <div className="flex gap-2">
            {enabledProviders.github && (
              <button type="button" onClick={() => signInWithOAuth("github")} disabled={loading} className="btn btn-secondary flex-1">
                <GitHubIcon /> GitHub
              </button>
            )}
            {configured && (
              <button type="button" onClick={() => signInWithOAuth("google")} disabled={loading} className="btn btn-secondary flex-1">
                <GoogleIcon /> Continue with Google
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-faint">
            <span className="h-px flex-1 bg-line-soft" />
            <span>or use email</span>
            <span className="h-px flex-1 bg-line-soft" />
          </div>
        </>
      ) : (
        <div className="rounded-lg border border-line-soft bg-surface-2/60 px-3 py-2 text-[11px] leading-5 text-muted">
          Sign in with your email and password below.
          <span className="block text-faint">Google/GitHub sign-in can be enabled in Supabase Auth → Providers.</span>
        </div>
      )}

      <form onSubmit={handleEmailAuth} className="space-y-4">
        <label className="block">
          <span className="label">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
            placeholder="you@example.com"
            autoComplete="email"
          />
        </label>

        {mode !== "forgot" && (
          <label className="block">
            <span className="flex items-center justify-between">
              <span className="label mb-0">Password</span>
              {mode === "signin" && (
                <button
                  type="button"
                  onClick={() => { setMode("forgot"); setMessage(null); setCanResend(false); }}
                  className="mb-1.5 text-[11px] font-medium text-muted transition-colors hover:text-accent"
                >
                  Forgot password?
                </button>
              )}
            </span>
            <span className="relative block">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field pr-10"
                placeholder="••••••••"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-faint transition-colors hover:text-ink"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </span>
          </label>
        )}

        {message && (
          <div className={cn("animate-fade flex flex-col gap-2 rounded-lg border px-3 py-2.5 text-xs leading-5", message.type === "error" ? "border-negative/25 bg-negative/10 text-negative" : "border-positive/25 bg-positive/10 text-positive")}>
            <div className="flex items-start gap-2">
              {message.type === "error" ? <XCircle size={14} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={14} className="mt-0.5 shrink-0" />}
              <span>{message.text}</span>
            </div>
            {canResend && (
              <button
                type="button"
                onClick={() => handleResendConfirmation()}
                disabled={loading || resendCooldown > 0}
                className="self-start font-semibold text-accent underline underline-offset-2 disabled:opacity-50"
              >
                {resendCooldown > 0 ? `Resend confirmation email (${resendCooldown}s)` : "Resend confirmation email"}
              </button>
            )}
          </div>
        )}

        <button type="submit" disabled={loading} className="btn btn-primary w-full py-3">
          {loading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : mode === "forgot" ? (
            <KeyRound size={16} />
          ) : (
            <Mail size={16} />
          )}
          {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          <ArrowRight size={14} />
        </button>
      </form>

      <p className="text-center text-xs text-muted">
        {mode === "signin" ? "New to ClutchCode?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setMessage(null);
            setCanResend(false);
          }}
          className="font-semibold text-accent transition-colors hover:underline"
        >
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC5E" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
    </svg>
  );
}
