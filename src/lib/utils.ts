import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMs(ms: number): string {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms == null) return "-";
  if (ms < 1000) return `${ms}ms`;
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function generateRoomCode(length = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/**
 * Accepts a 6-character code, a full `/room/CODE` invite link, or text like
 * "Room code: ABC123" and returns the normalized uppercase code.
 */
export function extractRoomCode(raw: string): string {
  const input = raw.trim();
  if (!input) return "";
  const clean = (value: string) => value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 6);
  const pathMatch = input.match(/\/room\/([^/?#]+)/i);
  if (pathMatch) return clean(pathMatch[1]);
  const queryMatch = input.match(/[?&]code=([^&#]+)/i);
  if (queryMatch) return clean(decodeURIComponent(queryMatch[1]));
  return clean(input);
}

export function normalizeOutput(s: string): string {
  // Normalize line endings and trim trailing whitespace per line, and trim overall.
  return s
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/g, ""))
    .join("\n")
    .trim();
}

export function isServer() {
  return typeof window === "undefined";
}

/**
 * Keep post-auth redirects strictly same-origin relative paths to avoid
 * open redirects and malformed pathname assignments.
 */
export function sanitizeNextPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}
