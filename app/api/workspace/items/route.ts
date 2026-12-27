import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const kinds = new Set(["memory", "skill", "plugin"]);
async function currentUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return { supabase, user: error ? null : user };
}
export async function GET(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind && !kinds.has(kind)) return json({ error: "리소스 종류가 올바르지 않습니다." }, 400);
  let query = supabase.from("aura_workspace_items").select("id,kind,name,description,content,config,enabled,created_at,updated_at").eq("user_id", user.id).order("created_at", { ascending: false });
  if (kind) query = query.eq("kind", kind);
  const { data, error } = await query;
  if (error) return json({ error: "워크스페이스 항목을 불러오지 못했습니다." }, 500);
  return json({ items: data ?? [] });
}
export async function POST(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.kind !== "string" || !kinds.has(body.kind)) return json({ error: "종류가 올바르지 않습니다." }, 400);
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
  const content = typeof body.content === "string" ? body.content.slice(0, 12000) : "";
  const config = body.config && typeof body.config === "object" && !Array.isArray(body.config) ? body.config : {};
  if (!name) return json({ error: "이름을 입력해 주세요." }, 400);
  if ((body.kind === "memory" || body.kind === "skill") && !content.trim()) return json({ error: "내용을 입력해 주세요." }, 400);
  if (body.kind === "plugin") {
    const url = (config as Record<string, unknown>).manifestUrl;
    if (url !== undefined) {
      try {
        const parsed = new URL(String(url));
        if (parsed.protocol !== "https:" || !parsed.hostname.includes(".") || parsed.username || parsed.password || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(parsed.hostname)) throw new Error("invalid");
      } catch { return json({ error: "플러그인 주소는 공개 HTTPS 주소만 사용할 수 있습니다." }, 400); }
    }
  }
  const { data, error } = await supabase.from("aura_workspace_items").insert({ user_id: user.id, kind: body.kind, name, description, content, config, enabled: body.enabled !== false }).select("id,kind,name,description,content,config,enabled,created_at,updated_at").single();
  if (error || !data) return json({ error: "항목을 저장하지 못했습니다." }, 500);
  return json({ item: data }, 201);
}
export async function PATCH(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.id !== "string") return json({ error: "항목 ID가 필요합니다." }, 400);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.name === "string") patch.name = body.name.trim().slice(0, 100);
  if (typeof body.description === "string") patch.description = body.description.trim().slice(0, 500);
  if (typeof body.content === "string") patch.content = body.content.slice(0, 12000);
  if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
  if (body.config && typeof body.config === "object" && !Array.isArray(body.config)) patch.config = body.config;
  const { data, error } = await supabase.from("aura_workspace_items").update(patch).eq("id", body.id).eq("user_id", user.id).select("id,kind,name,description,content,config,enabled,created_at,updated_at").maybeSingle();
  if (error) return json({ error: "항목을 수정하지 못했습니다." }, 500);
  if (!data) return json({ error: "항목을 찾을 수 없습니다." }, 404);
  return json({ item: data });
}
export async function DELETE(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const body = await request.json().catch(() => null) as { id?: unknown } | null;
  if (!body || typeof body.id !== "string") return json({ error: "항목 ID가 필요합니다." }, 400);
  const { data, error } = await supabase.from("aura_workspace_items").delete().eq("id", body.id).eq("user_id", user.id).select("id").maybeSingle();
  if (error) return json({ error: "항목을 삭제하지 못했습니다." }, 500);
  if (!data) return json({ error: "항목을 찾을 수 없습니다." }, 404);
  return json({ success: true });
}
