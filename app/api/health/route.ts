import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const endpoint = process.env.AURA_MODEL_API_URL;
  const secret = process.env.AURA_GATEWAY_SECRET;
  const authConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );

  if (!endpoint || !secret) {
    return NextResponse.json(
      { status: "degraded", app: "aura-ai", model: "not_configured", authConfigured },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const base = endpoint.trim().replace(/\/+$/, "")
    .replace(/\/v1\/chat\/completions$/, "")
    .replace(/\/chat\/completions$/, "");

  try {
    const response = await fetch(`${base}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error(`inference health HTTP ${response.status}`);
    const payload = await response.json() as { status?: string; model?: string };
    if (payload.status !== "ok") throw new Error("inference service is not ready");

    return NextResponse.json(
      { status: "ok", app: "aura-ai", model: payload.model ?? "ready", authConfigured },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.warn("[health] inference probe failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json(
      { status: "degraded", app: "aura-ai", model: "unavailable", authConfigured },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
