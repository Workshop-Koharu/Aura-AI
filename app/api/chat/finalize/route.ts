import { NextResponse } from "next/server";
import { sanitizeModelOutput } from "@/lib/chat/privacy";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => NextResponse.json(data, {
  status,
  headers: { "Cache-Control": "no-store, max-age=0" }
});

async function saveAutomaticMemory(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, text: string) {
  const value = text.replace(/\s+/g, " ").trim().slice(0, 500);
  if (value.length < 12) return;
  // Save only clear, durable preferences or facts the user explicitly signals.
  const intent = /(?:기억해|기억해줘|앞으로.{0,30}(?:해줘|사용해|답변|기억)|내 취향|나는.{0,35}(?:좋아|선호)|내가.{0,35}선호|내 프로젝트|내 역할|내 이름은|선호하는)/i;
  const sensitive = /(?:비밀번호|password|api[_ -]?key|access token|secret|주민등록|여권번호|계좌번호|전화번호|집 주소|상세 주소|병력|진단|복용약|정신건강|종교|정치 성향|성적 지향|성생활)/i;
  if (!intent.test(value) || sensitive.test(value)) return;

  const { data: existing, error: lookupError } = await supabase.from("aura_workspace_items")
    .select("id,content").eq("user_id", userId).eq("kind", "memory").eq("name", "자동 메모리").maybeSingle();
  if (lookupError) throw lookupError;
  const normalized = value.slice(0, 350);
  const oldContent = typeof existing?.content === "string" ? existing.content : "";
  if (oldContent.includes(normalized)) return;
  const nextContent = [...oldContent.split("\n").filter(Boolean), "- " + normalized].slice(-20).join("\n").slice(-6000);
  if (existing?.id) {
    const { error } = await supabase.from("aura_workspace_items").update({
      content: nextContent, enabled: true, updated_at: new Date().toISOString()
    }).eq("id", existing.id).eq("user_id", userId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("aura_workspace_items").insert({
      user_id: userId, kind: "memory", name: "자동 메모리",
      description: "일반 대화에서 명시적으로 표현한 장기 선호 및 프로젝트 정보",
      content: nextContent, config: {}, enabled: true
    });
    if (error) throw error;
  }
}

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
    try { await saveAutomaticMemory(supabase, auth.user.id, userMessage); }
    catch (memoryError) { console.warn("[chat] automatic memory save failed", memoryError instanceof Error ? memoryError.name : "unknown"); }
    return json({ conversationId, persistenceWarning: false });
  } catch (error) {
    console.error("[chat] conversation persistence failed", error instanceof Error ? error.name : "unknown");
    return json({ conversationId: null, persistenceWarning: true });
  }
}
