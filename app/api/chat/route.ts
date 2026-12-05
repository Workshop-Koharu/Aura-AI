import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validateMessages } from "@/lib/chat/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type ModelPayload = {
  choices?: Array<{ message?: { content?: unknown }; text?: unknown }>;
  response?: unknown;
  output?: unknown;
  message?: unknown;
};

function endpointUrl(value: string) {
  const base = value.trim().replace(/\/+$/, "");
  if (base.endsWith("/v1/chat/completions") || base.endsWith("/chat/completions")) return base;
  return `${base.replace(/\/(health|v1\/models)$/, "")}/v1/chat/completions`;
}

function responseText(payload: ModelPayload): string | null {
  const first = payload.choices?.[0];
  const raw = first?.message?.content ?? first?.text ?? payload.response ?? payload.output ?? payload.message;
  if (typeof raw === "string") return raw.trim() || null;
  if (Array.isArray(raw)) {
    const text = raw.map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
      return "";
    }).join("");
    return text.trim() || null;
  }
  return null;
}

const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, max-age=0" } });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "요청 형식이 올바르지 않습니다." }, 400);
  }

  if (!body || typeof body !== "object") return json({ error: "요청 형식이 올바르지 않습니다." }, 400);
  const record = body as Record<string, unknown>;
  const messages = validateMessages(record.messages);
  if (!messages) return json({ error: "메시지 형식이 올바르지 않습니다." }, 400);

  const endpoint = process.env.AURA_MODEL_API_URL;
  const secret = process.env.AURA_GATEWAY_SECRET;
  if (!endpoint || !secret) return json({ error: "AI 서버가 아직 준비되지 않았습니다." }, 503);

  let supabase: Awaited<ReturnType<typeof createClient>> | null = null;
  let user: { id: string } | null = null;
  try {
    supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) user = { id: data.user.id };
  } catch (error) {
    console.warn("[chat] optional auth unavailable", error instanceof Error ? error.message : "unknown");
  }

  let conversationId: string | null = null;
  const lastUserMessage = messages.at(-1)!;

  if (user && supabase) {
    const requestedId = typeof record.conversationId === "string" ? record.conversationId : null;
    if (requestedId) {
      if (!/^[0-9a-f-]{36}$/i.test(requestedId)) return json({ error: "대화 ID가 올바르지 않습니다." }, 400);
      const { data, error } = await supabase.from("conversations")
        .select("id").eq("id", requestedId).eq("user_id", user.id).maybeSingle();
      if (error || !data) return json({ error: "대화를 찾을 수 없습니다." }, 404);
      conversationId = data.id;
    } else {
      const { data, error } = await supabase.from("conversations")
        .insert({ user_id: user.id, title: "새 대화", model: "aura-korean-1.7b" })
        .select("id").single();
      if (error || !data) {
        console.error("[chat] conversation insert failed", error?.message ?? "empty result");
        return json({ error: "대화를 저장하지 못했습니다." }, 500);
      }
      conversationId = data.id;
    }

    const { error: saveError } = await supabase.from("messages").insert({
      conversation_id: conversationId,
      user_id: user.id,
      role: "user",
      content: lastUserMessage.content
    });
    if (saveError) {
      console.error("[chat] user message insert failed", saveError.message);
      return json({ error: "메시지를 저장하지 못했습니다." }, 500);
    }
  }

  try {
    const upstream = await fetch(endpointUrl(endpoint), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`
      },
      body: JSON.stringify({
        model: "aura-korean-1.7b",
        messages: (() => {
          let budget = 18_000;
          const recent = messages.slice(-16).reverse();
          const compact = [] as Array<{ role: "user" | "assistant"; content: string }>;
          for (const item of recent) {
            if (budget <= 0) break;
            const content = item.content.slice(-Math.min(item.content.length, budget));
            compact.push({ role: item.role, content });
            budget -= content.length;
          }
          const ordered = compact.reverse();
          if (record.reasoningMode === true && ordered.length) {
            const last = ordered[ordered.length - 1];
            if (last.role === "user") last.content += "\n\n[?? ?? ??: ??? ?? ??, ?? ??? ??, ??? ???? ?? ?????. ??? ?? ?? ???? ??? ?? ??? ???? ??, ?? ??? ??? ?????.]";
          }
          return ordered;
        })(),
        stream: false,
        max_tokens: 768,
        temperature: 0.7,
        top_p: 0.85,
        presence_penalty: 0.15
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(58_000)
    });

    const raw = await upstream.text();
    let payload: ModelPayload | null = null;
    try { payload = raw ? JSON.parse(raw) as ModelPayload : null; } catch { /* handled as invalid response */ }

    if (!upstream.ok) {
      console.error("[chat] model request failed", upstream.status, raw.slice(0, 240));
      const message = upstream.status === 401 || upstream.status === 403
        ? "AI 서버 인증 설정을 확인해야 합니다."
        : upstream.status === 429
          ? "AI 서버가 바쁩니다. 잠시 후 다시 시도해 주세요."
          : "AI 서버에서 오류가 발생했습니다.";
      return json({ error: message }, 502);
    }

    const content = payload ? responseText(payload) : null;
    if (!content) {
      console.error("[chat] empty model response", raw.slice(0, 240));
      return json({ error: "AI 서버가 빈 답변을 반환했습니다." }, 502);
    }

    if (user && supabase && conversationId) {
      const { error } = await supabase.from("messages").insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: "assistant",
        content
      });
      if (error) console.error("[chat] assistant message persistence failed", error.message);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId).eq("user_id", user.id);
    }

    return json({ content, conversationId });
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    console.error("[chat] model connection failed", timeout ? "timeout" : error instanceof Error ? error.message : "unknown");
    return json({ error: timeout ? "AI 답변 시간이 초과되었습니다." : "AI 서버에 연결할 수 없습니다." }, 502);
  }
}
