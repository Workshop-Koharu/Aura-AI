from __future__ import annotations

import asyncio
import hmac
import re
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal

import httpx
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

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
VISION_MODEL = "qwen3.5:2b"
VISION_MODEL_ID = "aura-vision-qwen3.5-2b"
MAX_MESSAGES = 24
MAX_TOTAL_CHARS = 12000
MAX_MESSAGE_CHARS = 8000
MAX_OUTPUT_TOKENS = 1800
SYSTEM_PROMPT = (
    "너는 Aura라는 AI 도우미다. "
    "대화에 포함된 사용자의 언어 및 응답 설정을 따른다. "
    "언어를 갑자기 바꾸거나 요청하지 않은 중국어·한자를 출력하지 않는다. "
    "한국어로 답할 때 한국어 고유명사와 용어는 한글로 쓴다. "
    "인물·그룹·회사·작품의 이름, 멤버, 소속, 직책, 관계를 절대 지어내지 않는다. "
    "사용자가 제시한 고유명사를 다른 대상과 임의로 동일시하지 않는다. "
    "검색 결과가 있으면 참고하고, 검색이 실패하거나 근거가 부족해도 정상적인 답변을 이어가되 불확실성을 표시한다. "
    "확인되지 않은 세부사항을 사실처럼 만들지 않는다. "
    "서로 다른 그룹과 인물의 정보를 섞지 않는다. "
    "사용자가 명시적으로 요청하지 않는 한 중국어와 한자를 출력하지 않는다. "
    "한국어 이름과 용어는 한글로 표기한다. "
    "연도와 기간은 실제 연도 차이를 계산하고 기원전·기원후 사이에 0년이 없음을 반영한다. "
    "중복 제목, 반복 요약, 미완성 문장, 본문 끝의 불필요한 잔여 문자열을 출력하지 않는다. "
    "모르는 내용은 추측하지 말고 모른다고 말한다."
)
generation_slots = asyncio.Semaphore(1)
jobs: dict[str, dict[str, Any]] = {}


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)
    images: list[str] = Field(default_factory=list, max_length=8)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model: str = Field(default=MODEL_ID, max_length=80)
    messages: list[Message] = Field(min_length=1, max_length=MAX_MESSAGES)
    max_tokens: int = Field(default=MAX_OUTPUT_TOKENS, ge=1, le=MAX_OUTPUT_TOKENS)
    temperature: float = Field(default=0.7, ge=0.1, le=1.0)
    top_p: float = Field(default=0.85, ge=0.1, le=1.0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.http = httpx.AsyncClient(
        timeout=httpx.Timeout(240.0, connect=10.0),
        limits=httpx.Limits(max_connections=2, max_keepalive_connections=1, keepalive_expiry=20.0)
    )
    try:
        yield
    finally:
        await app.state.http.aclose()


app = FastAPI(title="Aura Local Model Gateway", version="1.4.0", lifespan=lifespan)



def contains_cjk(text: str) -> bool:
    return any(0x3400 <= ord(char) <= 0x9FFF for char in text)


def sanitize_cjk(text: str) -> str:
    replacements = {
        "漸變": "그라데이션",
        "渐变": "그라데이션",
        "圖像": "이미지",
        "图像": "이미지",
        "圖形": "도형",
        "图形": "도형",
        "背景": "배경",
        "颜色": "색상",
        "顏色": "색상",
        "文字": "글자",
        "無": "없음",
    }
    for source, replacement in replacements.items():
        text = text.replace(source, replacement)
    text = "".join(char for char in text if not 0x3400 <= ord(char) <= 0x9FFF)
    text = re.sub(" {2,}", " ", text)
    return text.strip()


def authorize(value: str | None) -> None:
    if not value or not value.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")

    if not hmac.compare_digest(value[7:].strip(), GATEWAY_SECRET):
        raise HTTPException(status_code=403, detail="Forbidden")


def validate_history(messages: list[Message]) -> list[dict[str, str]]:
    if messages[-1].role != "user":
        raise HTTPException(status_code=400, detail="Last message must be from user")

    total = sum(len(item.content) for item in messages)
    image_total = sum(len(image) for item in messages for image in item.images)
    if image_total > 3_600_000:
        raise HTTPException(status_code=413, detail="Image payload is too large")
    if total > MAX_TOTAL_CHARS:
        raise HTTPException(status_code=413, detail="Conversation context is too large")

    return [{"role": item.role, "content": item.content, **({"images": item.images} if item.images else {})} for item in messages]


@app.get("/health")
async def health() -> dict[str, str]:
    try:
        response = await app.state.http.get(f"{OLLAMA_URL}/api/tags", timeout=5.0)
        response.raise_for_status()
        names = {item.get("name") for item in response.json().get("models", [])}

        if MODEL not in names:
            raise RuntimeError("Configured model is not installed")
        if VISION_MODEL not in names:
            raise RuntimeError("Configured vision model is not installed")

        return {"status": "ok", "model": MODEL_ID}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Model unavailable: {type(exc).__name__}") from exc


@app.get("/v1/models")
async def models(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    authorize(authorization)
    return {"object": "list", "data": [
        {"id": MODEL_ID, "object": "model"},
        {"id": VISION_MODEL_ID, "object": "model"}
    ]}


@app.post("/v1/chat/completions")
async def completions(
    body: ChatRequest,
    authorization: str | None = Header(default=None)
) -> dict[str, Any]:
    authorize(authorization)
    messages = validate_history(body.messages)
    has_images = any(message.get("images") for message in messages)
    selected_model = VISION_MODEL if has_images else MODEL
    selected_model_id = VISION_MODEL_ID if has_images else MODEL_ID
    messages.insert(0, {"role": "system", "content": SYSTEM_PROMPT})

    options = {
        "num_ctx": 3072 if has_images else 4096,
        "num_predict": min(body.max_tokens, 700) if has_images else body.max_tokens,
        "num_gpu": 0,
        "num_thread": 6,
        "temperature": body.temperature,
        "top_p": body.top_p,
        "repeat_penalty": 1.08
    }

    try:
        try:
            await asyncio.wait_for(generation_slots.acquire(), timeout=120.0)
        except asyncio.TimeoutError as exc:
            raise HTTPException(status_code=429, detail="Model is busy; retry shortly") from exc
        try:
            response = await app.state.http.post(
                f"{OLLAMA_URL}/api/chat",
                json={
                    "model": selected_model,
                    "keep_alive": "10m" if has_images else "5m",
                    "messages": messages,
                    "stream": False,
                    **({"think": False} if has_images else {}),
                    "options": options
                }
            )
        finally:
            generation_slots.release()

        response.raise_for_status()
        result = response.json()
        content = (result.get("message") or {}).get("content", "").strip()
        content = content.replace("\x00", "")

        if not content:
            raise HTTPException(status_code=502, detail="Model returned an empty response")

        if contains_cjk(content):
            retry_messages = [dict(item) for item in messages]
            retry_messages[-1]["content"] += (
                "\\n반드시 자연스러운 한국어 한글로만 다시 답하라. "
                "중국어와 한자는 쓰지 마라. 확인되지 않은 인물·그룹·소속·멤버 이름은 만들지 말고 "
                "모르면 확인할 수 없다고 말하라. 완결된 문장으로 끝내라."
            )
            retry = await app.state.http.post(
                f"{OLLAMA_URL}/api/chat",
                json={
                    "model": selected_model,
                    "keep_alive": "10m" if has_images else "5m",
                    "messages": retry_messages,
                    "stream": False,
                    **({"think": False} if has_images else {}),
                    "options": options
                }
            )
            retry.raise_for_status()
            retry_content = ((retry.json().get("message") or {}).get("content") or "").strip()
            if retry_content and not contains_cjk(retry_content):
                content = retry_content
            else:
                content = sanitize_cjk(retry_content or content)
                if not content or not any("가" <= char <= "힣" for char in content):
                    content = "한국어 답변을 정확하게 생성하지 못했어요. 다시 요청해 주세요."

        return {
            "id": f"chatcmpl-aura-{time.time_ns()}",
            "object": "chat.completion",
            "created": int(time.time()),
            "model": selected_model_id,
            "choices": [{
                "index": 0,
                "message": {"role": "assistant", "content": content},
                "finish_reason": "length" if result.get("done_reason") == "length" else "stop"
            }]
        }
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Local model timed out") from exc
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"Local model returned HTTP {exc.response.status_code}") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Local model connection failed") from exc


async def _run_background_job(job_id: str, body: ChatRequest) -> None:
    jobs[job_id] = {"status": "running", "updated": time.time()}
    try:
        result = await completions(body, "Bearer " + GATEWAY_SECRET)
        content = result["choices"][0]["message"]["content"]
        jobs[job_id] = {"status": "completed", "content": content, "updated": time.time()}
    except HTTPException:
        jobs[job_id] = {"status": "error", "error": "AI 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.", "updated": time.time()}
    except Exception:
        jobs[job_id] = {"status": "error", "error": "AI 답변을 생성하지 못했습니다. 다시 시도해 주세요.", "updated": time.time()}


@app.post("/v1/chat/jobs")
async def create_chat_job(
    body: ChatRequest,
    authorization: str | None = Header(default=None)
) -> dict[str, str]:
    authorize(authorization)
    validate_history(body.messages)
    now = time.time()
    for old_id, old_job in list(jobs.items()):
        if now - float(old_job.get("updated", now)) > 1800:
            jobs.pop(old_id, None)
    job_id = uuid.uuid4().hex
    jobs[job_id] = {"status": "queued", "updated": now}
    asyncio.create_task(_run_background_job(job_id, body))
    return {"jobId": job_id, "status": "queued"}


@app.get("/v1/chat/jobs/{job_id}")
async def get_chat_job(
    job_id: str,
    authorization: str | None = Header(default=None)
) -> dict[str, Any]:
    authorize(authorization)
    if len(job_id) != 32 or any(char not in "0123456789abcdef" for char in job_id.lower()):
        raise HTTPException(status_code=400, detail="Invalid job id")
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found or expired")
    return {key: value for key, value in job.items() if key != "updated"}
