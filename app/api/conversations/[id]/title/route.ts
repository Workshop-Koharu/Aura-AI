import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;
type Context = { params: Promise<{ id: string }> };

function fallbackTitle(value: string) {
  const cleaned = value
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*(안녕(?:하세요)?|하이|hello)[,!?.\s]*/i, "")
    .replace(/[\r\n#>*]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "새 대화";
  const firstSentence = cleaned.split(/[.!?。！？]/)[0]?.trim() || cleaned;
  return firstSentence.length > 26 ? firstSentence.slice(0, 25).trimEnd() + "…" : firstSentence;
}

export async function POST(request: Request, context: Context) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "잘못된 대화 ID입니다." }, { status: 400 });
  const { data: owned } = await supabase.from("conversations").select("id,title").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
  if (!owned) return NextResponse.json({ error: "대화를 찾을 수 없습니다." }, { status: 404 });
  if (owned.title && owned.title !== "새 대화") return NextResponse.json({ title: owned.title });

  const body = await request.json().catch(() => ({}));
  const first = typeof body.firstUserMessage === "string" ? body.firstUserMessage.slice(0, 2500) : "";
  const answer = typeof body.assistantMessage === "string" ? body.assistantMessage.slice(0, 500) : "";
  const endpoint = process.env.AURA_MODEL_API_URL;
  const secret = process.env.AURA_GATEWAY_SECRET;
  let title = fallbackTitle(first);

  if (endpoint && secret && first) {
    try {
      const base = endpoint.trim().replace(/\/+$/, "").replace(/\/(health|v1\/models)$/, "");
      const url = base.endsWith("/v1/chat/completions") ? base : base + "/v1/chat/completions";
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
        body: JSON.stringify({
          model: "aura-korean-1.7b",
          messages: [{ role: "user", content: "다음 대화의 핵심 주제를 8~20자의 자연스러운 한국어 제목 하나로 요약해. 사용자 메시지의 주제와 고유명사를 바꾸거나 새 사실을 만들지 마. 중국어·한자·영어 문장·따옴표·설명 없이 제목만 출력해.\n사용자: " + first + "\n답변: " + answer }],
          stream: false, max_tokens: 40, temperature: 0.1
        }),
        signal: AbortSignal.timeout(12000),
        cache: "no-store"
      });
      if (response.ok) {
        const payload = await response.json();
        const raw = payload.choices?.[0]?.message?.content;
        if (typeof raw === "string") {
          const clean = raw.replace(/[\r\n"'#]/g, "").replace(/[\u3400-\u9fff]/g, "").replace(/^(제목|대화 제목)\s*[:：-]?\s*/, "").trim().slice(0, 28);
          if (clean && !/[.!?。！？]/.test(clean) && clean.length >= 3) title = clean;
        }
      }
    } catch {
      // The deterministic extractive title remains available if the model is slow or unavailable.
    }
  }

  const { error } = await supabase.from("conversations").update({ title, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", auth.user.id).eq("title", "새 대화");
  if (error) return NextResponse.json({ error: "제목을 저장하지 못했습니다." }, { status: 500 });
  return NextResponse.json({ title });
}

export async function PATCH(request: Request, context: Context) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "올바르지 않은 대화 ID입니다." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.replace(/\\s+/g, " ").trim().slice(0, 72) : "";
  if (!title) return NextResponse.json({ error: "대화 제목을 입력해 주세요." }, { status: 400 });
  const { data, error } = await supabase.from("conversations")
    .update({ title, updated_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", auth.user.id).select("id,title").maybeSingle();
  if (error) return NextResponse.json({ error: "대화 제목을 변경하지 못했습니다." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "대화를 찾을 수 없거나 접근 권한이 없습니다." }, { status: 404 });
  return NextResponse.json({ title: data.title }, { headers: { "Cache-Control": "no-store" } });
}
