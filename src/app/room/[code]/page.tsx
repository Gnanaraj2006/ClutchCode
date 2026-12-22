"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Copy, Check, ArrowLeftRight, Play, Send, Swords, Loader2, Link2, ArrowUpRight } from "lucide-react";
import { cn, extractRoomCode } from "@/lib/utils";
import type { Room, RoomParticipant, RoomMessage } from "@/lib/types";
import { Avatar, EmptyState, PageHeader, SectionTitle } from "@/components/ui";

function RoomInner() {
  const params = useParams<{ code: string }>();
  const code = extractRoomCode(params.code ?? "");
  const router = useRouter();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [chat, setChat] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push(`/auth/login?next=/room/${code}`); return; }
    setMe(user.id);

    const { data: r } = await supabase.from("rooms").select("*").eq("code", code).maybeSingle();
    if (!r) { setError("Room not found"); setLoading(false); return; }
    setRoom(r as Room);
    if (r.status === "IN_MATCH") {
      const { data: match } = await supabase.from("matches").select("id").eq("room_id", r.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (match) { router.replace(`/battle/${(match as { id: string }).id}`); return; }
    }

    const { data: p } = await supabase
      .from("room_participants")
      .select("*, profile:profiles!room_participants_user_id_fkey(username, avatar_url, rating_1v1, rating_2v2)")
      .eq("room_id", r.id);
    let currentParticipants = (p as RoomParticipant[]) ?? [];

    // Join if not already in room
    if (!currentParticipants.some((x) => x.user_id === user.id)) {
      const res = await fetch("/api/rooms/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Could not join room");
      } else {
        const { data: refreshed } = await supabase
          .from("room_participants")
          .select("*, profile:profiles!room_participants_user_id_fkey(username, avatar_url, rating_1v1, rating_2v2)")
          .eq("room_id", r.id);
        currentParticipants = (refreshed as RoomParticipant[]) ?? currentParticipants;
      }
    }
    setParticipants(currentParticipants);

    const { data: msgs } = await supabase
      .from("room_messages")
      .select("*, profile:profiles!room_messages_user_id_fkey(username, avatar_url)")
      .eq("room_id", r.id)
      .order("created_at", { ascending: true })
      .limit(200);
    setMessages((msgs as RoomMessage[]) ?? []);
    setLoading(false);
  }, [code, router]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  const roomId = room?.id ?? null;

  useEffect(() => {
    if (!isSupabaseConfigured() || !roomId) return;
    const supabase = createClient();
    const channel = supabase.channel(`room:${roomId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "room_participants", filter: `room_id=eq.${roomId}` }, () => {
        void load();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${roomId}` }, (payload) => {
        const incoming = payload.new as RoomMessage;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          // Drop matching optimistic temp message from the same sender.
          const tempIdx = prev.findIndex(
            (m) => m.id.startsWith("temp-") && m.user_id === incoming.user_id && m.message === incoming.message,
          );
          if (tempIdx >= 0) {
            const next = [...prev];
            next[tempIdx] = { ...incoming, profile: next[tempIdx].profile };
            return next;
          }
          return [...prev, incoming];
        });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, (payload) => {
        const updated = payload.new as Room;
        setRoom(updated);
        if (updated.status === "IN_MATCH") {
          supabase.from("matches").select("id").eq("room_id", updated.id).order("created_at", { ascending: false }).limit(1).maybeSingle().then(({ data }) => {
            if (data) router.replace(`/battle/${(data as { id: string }).id}`);
          });
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [roomId, load, router]);

  async function post(path: string, body: unknown) {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function toggleReady() {
    if (!room) return;
    setError("");
    const meParticipant = participants.find((p) => p.user_id === me);
    try {
      await post("/api/rooms/ready", { roomId: room.id, ready: !meParticipant?.is_ready });
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
  }

  async function switchTeam() {
    if (!room) return;
    setError("");
    const meParticipant = participants.find((p) => p.user_id === me);
    try {
      await post("/api/rooms/switch-team", { roomId: room.id, team: meParticipant?.team === "ALPHA" ? "BETA" : "ALPHA" });
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
  }

  async function startMatch() {
    if (!room) return;
    setStarting(true);
    setError("");
    try {
      const data = await post("/api/rooms/start", { roomId: room.id });
      router.push(`/battle/${data.matchId}`);
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to start"); setStarting(false); }
  }

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!room || !chat.trim()) return;
    const text = chat.trim();
    setChat("");
    setMessages((prev) => [...prev, { id: `temp-${Date.now()}`, room_id: room.id, user_id: me ?? "", message: text, created_at: new Date().toISOString() }]);
    try { await post("/api/rooms/message", { roomId: room.id, message: text }); } catch { /* will sync on reload */ }
  }

  async function copyInvite() {
    const link = `${window.location.origin}/room/${code}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const el = document.createElement("textarea");
      el.value = link;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) return <main className="mx-auto flex flex-1 items-center justify-center text-muted"><Loader2 className="mr-2 animate-spin" size={18} /> Loading room...</main>;
  if (error && !room) return <main className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-2xl font-semibold text-ink">Room unavailable</h1><p className="mt-2 text-negative">{error}</p></main>;
  if (!room) return null;

  const expected = room.is_team_mode ? 4 : 2;
  const filled = participants.length >= expected;
  const allReady = participants.length === expected && participants.every((p) => p.is_ready);
  const isCreator = participants.find((p) => p.user_id === me)?.is_creator;
  const alpha = participants.filter((p) => p.team === "ALPHA");
  const beta = participants.filter((p) => p.team === "BETA");
  const meReady = participants.find((p) => p.user_id === me)?.is_ready;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-16 pt-10 sm:px-8">
      <PageHeader
        eyebrow={`Room / ${code} · ${room.is_team_mode ? "2V2" : "1V1"}`}
        title={<span className="flex flex-wrap items-baseline gap-3">Waiting room <span className="mono text-accent">{code}</span></span>}
        description={`${room.mode.replace("SPRINT_", "Sprint ")} · ${room.duration_minutes} minutes · ${room.problem_count} problem${room.problem_count > 1 ? "s" : ""}`}
        actions={
          <button onClick={copyInvite} className="btn btn-secondary">
            {copied ? <Check size={15} className="text-positive" /> : <Copy size={15} />}
            {copied ? "Link copied" : "Copy invite link"} <ArrowUpRight size={13} />
          </button>
        }
      />

      {error && <div className="animate-fade mt-6 rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-[#ff9a9f]">{error}</div>}

      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <section className="panel p-5 sm:p-6">
            <SectionTitle index="01" title="Roster" action={{ href: "/lobby", label: "Back to lobby" }} />
            <div className="flex items-center justify-between gap-3 border-b border-line-soft pb-4">
              <span className="eyebrow">{participants.length} / {expected} players connected</span>
              <span className={cn("mono flex items-center gap-2 text-[10px]", filled ? "text-positive" : "text-signal")}>
                <span className={cn("h-1.5 w-1.5 rounded-full", filled ? "bg-positive" : "bg-signal")} /> {filled ? "ROSTER FULL" : "AWAITING PLAYERS"}
              </span>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <TeamColumn title="Team Alpha" side="alpha" team={alpha} expected={room.is_team_mode ? 2 : 1} me={me} />
              <TeamColumn title={room.is_team_mode ? "Team Beta" : "Opponent"} side="beta" team={beta} expected={room.is_team_mode ? 2 : 1} me={me} />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line-soft pt-5">
              <button onClick={toggleReady} className={cn("btn", meReady ? "btn-secondary" : "btn-primary")}>
                {meReady ? <Check size={15} /> : <Swords size={15} />}
                {meReady ? "Not ready" : "Ready up"}
              </button>
              {room.is_team_mode && (
                <button onClick={switchTeam} className="btn btn-secondary">
                  <ArrowLeftRight size={15} /> Switch team
                </button>
              )}
              {isCreator && (
                <button onClick={startMatch} disabled={!filled || !allReady || starting} className="btn btn-primary ml-auto">
                  {starting ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
                  Start battle
                </button>
              )}
            </div>
            {!filled && <p className="mono mt-3 text-[10px] text-faint">Share the code to fill the remaining seats.</p>}
            {filled && !allReady && <p className="mono mt-3 text-[10px] text-signal">Waiting for all players to ready up.</p>}
          </section>

          <section className="panel flex h-[320px] flex-col p-5 sm:p-6">
            <SectionTitle index="02" title="Lobby chat" />
            <div className="flex-1 space-y-2 overflow-y-auto pr-2">
              {messages.length === 0 && <EmptyState title="No messages yet." hint="Say hello to your opponent." />}
              {messages.map((m) => {
                const senderName =
                  m.profile?.username
                  ?? participants.find((p) => p.user_id === m.user_id)?.profile?.username
                  ?? "Player";
                return (
                  <div key={m.id} className="animate-fade rounded-md px-2 py-1.5 text-sm odd:bg-surface-2/40">
                    <span className={cn("font-semibold", m.user_id === me ? "text-accent" : "text-alpha")}>{senderName}:</span>{" "}
                    <span className="text-muted">{m.message}</span>
                  </div>
                );
              })}
            </div>
            <form onSubmit={sendChat} className="mt-4 flex gap-2">
              <input value={chat} onChange={(e) => setChat(e.target.value)} placeholder="Message the lobby..." maxLength={500} aria-label="Lobby message" className="field flex-1" />
              <button type="submit" disabled={!chat.trim()} className="btn btn-secondary btn-icon" aria-label="Send message"><Send size={15} /></button>
            </form>
          </section>
        </div>

        <aside className="panel h-fit p-5 lg:sticky lg:top-20">
          <SectionTitle index="03" title="Battle details" />
          <dl className="divide-y divide-line-soft text-sm">
            {[
              ["Mode", room.mode.replace("SPRINT_", "Sprint ")],
              ["Format", room.is_team_mode ? "2v2 Team" : "1v1 Solo"],
              ["Judging", "LeetCode verify"],
              ["Duration", `${room.duration_minutes} minutes`],
              ["Problems", String(room.problem_count)],
              ["Difficulty", room.difficulty_mode],
              ["Topics", room.topics.length ? room.topics.join(", ") : "Any"],
            ].map(([label, value]) => <Row key={label} label={label} value={value} />)}
          </dl>
          <div className="mt-5 rounded-lg border border-accent/20 bg-accent/5 p-3.5 text-xs leading-5 text-muted">
            <Link2 size={14} className="mb-2 text-accent" />
            Share the invite link or six-character code. The room creator starts the battle once everyone is ready.
          </div>
        </aside>
      </div>
    </main>
  );
}

export default function RoomPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-muted">Loading room...</div>}>
      <RoomInner />
    </Suspense>
  );
}

function TeamColumn({
  title,
  side,
  team,
  expected,
  me,
}: {
  title: string;
  side: "alpha" | "beta";
  team: RoomParticipant[];
  expected: number;
  me: string | null;
}) {
  const tone = side === "alpha" ? "text-alpha border-alpha/20 bg-alpha/[0.04]" : "text-beta border-beta/20 bg-beta/[0.04]";
  return (
    <div className={cn("rounded-xl border p-4", tone)}>
      <div className="mono flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
        <span>{title}</span>
        <span className="text-faint">{team.length}/{expected}</span>
      </div>
      <div className="mt-4 space-y-2">
        {Array.from({ length: expected }).map((_, i) => {
          const p = team[i];
          if (!p) {
            return (
              <div key={`empty-${i}`} className="mono flex h-[52px] items-center gap-3 rounded-lg border border-dashed border-line px-3 text-[10px] text-faint">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-line">?</span>
                Open seat
              </div>
            );
          }
          return (
            <div key={p.user_id} className="flex items-center justify-between rounded-lg border border-line-soft bg-canvas/40 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={p.profile?.username ?? "Player"} src={p.profile?.avatar_url} size={30} />
                <div className="min-w-0">
                  <div className="truncate text-sm text-ink">{p.profile?.username ?? "Player"}{p.user_id === me ? <span className="text-faint"> (you)</span> : null}</div>
                  <div className="mono text-[10px] text-faint">{p.is_creator ? "CREATOR" : "PLAYER"}</div>
                </div>
              </div>
              <span className={cn("mono flex items-center gap-1 text-[10px]", p.is_ready ? "text-positive" : "text-faint")}>
                {p.is_ready && <Check size={12} />} {p.is_ready ? "READY" : "WAITING"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-2.5">
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="mono max-w-[60%] text-right text-xs text-ink">{value}</dd>
    </div>
  );
}
