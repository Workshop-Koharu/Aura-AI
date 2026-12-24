# Aura AI

Aura is a Korean-first conversational AI web app built by **KCS - Koharu Coding Server**.

## Architecture

- **Web:** Next.js App Router, React, TypeScript, deployed on Vercel.
- **Auth and history:** Supabase Auth + PostgreSQL with Row Level Security.
- **Guest chat:** no account required; guest requests are handled without database persistence.
- **Model:** Qwen3-1.7B with a QLoRA adapter trained on Kaggle.
- **Inference:** private Kaggle GPU notebook, exposed through the existing Cloudflare Tunnel.
- **Domain:** https://aura.koharu.live

## Local development

1. Install Node.js and pnpm.
2. Copy `.env.example` to `.env.local`.
3. Set the Supabase URL and publishable key.
4. Set the model endpoint and private gateway key.
5. Run:

```bash
pnpm install
pnpm dev
```

## Environment variables

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Public application URL |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase publishable key |
| `AURA_MODEL_API_URL` | Private inference endpoint |
| `AURA_GATEWAY_SECRET` | Server-only key shared with the inference service |

Never expose the gateway key in browser code or commit environment files.

## Database

The `supabase/migrations` directory contains schema hardening and indexes. User-owned conversations and messages are protected by RLS. Guest messages are not written to the database.

## Fine-tuning

- Base checkpoint: `Qwen/Qwen3-1.7B` (Apache-2.0).
- Method: 4-bit NF4 QLoRA, LoRA rank 16, assistant-only loss.
- Dataset preparation: `ml/prepare_dataset.py`.
- Kaggle input dataset: `koharu81/aura-korean-sft-v1`.
- Training notebook: `kaggle/training/train.ipynb`.
- Inference notebook: `kaggle/inference/inference.ipynb`.

The training input is derived from `CarrotAI/ko-instruction-dataset` (Apache-2.0) plus a small set of original Aura examples. Training and validation splits are generated deterministically.

## Validation

```bash
pnpm typecheck
pnpm lint
pnpm build
```

The model endpoint is intentionally reported unavailable until the Kaggle inference notebook is running and its health check succeeds.

## Optional runtime switches

- AURA_INFERENCE_ENABLED: set to false to disable model inference; defaults to true when unset.
- AURA_WEB_SEARCH_ENABLED: set to false to disable web search; defaults to true when unset.

These are server-side environment variables. The API request and response format is unchanged.
