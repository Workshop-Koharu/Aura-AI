import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import ApiKeyManager from "@/components/api-key-manager";
export const dynamic="force-dynamic";
export default async function ApiKeysPage(){const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/api-keys");return <main className="api-account-page"><header><Link href="/" className="docs-brand"><span className="docs-mark">A</span>Aura</Link><nav><Link href="/docs">API 문서</Link><Link href="/settings">설정</Link></nav></header><section><p className="docs-eyebrow">DEVELOPER CONSOLE</p><h1>API 키</h1><p className="api-account-intro">Aura API에 연결할 키를 만들고 관리하세요. 키는 생성 직후 한 번만 전체 표시됩니다.</p><ApiKeyManager/></section><footer>KCS - Koharu Coding Server</footer></main>;}