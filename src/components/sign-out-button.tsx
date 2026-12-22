"use client";

import { LogOut } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      }).catch(() => {});
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await supabase.auth.signOut().catch(() => {});
      }
      router.push("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleSignOut}
      disabled={loading}
      className="btn btn-ghost btn-icon ml-0.5 rounded-md"
      title="Sign out"
      aria-label="Sign out"
    >
      <LogOut size={15} />
    </button>
  );
}
