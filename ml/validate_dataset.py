from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "kaggle" / "training-data"
MAX_MESSAGES = 8
MAX_CONTENT_LENGTH = 12000


def load_file(path: Path) -> tuple[list[dict[str, Any]], list[str]]:
    rows: list[dict[str, Any]] = []
    errors: list[str] = []

    try:
        content = path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return [], [f"{path.name}: invalid UTF-8 encoding"]

    for line_number, line in enumerate(content.splitlines(), 1):
        if not line.strip():
            errors.append(f"{path.name}:{line_number}: blank line")
            continue

        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            errors.append(f"{path.name}:{line_number}: invalid JSON")
            continue

        messages = row.get("messages") if isinstance(row, dict) else None
        if not isinstance(messages, list) or not 2 <= len(messages) <= MAX_MESSAGES:
            errors.append(f"{path.name}:{line_number}: invalid messages array")
            continue

        valid = True
        for message in messages:
            if not isinstance(message, dict):
                valid = False
                break
            if message.get("role") not in {"system", "user", "assistant"}:
                valid = False
                break
            text = message.get("content")
            if not isinstance(text, str) or not text.strip() or len(text) > MAX_CONTENT_LENGTH:
                valid = False
                break

        if not valid:
            errors.append(f"{path.name}:{line_number}: invalid message schema")
            continue

        roles = [message["role"] for message in messages]
        if roles[-1] != "assistant" or "user" not in roles:
            errors.append(f"{path.name}:{line_number}: missing user/assistant target")
            continue

        rows.append(row)

    return rows, errors


def pair_hash(row: dict[str, Any]) -> str:
    messages = row["messages"]
    user = next((item["content"] for item in reversed(messages[:-1]) if item["role"] == "user"), "")
    assistant = messages[-1]["content"]
    return hashlib.sha256((user + "\0" + assistant).encode("utf-8")).hexdigest()


def main() -> int:
    train, train_errors = load_file(DATA_DIR / "train.jsonl")
    valid, valid_errors = load_file(DATA_DIR / "valid.jsonl")

    train_hashes = [pair_hash(row) for row in train]
    valid_hashes = [pair_hash(row) for row in valid]
    duplicates_train = len(train_hashes) - len(set(train_hashes))
    duplicates_valid = len(valid_hashes) - len(set(valid_hashes))
    overlap = len(set(train_hashes) & set(valid_hashes))
    errors = train_errors + valid_errors

    report = {
        "train_rows": len(train),
        "validation_rows": len(valid),
        "train_duplicates": duplicates_train,
        "validation_duplicates": duplicates_valid,
        "train_validation_overlap": overlap,
        "schema_errors": len(errors),
        "valid": not errors and bool(train) and bool(valid) and not duplicates_train and not duplicates_valid and not overlap
    }

    print(json.dumps(report, ensure_ascii=False, indent=2))
    for error in errors[:50]:
        print(error, file=sys.stderr)

    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
