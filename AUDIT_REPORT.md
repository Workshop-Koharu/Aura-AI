# Aura AI System Audit and Stabilization Report

Audit date: 2026-12-05

## Verified environment

- Web: Next.js 16.4.6, React 19.3.0, TypeScript 5.x
- API: Next.js Node.js Route Handlers
- Auth and database: Supabase SSR, PostgreSQL 17.12
- Hosted training and inference: Kaggle notebooks, Qwen3-1.7B QLoRA
- Local fallback: FastAPI, HTTPX, Ollama qwen2.5:3b
- Deployment: Vercel
- Training data: UTF-8 JSONL
- No RAG retrieval implementation or application-owned vector table was found.
- Image handling currently performs OCR, not semantic vision-model inference.

## Baseline measurements

- PostgreSQL database: 12 MB
- Public application rows: 16 conversations, 17 messages, 4 profiles, 1 login-event row, 1 welcome-notification row
- Orphan messages: 0
- Train split: 6,659 rows
- Validation split: 206 rows
- Malformed dataset rows: 0
- Duplicate prompt/answer pairs within either split: 0
- Train/validation overlap: 0
- Local project directories: node_modules about 461 MB, .next about 92 MB, .git about 10 MB
- C: drive free space at baseline: about 349 GB
- A stale Hugging Face datasets cache of 244.61 MB was identified by dry-run and removed. The Hugging Face model hub cache and model weights were not touched.

## Findings and changes

### Web and API

1. The chat endpoint accepted up to 100 messages and large cumulative content, while the model context is much smaller.
   - Request validation now caps message count, individual content length and aggregate content.
   - The browser sends a compact recent context with a 6,000-character budget.
   - Request and upstream response streams have explicit byte limits.
   - Model calls have a timeout and bounded generation length.

2. The old chat flow persisted the user message before model generation and silently ignored assistant persistence errors.
   - Both sides of a successful turn are now inserted together after generation.
   - A failed persistence operation is surfaced to the client.
   - A newly created empty conversation is removed if the message insert fails.
   - Guest conversations remain non-persistent.

3. The browser attachment path had no per-file or aggregate size cap and could retain object URLs after sending or starting a new chat.
   - Maximum 8 attachments, 5 MB per file and 15 MB combined.
   - Unsupported binary formats are rejected instead of being presented as analyzed.
   - Preview object URLs are revoked when removed, sent or discarded.
   - OCR remains limited to text extraction from images.

4. History and title-generation failures could be silent.
   - History failures and title request failures now surface in the chat UI.

### AI gateway and inference

1. The local FastAPI gateway used a module-global HTTP client without an application shutdown lifecycle and had no generation concurrency limit.
   - HTTPX now uses an application lifespan and closes its client.
   - Connection pools are bounded.
   - A single generation slot prevents overlapping requests from exhausting local model memory.
   - Pydantic request schemas restrict roles, message count, content size and output tokens.

2. The inference notebook previously allowed silent fallback to the untuned base model when the adapter dataset was absent.
   - It now requires both adapter_config.json and adapter_model.safetensors.
   - It refuses to report readiness if the fine-tuned adapter is missing.
   - Request roles, context size, output size and GPU generation concurrency are bounded.
   - Prompt token length is checked against the model context before generation.

3. The previous inference automation only pushed the inference notebook after training completed. It did not publish or attach the trained adapter.
   - The watcher now downloads the completed training output.
   - It verifies the adapter configuration and weight file.
   - It publishes a private Kaggle adapter dataset before attaching it to the inference kernel.
   - It blocks inference deployment when the adapter artifact is missing.
   - Watcher logs rotate at 1 MB with three backups.

4. Training remains a remote operation.
   - At the time of this report, the training kernel reports RUNNING.
   - The inference kernel reports COMPLETE for its previous run; that previous output contains an earlier missing-runtime-input failure.
   - The new artifact-gated watcher is running and waiting for training completion.
   - No claim is made that the fine-tuned model is currently serving. The watcher must finish publishing the adapter and the new inference kernel must emit INFERENCE_READY.

### Dataset integrity

- Existing train and validation JSONL files passed UTF-8, JSON, role and duplicate checks.
- Dataset preparation now deduplicates seed and source examples together.
- Train and validation splits are checked for overlap.
- Dataset output is written atomically and includes SHA-256 hashes in a manifest.
- The existing JSONL files were not regenerated during this audit.

### Database and storage

1. PostgreSQL was only 12 MB and contained no orphan messages.
2. Existing conversation/message indexes and ownership RLS policies were present.
3. Two message content constraints conflicted: one allowed 50,000 characters while another allowed 24,000.
   - The obsolete wider constraint was removed.
   - The 24,000-character database constraint remains.
4. Avatar storage now uses one stable object per user instead of generating a new object for every upload.
   - The object path is user-id/profile.webp.
   - Uploads use upsert and a one-hour cache lifetime.
   - Insert, owner-select and owner-update storage policies are installed.
   - Public bucket reads remain available for profile image display.
5. Four indexes were reported unused by the performance advisor. They were retained because the project has very low traffic and the indexes support expected query paths; usage statistics are not sufficient evidence to drop them.
6. Supabase security advisor reports leaked-password protection is disabled. Enable it in the Supabase Auth password security settings.

### Cache, logs and temporary files

- Added scripts/maintenance.ps1. It is dry-run by default.
- It considers only expired/oversized Next.js cache, old temporary files, old Kaggle run logs and old Hugging Face datasets cache.
- It never targets user data, database data, training JSONL, notebooks, latest outputs, runtime credentials, Git history or model hub weights.
- Adapter staging folders and model-weight file extensions are excluded from temporary cleanup.
- Added tmp-training-output/ to .gitignore.
- One 244.61 MB stale Hugging Face datasets cache was removed after reviewing the dry-run report.
- node_modules and the Next.js build output were retained.

## Changed files

- app/api/chat/route.ts
- components/chat-app.tsx
- components/settings-form.tsx
- lib/chat/validation.ts
- ml/local_gateway.py
- ml/prepare_dataset.py
- ml/validate_dataset.py
- ml/requirements.txt
- kaggle/inference/inference.ipynb
- kaggle/training/watch-and-start-inference.ps1
- kaggle/inference/kernel-metadata.json is updated by the watcher only after the adapter dataset is published
- scripts/maintenance.ps1
- .gitignore
- supabase/migrations/20261205052756_avatar_storage.sql
- supabase/migrations/20261205055720_normalize_message_constraints.sql
- supabase/migrations/20261205055728_avatar_storage_upsert.sql

## Verification

- Dataset validator: PASS, 6,659 train / 206 validation, zero malformed rows, zero duplicate pairs and zero split overlap.
- Python compileall for ml/: PASS.
- Local gateway schema smoke test: PASS.
- PowerShell watcher parser: PASS.
- TypeScript typecheck: PASS.
- ESLint: PASS.
- Next.js production build: PASS.
- Supabase database size, row counts, orphan count, constraints, indexes and RLS policies were queried.
- Supabase security advisor: one warning for leaked-password protection disabled.
- Supabase performance advisor: four unused-index notices; indexes retained.

## Operations

Dry-run:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/maintenance.ps1

Apply reviewed cache cleanup:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/maintenance.ps1 -Apply

Dataset validation:
python ml/validate_dataset.py

Python syntax:
python -m compileall -q ml

Web checks:
pnpm typecheck
pnpm lint
pnpm build

Do not delete Kaggle training-data, Kaggle latest-output, runtime-private credentials, model hub weights, adapter artifacts or user conversations as part of routine cleanup.

## Post-audit inference recovery

- The first live model request exposed a local GPU runtime failure: Ollama reported that the installed CUDA PTX toolchain was unsupported by the local GPU runtime.
- The local gateway now explicitly sets num_gpu=0, num_ctx=4096 and num_thread=6. This keeps the local Qwen2.5 3B fallback on CPU and bounds its context and thread use.
- A direct Ollama CPU-only request returned HTTP 200.
- The local FastAPI gateway was restarted with the updated limits.
- The Cloudflare tunnel connector for inference.koharu.live was reconnected using the existing token file. The token itself was not printed.
- The public Aura health endpoint now reports status=ok and model=aura-local-qwen2.5-3b.
- A public model-completion smoke test returned HTTP 200 with a non-empty response.
- The Kaggle training kernel is still RUNNING. The artifact-gated watcher remains active and will publish the fine-tuned adapter before pushing the new inference kernel.

## Final guest-chat integration verification

- Vercel runtime logs showed HTTP 422 from the inference gateway. The web route was sending presence_penalty and stream fields that the strict FastAPI/Kaggle request schemas did not accept.
- Both unsupported fields were removed from the outbound request. Both gateways already return non-streaming responses.
- The corrected web application was rebuilt and redeployed to production.
- An unauthenticated POST to /api/chat then returned HTTP 200, a non-empty answer, and no persistence warning. This confirms the guest-chat path works without a login cookie.
- Production /api/health reports status=ok with the local Qwen2.5 3B fallback.
