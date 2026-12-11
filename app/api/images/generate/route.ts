import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function endpointUrl(value: string) {
  let base = value.trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  const chatSuffix = "/v1/chat/completions";
  if (base.endsWith("/v1/images/generations")) return base;
  if (base.endsWith(chatSuffix)) return base.slice(0, -chatSuffix.length) + "/v1/images/generations";
  if (base.endsWith("/health")) base = base.slice(0, -"/health".length);
  if (base.endsWith("/v1/models")) base = base.slice(0, -"/v1/models".length);
  return base + "/v1/images/generations";
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 }); }

  const prompt = body && typeof body === "object" && "prompt" in body && typeof body.prompt === "string"
    ? body.prompt.trim().slice(0, 1200)
    : "";
  if (!prompt) return NextResponse.json({ error: "생성할 이미지 설명을 입력해 주세요." }, { status: 400 });

  const endpoint = process.env.AURA_MODEL_API_URL;
  const secret = process.env.AURA_GATEWAY_SECRET;
  if (!endpoint || !secret) return NextResponse.json({ error: "이미지 생성 서버가 아직 준비되지 않았습니다." }, { status: 503 });

  try {
    const upstream = await fetch(endpointUrl(endpoint), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
      body: JSON.stringify({ prompt }),
      cache: "no-store",
      signal: AbortSignal.timeout(55_000)
    });
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      console.error("[images] upstream failure", upstream.status, detail.slice(0, 250));
      return NextResponse.json({
        error: upstream.status === 429
          ? "오늘의 이미지 생성 무료 사용량에 도달했어요. 사용량이 초기화된 뒤 다시 시도해 주세요."
          : "이미지를 생성하지 못했어요. 잠시 후 다시 시도해 주세요."
      }, { status: upstream.status === 429 ? 429 : 502 });
    }
    const result = await upstream.json() as { image?: unknown; model?: string };
    const prefix = "data:image/png;base64,";
    const imageData = typeof result.image === "string" && result.image.startsWith(prefix)
      ? result.image.slice(prefix.length)
      : "";
    if (!imageData || !/^[A-Za-z0-9+/=]+$/.test(imageData) || imageData.length > 3_200_000) {
      return NextResponse.json({ error: "이미지 모델이 올바른 결과를 반환하지 않았어요." }, { status: 502 });
    }
    return NextResponse.json({ image: prefix + imageData, model: result.model || "flux-1-schnell" }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    console.error("[images] generation request failed", timeout ? "timeout" : "connection_error");
    return NextResponse.json({ error: timeout ? "이미지 생성 시간이 초과됐어요." : "이미지 생성 서버에 연결할 수 없습니다." }, { status: 502 });
  }
}
