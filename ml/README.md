# Aura local inference gateway

This small FastAPI gateway exposes the local Ollama model through Aura's authenticated OpenAI-compatible API. It is intended as a temporary local fallback while the Kaggle QLoRA training and hosted inference kernels are waiting for GPU capacity.

1. Install Ollama and pull the configured model (`qwen2.5:3b`).
2. Keep Ollama listening on `127.0.0.1:11434`.
3. Download the private `aura-ai-runtime-v1` Kaggle dataset into `kaggle/runtime-private/` so `gateway_secret.txt` is present. Never commit this folder.
4. Install `ml/requirements.txt` and run `python -m uvicorn ml.local_gateway:app --host 0.0.0.0 --port 8000`.
5. The Cloudflare tunnel forwards `inference.koharu.live` to port 8000.

The gateway checks the bearer key, limits local generation length, and returns an OpenAI-compatible completion response. Do not expose Ollama's port 11434 publicly.
