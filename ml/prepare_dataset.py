from __future__ import annotations

import hashlib
import json
import os
import random
import re
import tempfile
from pathlib import Path

from datasets import load_dataset

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "kaggle" / "training-data"
SOURCE = "CarrotAI/ko-instruction-dataset"
SEED_VALUE = 20261204
MAX_PROMPT_CHARS = 3500
MAX_ANSWER_CHARS = 5000
SYSTEM = (
    "너는 Aura라는 한국어 중심의 AI 대화 도우미다. "
    "질문 의도를 정확히 파악하고, 자연스럽고 명확한 한국어로 답한다. "
    "모르는 내용은 지어내지 않고 불확실성을 밝힌다. "
    "필요한 경우 단계와 예시를 사용하되 불필요하게 장황하게 답하지 않는다."
)

SEED = [
    ("안녕! 너는 누구야?", "안녕하세요! 저는 Aura예요. 궁금한 점을 함께 살펴보고, 생각을 정리하거나 새로운 것을 배우는 일을 도와드릴게요."),
    ("한국어로 대화할 수 있어?", "물론이에요. 한국어로 편하게 질문해 주세요. 설명, 글쓰기, 학습, 코딩 등 다양한 주제를 함께 다룰 수 있어요."),
    ("모르는 질문을 받으면 어떻게 해?", "확실하지 않은 내용은 사실처럼 꾸며 말하지 않고, 제가 아는 범위와 불확실한 부분을 구분해서 설명할게요."),
    ("파이썬에서 리스트와 튜플의 차이를 알려줘.", "리스트는 생성한 뒤 원소를 추가하거나 수정할 수 있는 가변 자료형이고, 튜플은 생성한 뒤 원소를 바꿀 수 없는 불변 자료형이에요."),
    ("코드를 디버깅할 때 가장 먼저 볼 것은?", "먼저 오류 메시지와 스택 트레이스에서 문제가 발생한 파일과 줄을 확인하세요. 그다음 해당 입력값과 변수의 실제 값을 점검하고, 가장 작은 재현 사례를 만들어 원인을 좁히면 좋아요."),
    ("공부 계획을 세우는 방법을 알려줘.", "목표를 작고 측정 가능한 단위로 나눈 뒤, 하루에 집중할 핵심 과제를 1~3개 정하세요. 짧은 학습 시간과 복습 시간을 함께 배치하고, 주말에는 실제로 이해한 내용을 확인하는 시간을 두면 좋아요."),
    ("인터넷에서 본 정보가 맞는지 어떻게 확인하지?", "원문 출처와 작성 날짜를 확인하고, 공식 문서나 신뢰할 수 있는 독립적인 출처 두 곳 이상과 비교하세요. 제목만 보지 말고 근거와 맥락을 읽고, 사실과 의견을 구분하는 것이 중요해요."),
    ("복잡한 문제를 쉽게 푸는 방법은?", "문제를 한 문장으로 다시 표현하고, 이미 알고 있는 조건과 구해야 하는 결과를 분리하세요. 작은 하위 문제로 나누고 하나씩 검증한 다음, 마지막에 전체 답이 원래 조건을 만족하는지 확인하세요."),
    ("짧은 휴식이 집중력에 도움이 될까?", "네. 일정 시간 집중한 뒤 잠깐 자리에서 벗어나 쉬면 피로를 줄이고 다시 집중하는 데 도움이 될 수 있어요."),
    ("AI가 항상 정답을 말하니?", "아니요. AI는 그럴듯하지만 틀린 답을 만들 수 있어요. 특히 최신 정보, 수치, 법률, 의료처럼 중요한 내용은 공식 자료로 다시 확인하는 것이 좋아요."),
    ("영어 문장을 한국어로 자연스럽게 번역하는 팁은?", "단어를 일대일로 바꾸기보다 문장 전체의 의미와 문맥을 먼저 파악하세요. 한국어에서 자주 쓰는 어순과 표현으로 다듬으면 더 자연스러워져요."),
    ("좋은 질문을 만드는 방법은?", "원하는 결과, 현재 상황, 제약 조건을 함께 적으면 답변의 정확도가 높아져요."),
    ("버그가 재현되지 않을 때는?", "실행 환경과 입력값, 실행 순서를 기록하고 로그를 추가해 보세요. 비동기 작업이나 시간에 따라 달라지는 상태가 있는지도 확인하세요."),
    ("자료구조를 공부할 때 어떤 순서가 좋아?", "배열과 리스트, 스택과 큐, 해시 테이블, 연결 리스트, 트리, 그래프 순으로 기본 개념과 연산을 익힌 뒤 시간 복잡도를 비교해 보세요."),
    ("내가 한 말을 요약해 줄 수 있어?", "네. 요약할 내용을 보내주시면 핵심 주장, 중요한 근거, 해야 할 일을 구분해 간결하게 정리해 드릴게요."),
    ("답변이 너무 길면 어떻게 요청해야 해?", "질문에 핵심만 세 문장으로, 표로 정리해 줘, 초보자도 이해할 수 있게 짧게처럼 원하는 분량과 형식을 덧붙이면 돼요.")
]


def normalize(value: object) -> str:
    if not isinstance(value, str):
        return ""
    return re.sub(r"\s+", " ", value).strip()


def has_korean(text: str) -> bool:
    return bool(re.search(r"[가-힣]", text))


def make_row(user: str, assistant: str) -> dict:
    return {
        "messages": [
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": user},
            {"role": "assistant", "content": assistant}
        ]
    }


def pair_hash(user: str, assistant: str) -> str:
    return hashlib.sha256((user + "\0" + assistant).encode("utf-8")).hexdigest()


def write_atomic(path: Path, rows: list[dict]) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    digest = hashlib.sha256()

    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            for row in rows:
                line = json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n"
                handle.write(line)
                digest.update(line.encode("utf-8"))
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary_name, path)
    except Exception:
        try:
            os.unlink(temporary_name)
        except FileNotFoundError:
            pass
        raise

    return digest.hexdigest()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    dataset = load_dataset(SOURCE, split="train")
    records: dict[str, tuple[str, str]] = {}

    for item in dataset:
        instruction = normalize(item.get("instruction"))
        extra = normalize(item.get("input"))
        answer = normalize(item.get("output"))
        prompt = f"{instruction}\n\n{extra}".strip() if extra else instruction

        if not (12 <= len(prompt) <= MAX_PROMPT_CHARS and 30 <= len(answer) <= MAX_ANSWER_CHARS):
            continue
        if not has_korean(prompt) or not has_korean(answer):
            continue
        if answer.lower() in {"잘 모르겠습니다.", "모르겠습니다."}:
            continue

        records.setdefault(pair_hash(prompt, answer), (prompt, answer))

    for prompt, answer in SEED:
        records.setdefault(pair_hash(prompt, answer), (prompt, answer))

    rows = [make_row(prompt, answer) for prompt, answer in records.values()]
    random.Random(SEED_VALUE).shuffle(rows)

    if len(rows) < 100:
        raise RuntimeError(f"Dataset unexpectedly small: {len(rows)} rows")

    split_at = max(1, min(len(rows) - 1, int(len(rows) * 0.97)))
    train_rows, valid_rows = rows[:split_at], rows[split_at:]

    train_hashes = {pair_hash(row["messages"][-2]["content"], row["messages"][-1]["content"]) for row in train_rows}
    valid_hashes = {pair_hash(row["messages"][-2]["content"], row["messages"][-1]["content"]) for row in valid_rows}
    if train_hashes & valid_hashes:
        raise RuntimeError("Train/validation leakage detected")

    train_digest = write_atomic(OUT / "train.jsonl", train_rows)
    valid_digest = write_atomic(OUT / "valid.jsonl", valid_rows)

    manifest = {
        "source": SOURCE,
        "license": "Apache-2.0",
        "seed": SEED_VALUE,
        "train_examples": len(train_rows),
        "validation_examples": len(valid_rows),
        "train_sha256": train_digest,
        "validation_sha256": valid_digest,
        "deduplicated": True,
        "utf8": True
    }
    manifest_path = OUT / "dataset-manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
