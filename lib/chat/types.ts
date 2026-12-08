export type ChatRole = "user" | "assistant";
export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  created_at?: string;
  sources?: { id: number; title: string; url: string; snippet: string; domain: string; publishedAt?: string }[];
  reasoningSummary?: string;
  imagePreviews?: string[];
};

export type ConversationSummary = {
  id: string;
  title: string;
  updated_at: string;
};
