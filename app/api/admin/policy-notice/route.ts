import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminAuthRequest, isAdminApiConfigured } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type AuthUser = { id: string; email?: string | null };
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const VERSION = "2027-01-24";
const CONFIRMATION = "SEND_AURA_POLICY_NOTICE_2027_01_24";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "외부 사이트에서의 요청은 허용되지 않습니다." }, 403);
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) return json({ error: "허용되지 않은 요청입니다." }, 403);
    } catch {
      return json({ error: "요청 출처를 확인할 수 없습니다." }, 403);
    }
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  const ownerEmail = (process.env.ADMIN_OWNER_EMAIL || "").trim().toLowerCase();
  if (authError || !user || user.app_metadata?.aura_role !== "owner" || (ownerEmail && user.email?.toLowerCase() !== ownerEmail)) {
    return json({ error: "소유자 권한이 필요합니다." }, 403);
  }
  if (!isAdminApiConfigured()) return json({ error: "Supabase 관리자 API 설정이 누락되었습니다." }, 503);

  const body = await request.json().catch(() => null) as { confirmation?: string } | null;
  if (body?.confirmation !== CONFIRMATION) return json({ error: "발송 확인 값이 올바르지 않습니다." }, 400);

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return json({ error: "RESEND_API_KEY 환경변수가 설정되지 않았습니다." }, 503);
  const from = process.env.EMAIL_FROM || "Aura AI <admin@koharu.live>";

  const recipients: string[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await adminAuthRequest<{ users: AuthUser[] }>("users?page=" + page + "&per_page=100");
    if (result.error || !result.data) return json({ error: "등록 사용자 목록을 불러오지 못했습니다." }, 502);
    const users = result.data.users || [];
    for (const item of users) {
      const email = item.email?.trim().toLowerCase();
      if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !recipients.includes(email)) recipients.push(email);
    }
    if (users.length < 100) break;
  }
  if (!recipients.length) return json({ error: "발송할 이메일 주소가 없습니다." }, 404);

  const sent: string[] = [];
  const skipped: string[] = [];
  const failed: { email: string; status: number; message: string }[] = [];
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("cf-connecting-ip") || null;
  const userAgent = request.headers.get("user-agent");
  const subject = "Aura AI 이용약관 및 개인정보 처리방침 개정 안내";
  const text = [
    "안녕하세요. Aura AI입니다.",
    "",
    "Aura AI 서비스 이용약관 및 개인정보 처리방침의 개정 사항을 안내드립니다.",
    "개정 문서 시행일: 2026년 12월 27일",
    "",
    "서비스 이용약관: https://aura.koharu.live/terms",
    "개인정보 처리방침: https://aura.koharu.live/privacy",
    "",
    "운영 주체: KCS - Koharu Coding Server",
    "문의: admin@koharu.live",
    "",
    "이 메일은 Aura AI에 등록된 계정에 대한 서비스 정책 안내입니다."
  ].join("\n");
  const html = '<div style="font-family:Arial,Malgun Gothic,sans-serif;line-height:1.7;color:#172033;max-width:640px;margin:auto">' +
    '<h2 style="color:#6d5dfc">Aura AI 정책 개정 안내</h2>' +
    '<p>안녕하세요. Aura AI입니다.</p>' +
    '<p>Aura AI 서비스 이용약관 및 개인정보 처리방침의 개정 사항을 안내드립니다.</p>' +
    '<p><strong>개정 문서 시행일: 2026년 12월 27일</strong></p>' +
    '<p><a href="https://aura.koharu.live/terms">서비스 이용약관 확인</a><br>' +
    '<a href="https://aura.koharu.live/privacy">개인정보 처리방침 확인</a></p>' +
    '<hr><p style="font-size:13px;color:#667085">운영 주체: KCS - Koharu Coding Server<br>' +
    '문의: <a href="mailto:admin@koharu.live">admin@koharu.live</a></p>' +
    '<p style="font-size:12px;color:#98a2b3">이 메일은 Aura AI에 등록된 계정에 대한 서비스 정책 안내입니다.</p></div>';

  for (const email of recipients) {
    const prior = await supabase.from("aura_audit_logs").select("id")
      .eq("action", "policy_notice_email_sent")
      .contains("details", { recipient: email, version: VERSION })
      .limit(1).maybeSingle();
    if (prior.error) return json({ error: "중복 발송 확인에 실패하여 발송을 중단했습니다.", sent: sent.length }, 500);
    if (prior.data) { skipped.push(email); continue; }

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [email], subject, text, html }),
        cache: "no-store"
      });
      const result = await response.json().catch(() => ({})) as { id?: string; message?: string; error?: string };
      if (!response.ok) {
        failed.push({ email, status: response.status, message: result.message || result.error || "Resend 발송 실패" });
        continue;
      }
      sent.push(email);
      const audit = await supabase.from("aura_audit_logs").insert({
        actor_id: user.id, actor_email: user.email ?? null, action: "policy_notice_email_sent",
        category: "admin", ip_address: ip, user_agent: userAgent,
        details: { recipient: email, version: VERSION, resend_id: result.id || null }
      });
      if (audit.error) failed.push({ email, status: 200, message: "메일은 발송됐지만 발송 이력을 저장하지 못했습니다." });
    } catch {
      failed.push({ email, status: 0, message: "메일 서비스 연결에 실패했습니다." });
    }
  }

  return json({
    total: recipients.length, sent: sent.length, skipped: skipped.length, failed,
    message: sent.length + "명 발송, " + skipped.length + "명 중복 제외, " + failed.length + "명 실패"
  }, failed.length ? 207 : 200);
}
