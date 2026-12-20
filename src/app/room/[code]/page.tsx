"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Copy, Users, Check, ArrowLeftRight, Play, Send, Swords, Loader2, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Room, RoomParticipant, RoomMessage } from "@/lib/types";

function RoomInner() {
  const params = useParams<{ code: string }>();
  const code = params.code.toUpperCase();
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
      .select("*, profiles!room_participants_user_id_fkey(username, avatar_url, rating_1v1, rating_2v2)")
      .eq("room_id", r.id);
    setParticipants((p as RoomParticipant[]) ?? []);

    // Join if not already in room
    if (!(p ?? []).some((x) => (x as RoomParticipant).user_id === user.id)) {
      const res = await fetch("/api/rooms/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Could not join room");
      }
    }

    const { data: msgs } = await supabase
      .from("room_messages")
      .select("*, profiles!room_messages_user_id_fkey(username, avatar_url)")
      .eq("room_id", r.id)
      .order("created_at", { ascending: true })
      .limit(200);
    setMessages((msgs as RoomMessage[]) ?? []);
    setLoading(false);
  }, [code, router]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !room) return;
    const supabase = createClient();
    const channel = supabase.channel(`room:${room.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "room_participants", filter: `room_id=eq.${room.id}` }, () => load())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${room.id}` }, (payload) => {
        setMessages((prev) => [...prev, payload.new as RoomMessage]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${room.id}` }, (payload) => {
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
  }, [room, load, router]);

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
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) return <main className="mx-auto flex flex-1 items-center justify-center text-slate-400"><Loader2 className="mr-2 animate-spin" size={18} /> Loading room...</main>;
  if (error && !room) return <main className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-2xl font-bold text-white">Room unavailable</h1><p className="mt-2 text-rose-300">{error}</p></main>;
  if (!room) return null;

  const expected = room.is_team_mode ? 4 : 2;
  const filled = participants.length >= expected;
  const allReady = participants.length === expected && participants.every((p) => p.is_ready);
  const isCreator = participants.find((p) => p.user_id === me)?.is_creator;
  const alpha = participants.filter((p) => p.team === "ALPHA");
  const beta = participants.filter((p) => p.team === "BETA");

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Swords size={16} className="text-amber-400" />
            <span>{room.mode.replace("SPRINT_", "Sprint ")} · {room.is_team_mode ? "2v2" : "1v1"} · {room.difficulty_mode}</span>
          </div>
          <h1 className="mt-1 text-3xl font-bold text-white">Room <span className="font-mono tracking-widest text-amber-400">{code}</span></h1>
          <p className="mt-1 text-sm text-slate-400">{room.duration_minutes} min · {room.problem_count} problem{room.problem_count > 1 ? "s" : ""}{room.topics.length > 0 ? ` · ${room.topics.join(", ")}` : ""}</p>
        </div>
        <button onClick={copyInvite} className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 hover:border-amber-500/50">
          {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
          {copied ? "Copied!" : "Copy invite link"}
        </button>
      </div>

      {error && <div className="mb-5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="glass-panel rounded-2xl p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white"><Users size={18} className="text-cyan-400" /> Players ({participants.length}/{expected})</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <TeamColumn title="Team Alpha" color="cyan" team={alpha} me={me} />
              <TeamColumn title={room.is_team_mode ? "Team Beta" : "Opponent"} color="rose" team={beta} me={me} />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button onClick={toggleReady} className={cn("rounded-lg px-5 py-2.5 text-sm font-semibold", participants.find((p) => p.user_id === me)?.is_ready ? "border border-slate-600 bg-slate-800 text-slate-300" : "bg-emerald-500 text-slate-950 hover:bg-emerald-400")}>
                {participants.find((p) => p.user_id === me)?.is_ready ? "Not ready" : "Ready up"}
              </button>
              {room.is_team_mode && (
                <button onClick={switchTeam} className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 hover:border-slate-600">
                  <ArrowLeftRight size={15} /> Switch team
                </button>
              )}
              {isCreator && (
                <button onClick={startMatch} disabled={!filled || !allReady || starting} className="ml-auto flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40">
                  {starting ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
                  Start battle
                </button>
              )}
              {!filled && <span className="text-xs text-slate-500">Waiting for players...</span>}
              {filled && !allReady && <span className="text-xs text-amber-400">Waiting for all players to ready up...</span>}
            </div>
          </section>

          <section className="glass-panel flex h-[320px] flex-col rounded-2xl p-6">
            <h2 className="mb-4 text-lg font-semibold text-white">Lobby chat</h2>
            <div className="flex-1 space-y-2 overflow-y-auto pr-2">
              {messages.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No messages yet. Say hello!</p>}
              {messages.map((m) => (
                <div key={m.id} className="text-sm">
                  <span className={cn("font-semibold", m.user_id === me ? "text-amber-300" : "text-cyan-300")}>{m.profile?.username ?? "Player"}:</span>{" "}
                  <span className="text-slate-300">{m.message}</span>
                </div>
              ))}
            </div>
            <form onSubmit={sendChat} className="mt-4 flex gap-2">
              <input value={chat} onChange={(e) => setChat(e.target.value)} placeholder="Message the lobby..." maxLength={500} className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500" />
              <button type="submit" disabled={!chat.trim()} className="rounded-lg bg-slate-700 px-4 py-2 text-white hover:bg-slate-600 disabled:opacity-40"><Send size={16} /></button>
            </form>
          </section>
        </div>

        <aside className="glass-panel h-fit rounded-2xl p-6">
          <h2 className="mb-4 text-lg font-semibold text-white">Battle details</h2>
          <dl className="space-y-3 text-sm">
            <Row label="Mode" value={room.mode.replace("SPRINT_", "Sprint ")} />
            <Row label="Format" value={room.is_team_mode ? "2v2 Team" : "1v1 Solo"} />
            <Row label="Duration" value={`${room.duration_minutes} minutes`} />
            <Row label="Problems" value={String(room.problem_count)} />
            <Row label="Difficulty" value={room.difficulty_mode} />
            <Row label="Topics" value={room.topics.length ? room.topics.join(", ") : "Any"} />
          </dl>
          <div className="mt-5 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-200/80">
            <Link2 size={14} className="mb-1" />
            <br />
            Share the invite link or 6-character code with your opponent. The room creator starts the battle once everyone is ready.
          </div>
        </aside>
      </div>
    </main>
  );
}

export default function RoomPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-slate-400">Loading room...</div>}>
      <RoomInner />
    </Suspense>
  );
}

function TeamColumn({ title, color, team, me }: { title: string; color: "cyan" | "rose"; team: RoomParticipant[]; me: string | null }) {
  return (
    <div className={cn("rounded-xl border p-4", color === "cyan" ? "border-cyan-500/20 bg-cyan-500/5" : "border-rose-500/20 bg-rose-500/5")}>
      <div className={cn("mb-3 text-sm font-semibold", color === "cyan" ? "text-cyan-300" : "text-rose-300")}>{title}</div>
      <div className="space-y-2">
        {team.length === 0 && <p className="text-xs text-slate-500">Empty slot</p>}
        {team.map((p) => (
          <div key={p.user_id} className="flex items-center justify-between rounded-lg bg-slate-950/50 px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-700 text-xs text-white">
                {p.profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.profile.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" />
                ) : p.profile?.username?.[0]?.toUpperCase() ?? "?"}
              </span>
              <div>
                <div className="text-sm text-white">{p.profile?.username ?? "Player"}{p.user_id === me ? " (you)" : ""}</div>
                <div className="text-[10px] text-slate-500">{p.is_creator ? "Creator" : "Player"}</div>
              </div>
            </div>
            <span className={cn("flex items-center gap-1 text-xs", p.is_ready ? "text-emerald-400" : "text-slate-500")}>
              {p.is_ready && <Check size={13} />} {p.is_ready ? "Ready" : "Waiting"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-slate-400">{label}</dt><dd className="text-right text-white">{value}</dd></div>;
}
