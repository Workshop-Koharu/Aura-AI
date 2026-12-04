import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ conversations: [] }, { headers: { "Cache-Control": "no-store" } });

    const { data, error } = await supabase.from("conversations")
      .select("id,title,updated_at")
      .eq("user_id", auth.user.id)
      .order("updated_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return NextResponse.json({ conversations: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[conversations] list failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "대화 목록을 불러오지 못했습니다." }, { status: 500 });
  }
}
