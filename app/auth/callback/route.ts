import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (code) {
    try {
      const supabase = await createClient();
      await supabase.auth.exchangeCodeForSession(code);
    } catch (error) {
      console.error("[auth callback]", error instanceof Error ? error.message : "session exchange failed");
      return NextResponse.redirect(new URL("/login?error=callback", url.origin));
    }
  }
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
