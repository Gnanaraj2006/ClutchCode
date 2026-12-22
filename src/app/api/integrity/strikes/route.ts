import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";

const schema = z.object({ matchId: z.string().uuid() });

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const admin = createAdminClient();
  const { data: player } = await admin
    .from("match_players")
    .select("is_dq")
    .eq("match_id", parsed.data.matchId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!player) return NextResponse.json({ error: "Not a participant" }, { status: 403 });

  const { count } = await admin
    .from("match_violations")
    .select("id", { count: "exact", head: true })
    .eq("match_id", parsed.data.matchId)
    .eq("user_id", user.id);

  const strikes = count ?? 0;
  return NextResponse.json({
    strikes,
    remaining: Math.max(0, 3 - strikes),
    dq: !!player.is_dq,
    serverNow: new Date().toISOString(),
  });
}
