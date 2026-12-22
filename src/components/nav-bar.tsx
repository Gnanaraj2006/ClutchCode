import Link from "next/link";
import { Trophy, Swords, LayoutDashboard, ArrowUpRight } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Wordmark } from "./brand";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";
import { Avatar } from "./ui";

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
    <header className="sticky top-0 z-40 border-b border-line-soft bg-canvas/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Wordmark />

        <nav className="flex items-center gap-0.5 text-sm" aria-label="Main navigation">
          <Link
            href="/leaderboard"
            aria-label="Leaderboard"
            className="flex items-center gap-2 rounded-md px-2.5 py-2 text-muted transition-colors hover:bg-surface-2 hover:text-ink sm:px-3"
          >
            <Trophy size={15} className="text-signal" />
            <span className="hidden sm:inline">Leaderboard</span>
          </Link>

          {user ? (
            <>
              <Link
                href="/lobby"
                aria-label="Find a battle"
                className="flex items-center gap-2 rounded-md px-2.5 py-2 text-muted transition-colors hover:bg-surface-2 hover:text-ink sm:px-3"
              >
                <Swords size={15} className="text-accent" />
                <span className="hidden sm:inline">Battle</span>
              </Link>
              <Link
                href="/dashboard"
                aria-label="Dashboard"
                className="flex items-center gap-2 rounded-md px-2.5 py-2 text-muted transition-colors hover:bg-surface-2 hover:text-ink sm:px-3"
              >
                <LayoutDashboard size={15} />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>
              <span className="mx-1.5 hidden h-5 w-px bg-line sm:block" />
              <ThemeToggle />
              <Link
                href={profile ? `/profile/${profile.username}` : "/dashboard"}
                aria-label="Your profile"
                className="ml-0.5 flex items-center gap-2 rounded-md p-1 transition-colors hover:bg-surface-2"
              >
                <Avatar name={profile?.username ?? user.email ?? "U"} src={profile?.avatar_url} size={28} />
                <span className="hidden max-w-[110px] truncate text-xs text-ink lg:inline">
                  {profile?.username ?? "Profile"}
                </span>
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <ThemeToggle />
                <Link href="/auth/login" className="btn btn-primary btn-sm ml-1 sm:ml-2">
                  Sign in <ArrowUpRight size={13} />
                </Link>
              </>
            )}
        </nav>
      </div>
    </header>
  );
}
