import { NextResponse } from "next/server";
import { sanitizeModelOutput } from "@/lib/chat/privacy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => NextResponse.json(data, {
  status,
  headers: { "Cache-Control": "no-store, max-age=0" }
});

function jobsUrl(value: string) {
  let base = value.trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  for (const suffix of ["/v1/chat/completions", "/v1/models", "/health"]) {
    if (base.endsWith(suffix)) {
      base = base.slice(0, -suffix.length);
      break;
    }
  }
  return base + "/v1/chat/jobs";
}

export async function GET(request: Request) {
  const jobId = new URL(request.url).searchParams.get("jobId") ?? "";
  if (!/^[0-9a-f]{32}$/i.test(jobId)) return json({ error: "작업 번호가 올바르지 않습니다." }, 400);
  const endpoint = process.env.AURA_MODEL_API_URL;
  const secret = process.env.AURA_GATEWAY_SECRET;
  if (!endpoint || !secret) return json({ error: "AI 서버가 아직 준비되지 않았습니다." }, 503);
  try {
    const upstream = await fetch(jobsUrl(endpoint) + "/" + jobId, {
      headers: { Authorization: "Bearer " + secret },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    if (!upstream.ok) return json({ error: upstream.status === 404 ? "작업이 만료되었어요. 다시 요청해 주세요." : "AI 작업 상태를 확인하지 못했어요." }, upstream.status === 404 ? 404 : 502);
    const result = await upstream.json() as { status?: string; content?: string; error?: string };
    if (result.status === "completed" && typeof result.content === "string") {
      let content = result.content;
      let reasoningSummary = "";
      const match = content.match(/^\s*###\s*(?:추론 요약|검토 요약)\s*\n([\s\S]*?)(?=\n###\s*답변\s*\n|$)/i);
      if (match) {
        reasoningSummary = match[1].trim().slice(0, 6000);
        content = content.replace(match[0], "").replace(/^\s*###\s*답변\s*\n/i, "").trim();
      }
      const safe = sanitizeModelOutput(content);
      return json({ status: "completed", content: safe.content, reasoningSummary: safe.blocked ? "" : reasoningSummary, privacyBlocked: safe.blocked });
    }
    if (result.status === "error") return json({ status: "error", error: result.error || "AI 답변을 생성하지 못했어요." });
    return json({ status: result.status === "running" ? "running" : "queued" });
  } catch {
    return json({ error: "AI 서버에 연결할 수 없습니다." }, 502);
  }
}
