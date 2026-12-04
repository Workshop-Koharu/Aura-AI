import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import LoginForm from "@/components/login-form";

export const metadata: Metadata = { title: "로그인" };

export default function LoginPage() {
  return (
    <main className="auth-page">
      <Link href="/" className="auth-brand">
        <Image src="/aura-mark.png" alt="Aura" width={38} height={38} priority />
        <span>Aura</span>
      </Link>
      <section className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">YOUR AI SPACE</span>
          <h1>다시 만나서 반가워요</h1>
          <p>로그인하면 대화 기록을 계정에 안전하게 저장할 수 있어요.</p>
        </div>
        <LoginForm />
        <p className="auth-guest">계정 없이도 <Link href="/">Aura와 대화할 수 있어요</Link>.</p>
      </section>
      <footer className="auth-footer">KCS - Koharu Coding Server</footer>
    </main>
  );
}
