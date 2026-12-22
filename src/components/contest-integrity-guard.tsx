"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Maximize2, ShieldAlert, Lock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { VIOLATION_POINT_PENALTY } from "@/lib/scoring";
import type { ViolationType } from "@/lib/types";

interface ViolationResponse {
  strikes?: number;
  remaining?: number | null;
  disqualified?: boolean;
  matchEnded?: boolean;
  pointDelta?: number;
  opponentDelta?: number;
  penalized?: boolean;
  informational?: boolean;
}

interface Props {
  matchId: string;
  /** arena = fullscreen-lock proctor; leetcode = informational focus telemetry (no DQ). */
  mode?: "arena" | "leetcode";
  onServerTime?: (serverNowIso: string) => void;
  children: (state: { locked: boolean; strikes: number; remaining: number }) => React.ReactNode;
}

interface Toast {
  id: number;
  text: string;
  tone: "warn" | "danger";
}

const FOCUS_COOLDOWN_MS = 4_000;

export function ContestIntegrityGuard({ matchId, mode = "arena", onServerTime, children }: Props) {
  const router = useRouter();
  const isArena = mode === "arena";
  const [fullscreen, setFullscreen] = useState(() =>
    typeof document !== "undefined" && !!document.fullscreenElement,
  );
  const [strikes, setStrikes] = useState(0);
  const [remaining, setRemaining] = useState(3);
  const [dqlocked, setDqlocked] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const lastFocusRef = useRef(0);

  const addToast = useCallback((text: string, tone: "warn" | "danger") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5_000);
  }, []);

  const logEvent = useCallback(
    async (eventType: ViolationType, metadata: Record<string, unknown> = {}) => {
      try {
        const res = await fetch("/api/integrity/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchId,
            eventType,
            metadata: { ...metadata, source: isArena ? "arena_guard" : "leetcode_watch" },
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as ViolationResponse;
        if (data.matchEnded) return;
        setStrikes(data.strikes ?? 0);
        if (data.remaining != null) {
          setRemaining(data.remaining);
        } else if (isArena) {
          setRemaining(Math.max(0, 3 - (data.strikes ?? 0)));
        }
        if (data.disqualified) {
          setDqlocked(true);
          addToast("3 flags — you have been disqualified from this match.", "danger");
          if (isArena) {
            try {
              await document.exitFullscreen?.();
            } catch {
              /* ignore */
            }
          }
          // The server finalizes before responding, so the results page is ready.
          setTimeout(() => router.push(`/results/${matchId}`), 1800);
        } else if (isArena && (data.strikes ?? 0) >= 1) {
          addToast(
            data.penalized
              ? `Flag ${data.strikes}/3 · ${data.pointDelta ?? 0} points to you, ${data.opponentDelta ?? 0} to opponent.`
              : `Flag ${data.strikes}/3 · warning only. Further flags cost ${VIOLATION_POINT_PENALTY} points.`,
            "warn",
          );
        }
      } catch {
        // A network error must never silently grant access in arena mode.
      }
    },
    [matchId, isArena, addToast, router],
  );

  const requestFullscreen = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      addToast("Fullscreen was blocked by your browser. Allow fullscreen to continue.", "danger");
    }
  }, [addToast]);

  // Arena-only fullscreen sync.
  useEffect(() => {
    if (!isArena) return;
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [isArena]);

  // Arena proctor: fullscreen, tab, blur, context menu, large paste.
  useEffect(() => {
    if (!isArena || dqlocked || !fullscreen) return;

    const onFullscreenExit = () => {
      if (!document.fullscreenElement) {
        void logEvent("FULLSCREEN_EXIT", { at: new Date().toISOString() });
      }
    };
    const onVisibility = () => {
      if (document.hidden && Date.now() - lastFocusRef.current > FOCUS_COOLDOWN_MS) {
        lastFocusRef.current = Date.now();
        void logEvent("TAB_HIDDEN", { at: new Date().toISOString() });
      }
    };
    const onBlur = () => {
      if (Date.now() - lastFocusRef.current > FOCUS_COOLDOWN_MS) {
        lastFocusRef.current = Date.now();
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
  }, [isArena, dqlocked, fullscreen, logEvent]);

  // LeetCode mode: switching tabs is required to solve on LeetCode, so only
  // log visibility changes passively (no blur spam, no penalties, no DQ).
  useEffect(() => {
    if (isArena || dqlocked) return;

    const flagFocusLoss = (eventType: ViolationType, detail: Record<string, unknown>) => {
      if (Date.now() - lastFocusRef.current < FOCUS_COOLDOWN_MS) return;
      lastFocusRef.current = Date.now();
      void logEvent(eventType, detail);
    };
    const onVisibility = () => {
      if (document.hidden) flagFocusLoss("TAB_HIDDEN", { hidden: true });
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isArena, dqlocked, logEvent]);

  // Load persisted strike state (refresh-safe) and sync server clock offset.
  useEffect(() => {
    fetch("/api/integrity/strikes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matchId }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (typeof d.serverNow === "string") onServerTime?.(d.serverNow);
        setStrikes(d.strikes ?? 0);
        setRemaining(d.remaining ?? Math.max(0, 3 - (d.strikes ?? 0)));
        setDqlocked(!!d.dq);
      })
      .catch(() => {});
  }, [matchId, onServerTime]);

  const locked = isArena ? !fullscreen || dqlocked : dqlocked;

  return (
    <div className="relative min-h-full">
      <div
        className={cn(
          "transition-[filter,opacity] duration-200",
          locked && "pointer-events-none select-none opacity-40 blur-[6px]",
        )}
        aria-hidden={locked}
      >
        {children({ locked, strikes, remaining })}
      </div>

      {locked && (
        <div className="animate-fade fixed inset-0 z-50 flex items-center justify-center bg-canvas/95 px-4 backdrop-blur-md">
          <div className="panel panel-raised w-full max-w-md p-7 text-center sm:p-9">
            <div className="mono mb-5 flex items-center justify-center gap-2 text-[10px] uppercase tracking-[0.2em] text-faint">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" /> Arena integrity guard
            </div>
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-xl border border-signal/30 bg-signal/10 text-signal">
              {dqlocked ? <Lock size={28} /> : <Maximize2 size={28} />}
            </div>
            <h2 className="text-2xl font-semibold tracking-[-0.035em] text-ink">
              {dqlocked ? "Disqualified" : "Arena locked"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              {dqlocked
                ? "Three integrity flags were recorded. You are locked out of this battle and may close this tab."
                : "Fullscreen is required to compete. Exiting, switching tabs, or pasting large code is recorded as a flag. Three flags end the match."}
            </p>
            <div className="mono mt-6 flex items-center justify-center gap-3 rounded-lg border border-line bg-canvas px-4 py-3 text-[11px] text-muted">
              <ShieldAlert size={15} className="text-signal" />
              FLAGS <span className="font-semibold text-ink">{strikes}/3</span>
              <span className="text-line">/</span>
              LEFT <span className="font-semibold text-ink">{remaining}</span>
            </div>
            {!dqlocked && isArena && (
              <button onClick={requestFullscreen} className="btn btn-primary mt-6 w-full py-3">
                <Maximize2 size={16} /> Enter fullscreen
              </button>
            )}
          </div>
        </div>
      )}

      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[calc(100%-2.5rem)] max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "animate-fade flex items-start gap-2 rounded-lg border px-4 py-3 text-xs shadow-xl backdrop-blur-md",
              t.tone === "danger"
                ? "border-negative/35 bg-[#261014]/95 text-[#ffb3b7]"
                : "border-signal/35 bg-[#241c0c]/95 text-[#ffd79a]",
            )}
          >
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span className="flex-1 leading-5">{t.text}</span>
            <button
              onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}
              className="pointer-events-auto opacity-60 hover:opacity-100"
              aria-label="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
