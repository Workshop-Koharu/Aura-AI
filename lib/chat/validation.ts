import type { ChatMessage } from "./types";

const MAX_MESSAGES = 100;
const MAX_MESSAGE_LENGTH = 12_000;

export function validateMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MESSAGES) return null;
  const messages: ChatMessage[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    const role = record.role;
    const content = record.content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const clean = content.trim();
    if (!clean || clean.length > MAX_MESSAGE_LENGTH) return null;
    messages.push({
      id: typeof record.id === "string" ? record.id.slice(0, 80) : crypto.randomUUID(),
      role,
      content: clean
    });
  }

  return messages.at(-1)?.role === "user" ? messages : null;
}
