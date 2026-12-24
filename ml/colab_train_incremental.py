from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import torch
from datasets import Dataset
from peft import LoraConfig, PeftModel, get_peft_model, prepare_model_for_kbit_training
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    DataCollatorForSeq2Seq,
    Trainer,
    TrainerCallback,
    TrainingArguments,
)

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "kaggle" / "training-data" / "train.jsonl"
OUTPUT = ROOT / "ml" / "local-training" / "qwen2.5-3b-aura-lora"
STATE_FILE = OUTPUT / "progress.json"
BASE_MODEL = "Qwen/Qwen2.5-3B-Instruct"


def read_rows(data_file):
    rows = []
    with data_file.open("r", encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            row = json.loads(line)
            messages = row.get("messages")
            if (
                isinstance(messages, list)
                and len(messages) >= 2
                and messages[-1].get("role") == "assistant"
                and any(item.get("role") == "user" for item in messages[:-1])
            ):
                rows.append(messages)
    if not rows:
        raise RuntimeError(f"No valid chat rows found in {data_file}")
    return rows


def main():
    parser = argparse.ArgumentParser(description="Google Colab incremental QLoRA training for Aura")
    parser.add_argument("--steps", type=int, default=500)
    parser.add_argument("--examples", type=int, default=2048)
    parser.add_argument("--max-length", type=int, default=1024)
    parser.add_argument("--learning-rate", type=float, default=2.0e-5)
    parser.add_argument("--dataset", type=Path, default=Path("/content/aura-colab/train.jsonl"))
    parser.add_argument("--output", type=Path, default=Path("/content/drive/MyDrive/AuraAI/adapter"))
    args = parser.parse_args()

    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is unavailable; refusing to claim GPU training.")
    capability = torch.cuda.get_device_capability(0)
    if capability < (6, 0):
        raise RuntimeError(f"GPU compute capability {capability} is unsupported for NF4 QLoRA.")

    output_dir = args.output
    data_file = args.dataset
    output_dir.mkdir(parents=True, exist_ok=True)
    all_rows = read_rows(data_file)
    state_file = output_dir / "progress.json"
    state = json.loads(state_file.read_text(encoding="utf-8")) if state_file.exists() else {
        "base_model": BASE_MODEL,
        "offset": 0,
        "completed_steps": 0,
        "runs": 0,
    }
    if state.get("base_model") != BASE_MODEL:
        raise RuntimeError("Training state belongs to a different base model.")
    offset = int(state.get("offset", 0)) % len(all_rows)
    initial_completed_steps = int(state.get("completed_steps", 0))
    initial_runs = int(state.get("runs", 0))
    selected = [all_rows[(offset + i) % len(all_rows)] for i in range(min(args.examples, len(all_rows)))]

    print({
        "base_model": BASE_MODEL,
        "gpu": torch.cuda.get_device_name(0),
        "compute_capability": capability,
        "vram_gib": round(torch.cuda.get_device_properties(0).total_memory / 1024**3, 2),
        "dataset_rows": len(all_rows),
        "starting_offset": offset,
        "examples_this_run": len(selected),
        "steps_this_run": args.steps,
        "max_length": args.max_length,
        "previous_runs": state.get("runs", 0),
    }, flush=True)

    tokenizer = AutoTokenizer.from_pretrained(BASE_MODEL, use_fast=True)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    tokenizer.padding_side = "right"

    encoded = []
    for messages in selected:
        prompt = tokenizer.apply_chat_template(
            messages[:-1], tokenize=False, add_generation_prompt=True
        )
        full = tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=False
        )
        full_ids = tokenizer(full, add_special_tokens=False, truncation=False)["input_ids"]
        prompt_ids = tokenizer(prompt, add_special_tokens=False, truncation=False)["input_ids"]
        overflow = max(0, len(full_ids) - args.max_length)
        if overflow:
            full_ids = full_ids[overflow:]
        mask_length = max(0, min(len(prompt_ids) - overflow, len(full_ids)))
        labels = [-100] * mask_length + full_ids[mask_length:]
        if any(token != -100 for token in labels):
            encoded.append({
                "input_ids": full_ids,
                "attention_mask": [1] * len(full_ids),
                "labels": labels,
            })

    if len(encoded) < 4:
        raise RuntimeError("Too few usable examples after tokenization.")
    dataset = Dataset.from_list(encoded)

    quantization = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.float16,
    )
    model = AutoModelForCausalLM.from_pretrained(
        BASE_MODEL,
        quantization_config=quantization,
        torch_dtype=torch.float16,
        device_map={"": 0},
        low_cpu_mem_usage=True,
        attn_implementation="eager",
    )
    model.config.use_cache = False
    model = prepare_model_for_kbit_training(
        model,
        use_gradient_checkpointing=True,
        gradient_checkpointing_kwargs={"use_reentrant": False},
    )

    if (output_dir / "adapter_config.json").exists():
        model = PeftModel.from_pretrained(model, output_dir, is_trainable=True)
        print("Resuming the existing Aura LoRA adapter.", flush=True)
    else:
        config = LoraConfig(
            r=8,
            lora_alpha=16,
            lora_dropout=0.05,
            bias="none",
            task_type="CAUSAL_LM",
            target_modules=[
                "q_proj", "k_proj", "v_proj", "o_proj",
                "gate_proj", "up_proj", "down_proj",
            ],
        )
        model = get_peft_model(model, config)
        print("Created a new Aura LoRA adapter.", flush=True)

    model.print_trainable_parameters()

    gradient_accumulation_steps = 4

    class IncrementalSaveCallback(TrainerCallback):
        def on_step_end(self, training_args, training_state, control, model=None, **kwargs):
            if model is not None and training_state.global_step % 25 == 0:
                model.save_pretrained(output_dir, safe_serialization=True)
                consumed_examples = min(
                    training_state.global_step * gradient_accumulation_steps,
                    len(selected),
                )
                state["offset"] = (offset + consumed_examples) % len(all_rows)
                state["completed_steps"] = initial_completed_steps + int(training_state.global_step)
                state["last_checkpoint"] = {
                    "steps_in_run": int(training_state.global_step),
                    "examples_consumed": consumed_examples,
                }
                temporary_state = state_file.with_suffix(".tmp")
                temporary_state.write_text(
                    json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8"
                )
                temporary_state.replace(state_file)
                print(
                    f"[LOCAL_CHECKPOINT] step={training_state.global_step} "
                    f"offset={state['offset']}",
                    flush=True,
                )
            return control

    training_args = TrainingArguments(
        output_dir=str(output_dir / "trainer-state"),
        max_steps=args.steps,
        per_device_train_batch_size=1,
        gradient_accumulation_steps=gradient_accumulation_steps,
        learning_rate=args.learning_rate,
        warmup_steps=1,
        lr_scheduler_type="cosine",
        logging_strategy="steps",
        logging_steps=1,
        save_strategy="no",
        fp16=True,
        bf16=False,
        gradient_checkpointing=True,
        gradient_checkpointing_kwargs={"use_reentrant": False},
        optim="adamw_torch",
        dataloader_num_workers=0,
        group_by_length=False,
        report_to="none",
        remove_unused_columns=False,
        max_grad_norm=1.0,
    )
    collator = DataCollatorForSeq2Seq(
        tokenizer=tokenizer,
        model=model,
        padding=True,
        label_pad_token_id=-100,
        pad_to_multiple_of=8,
    )
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=dataset,
        data_collator=collator,
        callbacks=[IncrementalSaveCallback()],
    )

    started = time.time()
    torch.cuda.reset_peak_memory_stats()
    result = trainer.train()
    model.save_pretrained(output_dir, safe_serialization=True)
    tokenizer.save_pretrained(output_dir)

    consumed_examples = min(
        int(trainer.state.global_step) * gradient_accumulation_steps,
        len(selected),
    )
    state["offset"] = (offset + consumed_examples) % len(all_rows)
    state["completed_steps"] = initial_completed_steps + int(trainer.state.global_step)
    state["runs"] = initial_runs + 1
    state["last_run"] = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "examples": consumed_examples,
        "steps": int(trainer.state.global_step),
        "training_loss": result.metrics.get("train_loss"),
        "elapsed_seconds": round(time.time() - started, 1),
        "peak_vram_gib": round(torch.cuda.max_memory_allocated() / 1024**3, 2),
    }
    state_file.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    print("[LOCAL_TRAINING_COMPLETE]", json.dumps(state["last_run"], ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()



