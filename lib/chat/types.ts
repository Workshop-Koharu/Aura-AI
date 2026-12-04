export type ChatRole = "user" | "assistant";
export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  created_at?: string;
};

export type ConversationSummary = {
  id: string;
  title: string;
  updated_at: string;
};
