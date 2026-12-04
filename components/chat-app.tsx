"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp, LogIn, LogOut, MessageSquare, Plus, Trash2, PanelLeftClose,
  PanelLeftOpen, LoaderCircle, UserRound, X
} from "lucide-react";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type { ChatMessage, ConversationSummary } from "@/lib/chat/types";

type Props = { user: { id: string; email: string | null; nickname: string; avatarUrl: string | null } | null };
function newMessage(role: ChatMessage["role"], content: string): ChatMessage {
  return { id: crypto.randomUUID(), role, content, created_at: new Date().toISOString() };
}

export default function ChatApp({ user }: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notice, setNotice] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const refreshHistory = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch("/api/conversations", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json() as { conversations?: ConversationSummary[] };
      setConversations(data.conversations ?? []);
    } catch {
      setNotice("대화 목록을 불러오지 못했어요.");
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      // This synchronizes remote history after authentication; state changes only after the network response.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void refreshHistory();
    }
  }, [user, refreshHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  const startNewChat = () => {
    setMessages([]);
    setConversationId(null);
    setNotice("");
    router.replace("/");
    inputRef.current?.focus();
  };

  const openConversation = async (id: string) => {
    setLoading(true);
    setNotice("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await response.json() as { messages?: ChatMessage[]; error?: string };
      if (!response.ok) throw new Error(data.error || "대화를 불러오지 못했어요.");
      setConversationId(id);
      router.push(`/?id=${encodeURIComponent(id)}`);
      setMessages(data.messages ?? []);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "대화를 불러오지 못했어요.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    const id = new URLSearchParams(window.location.search).get("id");
    if (id && id !== conversationId && /^[0-9a-f-]{36}$/i.test(id)) queueMicrotask(() => void openConversation(id));
    // Load the private conversation selected by its opaque UUID URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const sendMessage = async (event?: FormEvent) => {
    event?.preventDefault();
    const content = input.trim();
    if (!content || loading) return;

    const nextMessages = [...messages, newMessage("user", content)];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    setNotice("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map(({ role, content: text }) => ({ role, content: text })),
          conversationId
        }),
        cache: "no-store"
      });
      const data = await response.json() as { content?: string; conversationId?: string; error?: string };
      if (!response.ok || !data.content) throw new Error(data.error || "답변을 가져오지 못했어요.");
      if (data.conversationId) {
        setConversationId(data.conversationId);
        router.replace(`/?id=${encodeURIComponent(data.conversationId)}`);
        if (!conversationId) {
          void fetch(`/api/conversations/${encodeURIComponent(data.conversationId)}/title`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ firstUserMessage: content, assistantMessage: data.content }), cache: "no-store"
          }).then(() => refreshHistory());
        }
      }
      setMessages((current) => [...current, newMessage("assistant", data.content!)]);
      if (user) void refreshHistory();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "연결에 실패했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const deleteConversation = async (id: string) => {
    const response = await fetch(`/api/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) {
      setNotice("대화를 삭제하지 못했어요.");
      return;
    }
    if (conversationId === id) { setMessages([]); setConversationId(null); router.replace("/"); }
    await refreshHistory();
  };

  const signOut = async () => {
    const supabase = createSupabaseClient();
    await supabase.auth.signOut();
    router.refresh();
  };

  return (
    <main className={`app-frame ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <Link href="/" className="brand">
            <Image src="/aura-mark.png" alt="Aura" width={34} height={34} priority />
            <span>Aura</span>
          </Link>
          <button className="icon-button sidebar-toggle" onClick={() => setSidebarOpen(false)} aria-label="사이드바 닫기">
            <PanelLeftClose size={18} />
          </button>
        </div>

        <button className="new-chat-button" onClick={startNewChat}>
          <Plus size={17} /> 새 대화
        </button>

        <div className="history-heading">최근 대화</div>
        <div className="history-list">
          {user ? conversations.map((item) => (
            <div className={`history-item ${conversationId === item.id ? "active" : ""}`} key={item.id}>
              <button onClick={() => void openConversation(item.id)} title={item.title}>
                <MessageSquare size={15} />
                <span>{item.title || "새 대화"}</span>
              </button>
              <button className="history-delete" onClick={() => void deleteConversation(item.id)} aria-label="대화 삭제">
                <Trash2 size={14} />
              </button>
            </div>
          )) : (
            <p className="history-empty">로그인하면 대화 기록을 계정에 저장할 수 있어요.</p>
          )}
        </div>

        <div className="sidebar-bottom">
          {user ? (
            <div className="profile-menu-wrap">
              <button className="profile-trigger" onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen}>
                {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={34} height={34} unoptimized className="profile-avatar" /> : <span className="profile-avatar profile-initial">{(user.nickname || "U").slice(0,1).toUpperCase()}</span>}
                <span className="profile-trigger-copy"><strong>{user.nickname || "사용자"}</strong><small>{user.email}</small></span><span className="profile-chevron">⌃</span>
              </button>
              {profileOpen && <div className="profile-popover">
                <div className="profile-popover-head">{user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={34} height={34} unoptimized className="profile-avatar" /> : <span className="profile-avatar profile-initial">{(user.nickname || "U").slice(0,1).toUpperCase()}</span>}<span><strong>{user.nickname || "사용자"}</strong><small>{user.email}</small></span></div>
                <Link className="account-action" href="/settings"><UserRound size={16}/> 설정</Link>
                <button className="account-action" onClick={() => void signOut()}><LogOut size={16}/> 로그아웃</button>
              </div>}
            </div>
          ) : (
            <Link className="account-action login-action" href="/login"><LogIn size={16} /> 로그인</Link>
          )}
          <nav className="creator-label"><Link href="/privacy">개인정보 처리방침</Link> · <Link href="/terms">이용약관</Link><br/>KCS - Koharu Coding Server</nav>
        </div>
      </aside>

      <section className="chat-panel">
        <header className="chat-topbar">
          <div className="topbar-left">
            {!sidebarOpen && <button className="icon-button" onClick={() => setSidebarOpen(true)} aria-label="사이드바 열기"><PanelLeftOpen size={18} /></button>}
            <span className="model-name"><span className="status-dot" /> Aura <span className="model-version">한국어 AI</span></span>
          </div>
          <div className="topbar-right">
            {!user && <Link className="topbar-login" href="/login">로그인 <LogIn size={15} /></Link>}
          </div>
        </header>

        <div className="conversation-scroll">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-mark"><Image src="/aura-mark.png" alt="" width={54} height={54} priority /></div>
              <span className="eyebrow">A NEW KIND OF CONVERSATION</span>
              <h1>무엇이든 물어보세요.</h1>
              <p>Aura가 생각을 정리하고, 배우고, 만드는 일을 함께할게요.</p>
              <div className="prompt-grid">
                {[
                  ["아이디어 정리", "새 프로젝트 아이디어를 같이 구체화해 줘"],
                  ["코드 도움", "복잡한 코드를 단계별로 설명해 줘"],
                  ["새로운 학습", "오늘 배울 만한 흥미로운 주제를 추천해 줘"]
                ].map(([title, prompt]) => (
                  <button className="prompt-card" key={title} onClick={() => setInput(prompt)}>
                    <span>{title}</span><ArrowUp size={15} />
                    <small>{prompt}</small>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="message-list">
              {messages.map((message) => (
                <article className={`message-row ${message.role}`} key={message.id}>
                  {message.role === "assistant" && <div className="assistant-avatar"><Image src="/aura-mark.png" alt="Aura" width={25} height={25} /></div>}
                  <div className="message-content">
                    {message.role === "user" && <div className="message-role">나</div>}
                    <div className="message-text">{message.content}</div>
                  </div>
                </article>
              ))}
              {loading && <div className="message-row assistant"><div className="assistant-avatar"><Image src="/aura-mark.png" alt="Aura" width={25} height={25} /></div><div className="thinking"><span /><span /><span /></div></div>}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="composer-wrap">
          {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="알림 닫기"><X size={14} /></button></div>}
          <form className="composer" onSubmit={(event) => void sendMessage(event)}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Aura에게 메시지 보내기"
              rows={1}
              maxLength={12000}
              aria-label="메시지 입력"
            />
            <div className="composer-bottom">
              <span className="composer-hint">{user ? "대화가 계정에 저장됩니다" : "비로그인 대화 · 기록은 저장되지 않습니다"}</span>
              <button className="send-button" type="submit" disabled={!input.trim() || loading} aria-label="메시지 전송">
                {loading ? <LoaderCircle size={18} className="spin" /> : <ArrowUp size={19} />}
              </button>
            </div>
          </form>
          <p className="disclaimer">Aura는 AI이므로 답변에 오류가 있을 수 있어요. 중요한 정보는 확인해 주세요.</p>
        </div>
      </section>
    </main>
  );
}
