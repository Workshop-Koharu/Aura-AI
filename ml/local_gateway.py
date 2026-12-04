from __future__ import annotations

import hmac
import re
import time
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, Header, HTTPException

ROOT = Path(__file__).resolve().parents[1]
SECRET_FILE = ROOT / "kaggle" / "runtime-private" / "gateway_secret.txt"
if not SECRET_FILE.is_file():
    raise RuntimeError("Missing private gateway secret file")
GATEWAY_SECRET = SECRET_FILE.read_text(encoding="utf-8").strip()
if len(GATEWAY_SECRET) < 32:
    raise RuntimeError("Gateway secret is invalid")

OLLAMA_URL = "http://127.0.0.1:11434"
MODEL = "qwen2.5:3b"
MODEL_ID = "aura-local-qwen2.5-3b"
SYSTEM_PROMPT = "너는 Aura라는 한국어 AI 도우미다. 모든 답변은 자연스럽고 정확한 한국어로 작성한다. 사용자가 요청하지 않으면 영어, 중국어 등 다른 언어를 섞지 않는다. 모르는 내용은 추측하지 말고 모른다고 말한다."
app = FastAPI(title="Aura Local Model Gateway", version="1.2.0")
client = httpx.AsyncClient(timeout=httpx.Timeout(240.0, connect=10.0))


def authorize(value: str | None) -> None:
    if not value or not value.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    if not hmac.compare_digest(value[7:].strip(), GATEWAY_SECRET):
        raise HTTPException(status_code=403, detail="Forbidden")


@app.get("/health")
async def health() -> dict[str, str]:
    try:
        response = await client.get(f"{OLLAMA_URL}/api/tags", timeout=5.0)
        response.raise_for_status()
        names = {item.get("name") for item in response.json().get("models", [])}
        if MODEL not in names:
            raise RuntimeError("Configured model is not installed")
        return {"status": "ok", "model": MODEL_ID}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Model unavailable: {type(exc).__name__}") from exc


@app.get("/v1/models")
async def models(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    authorize(authorization)
    return {"object": "list", "data": [{"id": MODEL_ID, "object": "model"}]}


@app.post("/v1/chat/completions")
async def completions(body: dict[str, Any], authorization: str | None = Header(default=None)) -> dict[str, Any]:
    authorize(authorization)
    messages = body.get("messages")
    if not isinstance(messages, list) or not messages:
        raise HTTPException(status_code=400, detail="messages must be a non-empty array")
    messages = [dict(item) for item in messages if isinstance(item, dict)]
    if not messages:
        raise HTTPException(status_code=400, detail="messages are invalid")
    if messages[0].get("role") == "system":
        messages[0]["content"] = SYSTEM_PROMPT + "\n\n" + str(messages[0].get("content", ""))
    else:
        messages.insert(0, {"role": "system", "content": SYSTEM_PROMPT})
    options = {
        "num_ctx": 8192,
        "num_predict": min(max(int(body.get("max_tokens", 768)), 1), 768),
        "temperature": min(max(float(body.get("temperature", 0.5)), 0.1), 1.0),
        "top_p": min(max(float(body.get("top_p", 0.85)), 0.1), 1.0),
        "repeat_penalty": 1.08,
    }
    try:
        response = await client.post(
            f"{OLLAMA_URL}/api/chat",
            json={"model": MODEL, "messages": messages, "stream": False, "options": options},
        )
        response.raise_for_status()
        result = response.json()
        content = (result.get("message") or {}).get("content", "").strip()
        content = re.sub(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+", "", content)
        content = re.sub(r"[ \t]{2,}", " ", content).strip()
        if not content:
            raise HTTPException(status_code=502, detail="Model returned an empty response")
        return {
            "id": f"chatcmpl-aura-{time.time_ns()}",
            "object": "chat.completion",
            "created": int(time.time()),
            "model": MODEL_ID,
            "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "length" if result.get("done_reason") == "length" else "stop"}],
        }
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"Local model returned HTTP {exc.response.status_code}") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Local model connection failed") from exc
