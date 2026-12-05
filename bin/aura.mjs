#!/usr/bin/env node
import process from "node:process";
import { readFile } from "node:fs/promises";

const args = process.argv.slice(2);
const command = args[0] || "help";
const base = (process.env.AURA_GATEWAY_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const secret = process.env.AURA_GATEWAY_SECRET;

function help() {
  process.stdout.write([
    "Aura CLI",
    "",
    "Usage:",
    "  aura chat <prompt>",
    "  aura image <file> <prompt>",
    "  aura models",
    "  aura health",
    "",
    "Environment:",
    "  AURA_GATEWAY_URL       default: http://127.0.0.1:8000",
    "  AURA_GATEWAY_SECRET    required gateway token",
    "  AURA_MODEL             optional model id"
  ].join("\n") + "\n");
}

async function call(path, init = {}) {
  if (!secret) throw new Error("AURA_GATEWAY_SECRET 환경 변수를 설정하세요.");
  const response = await fetch(base + path, {
    ...init,
    headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(260000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || data.error || "HTTP " + response.status);
  return data;
}

try {
  if (command === "help" || command === "--help" || command === "-h") help();
  else if (command === "health") {
    const response = await fetch(base + "/health", { signal: AbortSignal.timeout(8000) });
    const data = await response.json().catch(() => ({}));
    process.stdout.write(JSON.stringify({ httpStatus: response.status, ...data }, null, 2) + "\n");
    if (!response.ok) process.exitCode = 1;
  } else if (command === "models") {
    const data = await call("/v1/models");
    process.stdout.write(JSON.stringify(data.data || [], null, 2) + "\n");
  } else if (command === "chat" || command === "image") {
    const isImage = command === "image";
    const filePath = isImage ? args[1] : "";
    const prompt = (isImage ? args.slice(2) : args.slice(1)).join(" ").trim();
    if (!prompt || (isImage && !filePath)) throw new Error("질문을 입력하세요. 예: aura chat 안녕하세요");
    const message = { role: "user", content: prompt };
    if (isImage) {
      const bytes = await readFile(filePath);
      if (bytes.length > 2600000) throw new Error("이미지 파일은 2.6MB 이하로 준비하세요.");
      message.images = [bytes.toString("base64")];
    }
    const data = await call("/v1/chat/completions", {
      method: "POST",
      body: JSON.stringify({
        model: isImage ? "aura-vision-qwen3.5-2b" : (process.env.AURA_MODEL || "aura-local-qwen2.5-3b"),
        messages: [message],
        max_tokens: isImage ? 700 : 1400,
        temperature: 0.35
      })
    });
    process.stdout.write((data.choices?.[0]?.message?.content || "빈 답변") + "\n");
  } else {
    help();
    process.exitCode = 2;
  }
} catch (error) {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
  process.exitCode = 1;
}
