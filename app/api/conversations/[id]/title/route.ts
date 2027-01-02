import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;
type Context = { params: Promise<{ id: string }> };

const DEFAULT_TITLE = "\uC0C8 \uB300\uD654";

function fallbackTitle(value: string) {
  const cleaned = value
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*(?:\uC548\uB155(?:\uD558\uC138\uC694|\uD574|\uC774)?|hello)[,!?.\s]*/i, "")
    .replace(/[\r\n#>*\x60]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return DEFAULT_TITLE;
  const firstSentence = cleaned.split(/[.!?。！？]/)[0]?.trim() || cleaned;
  return firstSentence.length > 18 ? firstSentence.slice(0, 17).trimEnd() + "…" : firstSentence;
}

function normalizeTitle(value: string) {
  return value
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/[\r\n"'#*_\x60]/g, " ")
    .replace(/[\u3400-\u9fff]/g, "")
    .replace(/^(?:title|제목)\s*[:：-]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 18);
}

export async function POST(request: Request, context: Context) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "\uB85C\uADF8\uC778\uC774 \uD544\uC694\uD569\uB2C8\uB2E4." }, { status: 401 });

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "\uC798\uBABB\uB41C \uB300\uD654 ID\uC785\uB2C8\uB2E4." }, { status: 400 });
  const { data: owned } = await supabase.from("conversations").select("id,title").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
  if (!owned) return NextResponse.json({ error: "\uB300\uD654\uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4." }, { status: 404 });
  if (owned.title && owned.title !== DEFAULT_TITLE) return NextResponse.json({ title: owned.title });

  const body = await request.json().catch(() => ({}));
  const first = typeof body.firstUserMessage === "string" ? body.firstUserMessage.slice(0, 2500) : "";
  const answer = typeof body.assistantMessage === "string" ? body.assistantMessage.slice(0, 500) : "";
  const endpoint = process.env.AURA_MODEL_API_URL;
  const secret = process.env.AURA_GATEWAY_SECRET;
  let title = fallbackTitle(first);

  if (endpoint && secret && first) {
    try {
      const base = endpoint.trim().replace(/\/+$/, "").replace(/\/(health|v1\/models)$/, "");
      const url = base.endsWith("/v1/chat/completions") ? base : base + "/v1/chat/completions";
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
        body: JSON.stringify({
          model: "aura",
          messages: [
            { role: "system", content: "You create concise Korean conversation titles. Output exactly one natural Korean title, 4 to 16 characters when possible. Summarize the actual topic, preserve proper nouns, do not answer the question, and do not add quotes, labels, explanations, markdown, or English unless the topic requires it." },
            { role: "user", content: "\uB2E4\uC74C \uB300\uD654\uC758 \uC8FC\uC81C\uB97C \uD55C\uAD6D\uC5B4 \uC81C\uBAA9 \uD558\uB098\uB85C \uC694\uC57D\uD558\uC138\uC694.\n\uC0AC\uC6A9\uC790: " + first + "\n\uC5B4\uC2DC\uC2A4\uD134\uD2B8: " + answer }
          ],
          max_tokens: 48,
          temperature: 0.1
        }),
        signal: AbortSignal.timeout(12000),
        cache: "no-store"
      });
      if (response.ok) {
        const payload = await response.json() as { choices?: Array<{ message?: { content?: unknown } }> };
        const raw = payload.choices?.[0]?.message?.content;
        if (typeof raw === "string") {
          const clean = normalizeTitle(raw);
          const koreanChars = (clean.match(/[\uAC00-\uD7A3]/g) || []).length;
          if (clean.length >= 3 && koreanChars >= 2 && !/[.!?。！？]$/.test(clean)) title = clean;
        }
      }
    } catch {
      // Keep the deterministic title when inference is unavailable.
    }
  }

  const { error } = await supabase.from("conversations").update({ title, updated_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", auth.user.id).eq("title", DEFAULT_TITLE);
  if (error) return NextResponse.json({ error: "\uB300\uD654 \uC81C\uBAA9\uC744 \uC800\uC7A5\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4." }, { status: 500 });
  return NextResponse.json({ title }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request, context: Context) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "\uB85C\uADF8\uC778\uC774 \uD544\uC694\uD569\uB2C8\uB2E4." }, { status: 401 });
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "\uC798\uBABB\uB41C \uB300\uD654 ID\uC785\uB2C8\uB2E4." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.replace(/\s+/g, " ").trim().slice(0, 72) : "";
  if (!title) return NextResponse.json({ error: "\uC81C\uBAA9\uC744 \uC785\uB825\uD574 \uC8FC\uC138\uC694." }, { status: 400 });
  const { data, error } = await supabase.from("conversations")
    .update({ title, updated_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", auth.user.id).select("id,title").maybeSingle();
  if (error) return NextResponse.json({ error: "\uC81C\uBAA9\uC744 \uBCC0\uACBD\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "\uB300\uD654\uB97C \uCC3E\uC744 \uC218 \uC5C6\uAC70\uB098 \uC811\uADFC \uAD8C\uD55C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4." }, { status: 404 });
  return NextResponse.json({ title: data.title }, { headers: { "Cache-Control": "no-store" } });
}
