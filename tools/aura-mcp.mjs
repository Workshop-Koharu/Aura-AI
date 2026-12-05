#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const base = (process.env.AURA_GATEWAY_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const secret = process.env.AURA_GATEWAY_SECRET;
if (!secret) {
  process.stderr.write("AURA_GATEWAY_SECRET 환경 변수가 필요합니다.\n");
  process.exit(1);
}

async function request(path, init = {}) {
  const response = await fetch(base + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + secret,
      "Content-Type": "application/json",
      ...(init.headers || {})
    },
    signal: AbortSignal.timeout(260000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.detail || payload.error || "Aura gateway request failed: " + response.status);
  return payload;
}

const server = new McpServer({ name: "aura-ai", version: "1.0.0" });

server.tool(
  "aura_chat",
  "Send a prompt to the Aura Korean AI model and return its answer.",
  {
    prompt: z.string().min(1).max(12000),
    system: z.string().max(4000).optional(),
    model: z.enum(["aura-local-qwen2.5-3b", "aura-vision-qwen3.5-2b"]).optional(),
    imageBase64: z.string().max(3600000).optional()
  },
  async ({ prompt, system, model, imageBase64 }) => {
    const messages = [];
    if (system) messages.push({ role: "user", content: "[추가 지침]\n" + system });
    messages.push({ role: "user", content: prompt, ...(imageBase64 ? { images: [imageBase64] } : {}) });
    const result = await request("/v1/chat/completions", {
      method: "POST",
      body: JSON.stringify({ model: imageBase64 ? "aura-vision-qwen3.5-2b" : (model || "aura-local-qwen2.5-3b"), messages, max_tokens: imageBase64 ? 700 : 1400, temperature: 0.35 })
    });
    const answer = result.choices?.[0]?.message?.content || "빈 답변";
    return { content: [{ type: "text", text: answer }] };
  }
);

server.tool(
  "aura_models",
  "List the language and vision models available through Aura.",
  {},
  async () => {
    const result = await request("/v1/models");
    return { content: [{ type: "text", text: JSON.stringify(result.data || [], null, 2) }] };
  }
);

server.tool(
  "aura_health",
  "Check whether the Aura local inference gateway is available.",
  {},
  async () => {
    const response = await fetch(base + "/health", { signal: AbortSignal.timeout(8000) });
    const result = await response.json().catch(() => ({}));
    return { content: [{ type: "text", text: JSON.stringify({ httpStatus: response.status, ...result }, null, 2) }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
