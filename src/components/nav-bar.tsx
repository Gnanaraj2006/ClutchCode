import Link from "next/link";
import { Swords, Trophy, LayoutDashboard, LogIn } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { SignOutButton } from "./sign-out-button";

export async function NavBar() {
  let user: { id: string; email?: string } | null = null;
  let profile: { username: string; avatar_url: string | null } | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      user = data.user;
      if (user) {
        const { data: p } = await supabase
          .from("profiles")
          .select("username, avatar_url")
          .eq("id", user.id)
          .maybeSingle();
        profile = p;
      }
    } catch {
      // Supabase not reachable/misconfigured; render logged-out nav.
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Swords size={18} />
          </span>
          <span className="text-lg">
            DSA <span className="text-amber-400">Arena</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1 text-sm">
          <Link
            href="/leaderboard"
            className="flex items-center gap-1.5 rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Trophy size={15} className="text-amber-400" />
            <span className="hidden sm:inline">Leaderboard</span>
          </Link>
          {user ? (
            <>
              <Link
                href="/lobby"
                className="flex items-center gap-1.5 rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <Swords size={15} className="text-cyan-400" />
                <span className="hidden sm:inline">Battle</span>
              </Link>
              <Link
                href="/dashboard"
                className="flex items-center gap-1.5 rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <LayoutDashboard size={15} />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>
              <Link
                href={profile ? `/profile/${profile.username}` : "/dashboard"}
                className="ml-1 flex items-center gap-2 rounded-md px-2 py-1.5 text-slate-200 hover:bg-slate-800"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-700 text-xs font-medium text-amber-300 ring-1 ring-slate-600">
                  {profile?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profile.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" />
                  ) : (
                    (profile?.username?.[0] ?? user.email?.[0] ?? "U").toUpperCase()
                  )}
                </div>
                <span className="hidden max-w-[120px] truncate text-sm md:inline">
                  {profile?.username ?? "Profile"}
                </span>
              </Link>
              <SignOutButton />
            </>
          ) : (
            <Link
              href="/auth/login"
              className="ml-2 inline-flex items-center gap-2 rounded-md bg-amber-500 px-3 py-2 text-sm font-medium text-slate-950 hover:bg-amber-400"
            >
              <LogIn size={15} />
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
