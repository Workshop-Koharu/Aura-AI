import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import SettingsForm from "@/components/settings-form";
export const dynamic = "force-dynamic";
export default async function SettingsPage() {
  const supabase = await createClient(); const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("display_name,locale").eq("id", data.user.id).maybeSingle();
  return <main className="legal-page"><Link href="/">← Aura로 돌아가기</Link><h1>계정 설정</h1><p>계정 프로필과 로그인 정보를 관리합니다.</p><SettingsForm email={data.user.email ?? ""} nickname={profile?.display_name ?? String(data.user.user_metadata?.nickname ?? "")} /></main>;
}
