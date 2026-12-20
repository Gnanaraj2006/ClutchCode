"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Maximize2, ShieldAlert, Lock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ViolationType } from "@/lib/types";

interface Props {
  matchId: string;
  disabled?: boolean;
  children: (state: { locked: boolean; strikes: number; remaining: number }) => React.ReactNode;
}

interface Toast { id: number; text: string; tone: "warn" | "danger" }

export function ContestIntegrityGuard({ matchId, disabled = false, children }: Props) {
  const [fullscreen, setFullscreen] = useState(() =>
    typeof document !== "undefined" && !!document.fullscreenElement,
  );
  const [strikes, setStrikes] = useState(0);
  const [remaining, setRemaining] = useState(3);
  const [dqlocked, setDqlocked] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const lastBlurRef = useRef(0);
  const lastHiddenRef = useRef(0);

  const addToast = useCallback((text: string, tone: "warn" | "danger") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const logEvent = useCallback(async (eventType: ViolationType, metadata: Record<string, unknown> = {}) => {
    try {
      const res = await fetch("/api/integrity/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, eventType, metadata }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setStrikes(data.strikes ?? 0);
      setRemaining(data.remaining ?? Math.max(0, 3 - (data.strikes ?? 0)));
      if (data.disqualified) {
        setDqlocked(true);
        addToast("3 strikes — you have been disqualified from this match.", "danger");
        try { await document.exitFullscreen?.(); } catch { /* ignore */ }
      } else if (data.strikes >= 1) {
        addToast(
          `Integrity violation recorded (${data.strikes}/3). ${data.remaining} strike${data.remaining === 1 ? "" : "s"} remaining.`,
          "warn",
        );
      }
    } catch {
      // Network errors: do not grant access without fullscreen.
    }
  }, [matchId, addToast]);

  const requestFullscreen = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      addToast("Fullscreen was blocked by your browser. Allow fullscreen to continue.", "danger");
    }
  }, [addToast]);

  useEffect(() => {
    if (disabled) return;
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [disabled]);

  // Integrity event listeners (only while match is active and not DQ'd)
  useEffect(() => {
    if (disabled || dqlocked || !fullscreen) return;

    const onFullscreenExit = () => {
      if (!document.fullscreenElement) {
        void logEvent("FULLSCREEN_EXIT", { at: new Date().toISOString() });
      }
    };
    const onVisibility = () => {
      if (document.hidden && Date.now() - lastHiddenRef.current > 3000) {
        lastHiddenRef.current = Date.now();
        void logEvent("TAB_HIDDEN", { at: new Date().toISOString() });
      }
    };
    const onBlur = () => {
      if (Date.now() - lastBlurRef.current > 3000) {
        lastBlurRef.current = Date.now();
        void logEvent("WINDOW_BLUR", { at: new Date().toISOString() });
      }
    };
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      void logEvent("CONTEXT_MENU", { at: new Date().toISOString() });
    };
    const onPaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text") ?? "";
      if (text.length > 100) {
        void logEvent("PASTE_ATTEMPT", { length: text.length, at: new Date().toISOString() });
      }
    };

    document.addEventListener("fullscreenchange", onFullscreenExit);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("paste", onPaste, true);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenExit);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("paste", onPaste, true);
    };
  }, [disabled, dqlocked, fullscreen, logEvent]);

  // Load current strike count (persisted server-side; refresh-safe)
  useEffect(() => {
    if (disabled) return;
    fetch("/api/integrity/strikes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setStrikes(d.strikes ?? 0);
          setRemaining(d.remaining ?? 3);
          setDqlocked(!!d.dq);
        }
      })
      .catch(() => {});
  }, [matchId, disabled]);

  const locked = disabled ? false : (!fullscreen || dqlocked);

  return (
    <div className="relative min-h-full">
      <div className={cn("transition", locked && "pointer-events-none select-none blur-[6px]")} aria-hidden={locked}>
        {children({ locked, strikes, remaining })}
      </div>

      {!disabled && locked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 backdrop-blur-sm px-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-slate-900 p-8 text-center shadow-2xl">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              {dqlocked ? <Lock size={30} /> : <Maximize2 size={30} />}
            </div>
            <h2 className="text-2xl font-bold text-white">
              {dqlocked ? "You have been disqualified" : "Enter Fullscreen to Start/Resume"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              {dqlocked
                ? "Three integrity strikes were recorded. Your account is locked out of this battle. You may close this tab."
                : "Fullscreen is required to compete. Exiting fullscreen, switching tabs, or pasting large code will be recorded as a strike. Three strikes result in disqualification."}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-300">
              <ShieldAlert size={16} className="text-amber-400" />
              Strikes: <span className="font-bold text-white">{strikes}/3</span> · Remaining: <span className="font-bold text-white">{remaining}</span>
            </div>
            {!dqlocked && (
              <button onClick={requestFullscreen} className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-semibold text-slate-950 hover:bg-amber-400">
                <Maximize2 size={17} /> Enter fullscreen
              </button>
            )}
          </div>
        </div>
      )}

      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "flex max-w-sm items-start gap-2 rounded-lg border px-4 py-3 text-sm shadow-xl",
              t.tone === "danger"
                ? "border-rose-500/40 bg-rose-950/90 text-rose-100"
                : "border-amber-500/40 bg-amber-950/90 text-amber-100",
            )}
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{t.text}</span>
            <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="pointer-events-auto ml-1 opacity-60 hover:opacity-100"><X size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
