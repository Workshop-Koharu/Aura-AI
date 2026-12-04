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

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const title = typeof body.title === "string" ? body.title.slice(0, 72) : "새 대화";
    const { data, error } = await supabase.from("conversations").insert({ user_id: auth.user.id, title: title || "새 대화", model: "aura-korean-1.7b" }).select("id,title,updated_at").single();
    if (error || !data) throw error ?? new Error("create failed");
    return NextResponse.json({ conversation: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[conversations] create failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "대화를 만들지 못했습니다." }, { status: 500 });
  }
}
