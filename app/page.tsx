import ChatApp from "@/components/chat-app";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  let user: { id: string; email: string | null; nickname: string; avatarUrl: string | null } | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) user = { id: data.user.id, email: data.user.email ?? null, nickname: String(data.user.user_metadata?.nickname ?? data.user.user_metadata?.display_name ?? "사용자"), avatarUrl: typeof data.user.user_metadata?.avatar_url === "string" ? data.user.user_metadata.avatar_url : null };
  } catch {
    // Guest chat is independent from the authentication service.
  }
  return <ChatApp user={user} />;
}
