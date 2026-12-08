const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
    const respond = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    if (url.pathname === "/health" && request.method === "GET") {
      return respond({ status: "ok", provider: "cloudflare-workers-ai", adapterLoaded: Boolean(env.AURA_LORA_NAME) });
    }
    if (url.pathname !== "/v1/chat/completions" || request.method !== "POST") {
      return respond({ error: "Not found" }, 404);
    }
    if (request.headers.get("authorization") !== "Bearer " + env.AURA_GATEWAY_SECRET) {
      return respond({ error: "Unauthorized" }, 401);
    }
    let body;
    try { body = await request.json(); } catch { return respond({ error: "Invalid JSON" }, 400); }
    if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 24) {
      return respond({ error: "Invalid messages" }, 400);
    }
    const hasImages = body.messages.some(message => Array.isArray(message.images) && message.images.length > 0);
    const model = hasImages
      ? "@cf/meta/llama-3.2-11b-vision-instruct"
      : "@cf/mistral/mistral-7b-instruct-v0.2-lora";
    const messages = [
      {
        role: "system",
        content: "너는 Aura라는 한국어 AI다. 사용자가 다른 언어를 요청하지 않으면 자연스러운 한국어로만 답한다. 영어 번역이나 발음 표기를 덧붙이지 않는다."
      },
      ...body.messages.map(message => ({
        role: ["system", "user", "assistant"].includes(message.role) ? message.role : "user",
        content: Array.isArray(message.images) && message.images.length
          ? [
              { type: "text", text: String(message.content || "").slice(0, 8000) },
              ...message.images.slice(0, 8).map(image => ({
                type: "image_url",
                image_url: { url: "data:image/jpeg;base64," + image }
              }))
            ]
          : String(message.content || "").slice(0, 8000)
      }))
    ];
    const options = {
      messages,
      max_tokens: Math.min(1750, Math.max(64, Number(body.max_tokens) || 1000)),
      temperature: 0.3,
      top_p: 0.85
    };
    if (!hasImages && env.AURA_LORA_NAME) options.lora = env.AURA_LORA_NAME;
    try {
      const result = await env.AI.run(model, options);
      const content = typeof result.response === "string"
        ? result.response
        : result.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) return respond({ error: "Empty model response" }, 502);
      return respond({
        id: "chatcmpl-" + crypto.randomUUID(),
        object: "chat.completion",
        model: hasImages ? "aura-vision" : "aura-mistral-7b",
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        usage: result.usage || null
      });
    } catch (error) {
      console.error("Workers AI failure", error?.message || "unknown");
      return respond({ error: "Workers AI unavailable" }, 502);
    }
  }
};
export default worker;
