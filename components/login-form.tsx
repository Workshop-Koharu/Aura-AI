"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LoaderCircle, Mail, Lock, UserRound } from "lucide-react";

const EMAIL_REDIRECT = `${process.env.NEXT_PUBLIC_APP_URL ?? "https://aura.koharu.live"}/auth/callback`;

export default function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const [message, setMessage] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setPendingConfirmation(false);
    try {
      const supabase = createClient();
      if (mode === "signup" && (nickname.trim().length < 2 || nickname.trim().length > 20)) {
        throw new Error("닉네임은 2~20자로 입력해 주세요.");
      }
      const result = mode === "login"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: EMAIL_REDIRECT,
              data: { nickname: nickname.trim(), display_name: nickname.trim() }
            }
          });

      if (result.error) throw result.error;
      if (mode === "login") {
        // Older Aura builds stored profile photos as data URLs in user_metadata.
        // Those values are copied into JWT cookies and can exceed Vercel header limits.
        const legacyAvatar = result.data.user?.user_metadata?.avatar_url;
        if (typeof legacyAvatar === "string" && legacyAvatar.startsWith("data:")) {
          const { error } = await supabase.auth.updateUser({ data: { avatar_url: null } });
          if (error) throw new Error("이전 프로필 이미지 정보를 정리하지 못했습니다. 다시 로그인해 주세요.");
        }
      }
      if (mode === "signup" && !result.data.session) {
        setPendingConfirmation(true);
        setMessage("계정이 생성됐어요. 가입 확인 메일을 보냈습니다. 메일이 도착하지 않으면 아래에서 다시 요청할 수 있어요.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "인증에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    setBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: EMAIL_REDIRECT }
      });
      if (error) throw error;
      setMessage("확인 메일 재전송을 요청했어요. 받은편지함과 스팸함을 확인해 주세요.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "확인 메일을 다시 보내지 못했어요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="login-form" onSubmit={(event) => void submit(event)}>
      {mode === "signup" && <>
        <label htmlFor="nickname">닉네임</label>
        <div className="auth-input"><UserRound size={17} /><input id="nickname" type="text" autoComplete="nickname" minLength={2} maxLength={20} required value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="사용할 닉네임" /></div>
      </>}
      <label htmlFor="email">이메일</label>
      <div className="auth-input"><Mail size={17} /><input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></div>
      <label htmlFor="password">비밀번호</label>
      <div className="auth-input"><Lock size={17} /><input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8자 이상" /></div>
      {message && <p className="auth-message" role="status">{message}</p>}
      <button className="auth-submit" type="submit" disabled={busy}>
        {busy ? <LoaderCircle size={18} className="spin" /> : null}
        {mode === "login" ? "로그인" : "계정 만들기"}
      </button>
      {pendingConfirmation && <button className="auth-mode" type="button" onClick={() => void resendConfirmation()} disabled={busy}>확인 메일 다시 보내기</button>}
      <button className="auth-mode" type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setPendingConfirmation(false); setMessage(""); }}>
        {mode === "login" ? "처음이신가요? 계정 만들기" : "이미 계정이 있나요? 로그인"}
      </button>
    </form>
  );
}

