import type { ChatMessage } from "./types";

const MAX_MESSAGES = 24;
const MAX_MESSAGE_LENGTH = 12_000;
const MAX_TOTAL_LENGTH = 14_000;

export function validateMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MESSAGES) return null;

  const messages: ChatMessage[] = [];
  let totalLength = 0;

  for (const item of value) {
    if (!item || typeof item !== "object") return null;

    const record = item as Record<string, unknown>;
    const role = record.role;
    const content = record.content;

    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;

    const clean = content.replace(/\u0000/g, "").trim();
    if (!clean || clean.length > MAX_MESSAGE_LENGTH) return null;

    totalLength += clean.length;
    if (totalLength > MAX_TOTAL_LENGTH) return null;

    messages.push({
      id: typeof record.id === "string" ? record.id.slice(0, 80) : crypto.randomUUID(),
      role,
      content: clean
    });
  }

  return messages.at(-1)?.role === "user" ? messages : null;
}
