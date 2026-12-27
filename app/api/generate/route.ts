import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "no-store" }
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "이미지 및 음악 생성은 로그인 후 이용할 수 있습니다." }, 401);

  const body = await request.json().catch(() => null) as {
    type?: string;
    prompt?: string;
    instrumental?: boolean;
  } | null;
  const type = body?.type;
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (type !== "image" && type !== "music") return json({ error: "지원하지 않는 생성 유형입니다." }, 400);
  if (!prompt || prompt.length < 2) return json({ error: "생성할 내용을 입력해 주세요." }, 400);
  if (prompt.length > (type === "image" ? 2048 : 2000)) return json({ error: "프롬프트가 너무 깁니다." }, 400);

  const secret = process.env.AURA_GATEWAY_SECRET;
  if (!secret) return json({ error: "미디어 생성 서버의 인증 설정이 누락되었습니다." }, 503);
  const base = (process.env.AURA_MODEL_API_URL || "https://aura-ai-inference.codingexpertleon.workers.dev").trim().replace(/\/+$/, "").replace(/\/(v1\/chat\/completions|chat\/completions|health|v1\/models)$/, "");
  try {
    const response = await fetch(base + "/v1/generate/" + type, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
      body: JSON.stringify({ prompt, instrumental: body?.instrumental !== false }),
      cache: "no-store",
      signal: AbortSignal.timeout(55_000)
    });
    const result = await response.json().catch(() => ({})) as {
      image?: string;
      mimeType?: string;
      audio?: string;
      error?: string;
      model?: string;
    };
    if (!response.ok) return json({ error: result.error || "미디어를 생성하지 못했습니다." }, response.status);
    if (type === "image" && (!result.image || !/^[A-Za-z0-9+/]+={0,2}$/.test(result.image))) return json({ error: "이미지 생성 결과가 올바르지 않습니다." }, 502);
    if (type === "music" && (!result.audio || !/^https:\/\//i.test(result.audio))) return json({ error: "음악 생성 결과가 올바르지 않습니다." }, 502);
    return json(type === "image"
      ? { type, image: result.image, mimeType: result.mimeType || "image/jpeg", model: result.model }
      : { type, audio: result.audio, model: result.model });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return json({ error: timeout ? "생성 시간이 초과되었습니다. 프롬프트를 줄여 다시 시도해 주세요." : "미디어 생성 서버에 연결할 수 없습니다." }, 502);
  }
}
