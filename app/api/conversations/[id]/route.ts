import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function ownedConversation(id: string, userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("conversations")
    .select("id").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error || !data) return null;
  return supabase;
}

export async function GET(_request: NextRequest, context: Context) {
  try {
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "잘못된 대화 ID입니다." }, { status: 400 });
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

    const owned = await ownedConversation(id, auth.user.id);
    if (!owned) return NextResponse.json({ error: "대화를 찾을 수 없습니다." }, { status: 404 });

    const { data, error } = await owned.from("messages")
      .select("id,role,content,created_at")
      .eq("conversation_id", id).eq("user_id", auth.user.id)
      .order("created_at", { ascending: true }).limit(200);
    if (error) throw error;
    return NextResponse.json({ messages: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[conversations] read failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "대화를 불러오지 못했습니다." }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "잘못된 대화 ID입니다." }, { status: 400 });
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

    const { error } = await supabase.from("conversations")
      .delete().eq("id", id).eq("user_id", auth.user.id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[conversations] delete failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "대화를 삭제하지 못했습니다." }, { status: 500 });
  }
}
