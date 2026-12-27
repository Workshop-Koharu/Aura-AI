import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import SettingsForm from "@/components/settings-form";
import AiSettingsPanel from "@/components/ai-settings-panel";
import WorkspaceManager from "@/components/workspace-manager";
import Image from "next/image";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const meta = data.user.user_metadata ?? {};

  return (
    <main className="settings-shell">
      <aside className="settings-rail">
        <Link href="/" className="settings-brand"><Image src="/aura-mark.png" alt="Aura" width={30} height={30}/>Aura</Link>
        <p className="settings-rail-label">설정</p>
        <a className="settings-nav active" href="#profile">계정 및 프로필</a>
        <a className="settings-nav" href="#security">보안</a>
        <a className="settings-nav" href="#preferences">환경 설정</a>
        <a className="settings-nav" href="#ai-preferences">AI 설정 · 60+</a>
        <nav className="settings-ai-subnav" aria-label="AI 설정 카테고리">
          <a href="#ai-settings-answers">답변</a>
          <a href="#ai-settings-voice">말투와 언어</a>
          <a href="#ai-settings-reasoning">생각과 풀이</a>
          <a href="#ai-settings-search">검색과 출처</a>
          <a href="#ai-settings-coding">코딩</a>
          <a href="#ai-settings-files">파일과 자료</a>
          <a href="#ai-settings-screen">화면</a>
          <a href="#ai-settings-privacy">기록과 개인정보</a>
        </nav>
        <a className="settings-nav" href="#workspace">메모리 · 스킬 · 플러그인</a>
        <a className="settings-nav" href="/api-keys">API 키 관리</a>
        <a className="settings-nav" href="/docs">개발자 문서</a>
        <div className="settings-rail-bottom">
          <Link href="/privacy">개인정보 처리방침</Link>
          <Link href="/terms">이용약관</Link>
          <span>KCS - Koharu Coding Server</span>
        </div>
      </aside>
      <section className="settings-main">
        <header className="settings-header">
          <div><Link href="/" className="settings-back">← Aura로 돌아가기</Link><h1>설정</h1><p>계정과 프로필, 보안 정보를 관리하세요.</p></div>
        </header>
        <SettingsForm email={data.user.email ?? ""} nickname={String(meta.nickname ?? meta.display_name ?? "")} avatarUrl={typeof meta.avatar_url === "string" ? meta.avatar_url : ""}/>
        <AiSettingsPanel/>
        <WorkspaceManager/>
      </section>
    </main>
  );
}
