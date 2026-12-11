import { NextResponse } from "next/server";
import { sanitizeModelOutput } from "@/lib/chat/privacy";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => NextResponse.json(data, {
  status,
  headers: { "Cache-Control": "no-store, max-age=0" }
});

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return json({ error: "요청 형식이 올바르지 않습니다." }, 400); }
  const userMessage = typeof body.userMessage === "string" ? body.userMessage.slice(0, 6000) : "";
  const rawContent = typeof body.content === "string" ? body.content.slice(0, 3_500_000) : "";
  const content = sanitizeModelOutput(rawContent).content;
  const conversationIdValue = typeof body.conversationId === "string" ? body.conversationId : "";
  const sources = Array.isArray(body.sources) ? body.sources.slice(0, 5) : [];
  if (body.saveHistory === false) return json({ conversationId: null, persistenceWarning: false });
  if (!userMessage || !content) return json({ conversationId: null, persistenceWarning: false });
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return json({ conversationId: null, persistenceWarning: false });
    let conversationId = conversationIdValue || null;
    if (conversationId) {
      if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return json({ error: "대화 ID가 올바르지 않습니다." }, 400);
      const { data } = await supabase.from("conversations").select("id").eq("id", conversationId).eq("user_id", auth.user.id).maybeSingle();
      if (!data) return json({ error: "대화를 찾을 수 없습니다." }, 404);
    } else {
      const { data, error } = await supabase.from("conversations").insert({
        user_id: auth.user.id, title: "새 대화", model: "aura-workers-ai"
      }).select("id").single();
      if (error || !data) throw error ?? new Error("conversation_create_failed");
      conversationId = data.id;
    }
    const sourceComment = sources.length
      ? "\n\n<!--AURA_SOURCES:" + Buffer.from(JSON.stringify(sources), "utf8").toString("base64") + "-->"
      : "";
    const { error: insertError } = await supabase.from("messages").insert([
      { conversation_id: conversationId, user_id: auth.user.id, role: "user", content: userMessage },
      { conversation_id: conversationId, user_id: auth.user.id, role: "assistant", content: content + sourceComment }
    ]);
    if (insertError) throw insertError;
    const { error: updateError } = await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId).eq("user_id", auth.user.id);
    if (updateError) throw updateError;
    return json({ conversationId, persistenceWarning: false });
  } catch (error) {
    console.error("[chat] conversation persistence failed", error instanceof Error ? error.name : "unknown");
    return json({ conversationId: null, persistenceWarning: true });
  }
}
