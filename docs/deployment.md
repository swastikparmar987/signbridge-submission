# Deployment

SignBridge has two parts:

- **Backend** (`signbridge/web/app.py`): a FastAPI server that runs Ensemble V2 with ONNX Runtime.
- **Frontend** (`signbridge-web/`): a Next.js app. It proxies `/api/*` to the backend, using `SIGNBRIDGE_API_URL` (default `http://127.0.0.1:8001`).

## Model weights

The trained weights are published as assets on the [`model-v1` release](https://github.com/swastikparmar987/signbridge/releases/tag/model-v1) and are not stored in git.

| File | Size | Used by |
|---|---|---|
| `trained_models/full_2731/ensemble_v2/exp16.int8.onnx` | 22 MB | Backend (Conformer) |
| `trained_models/full_2731/ensemble_v2/exp17.int8.onnx` | 33 MB | Backend (Pyramid BiGRU) |
| `data/dictionary_exemplars_32.npz` | 15 MB | 3D sign animations (Dictionary, Practice) |
| `api/model/model.onnx.data` | 23 MB | Serverless API on Vercel |

You get them in one of two ways:

- **Automatically.** The first time someone opens the website, the backend downloads the ensemble and the 3D sign animations in the background and the page shows progress. When the download finishes, the model loads without a restart.
- **Ahead of time.** Run `python scripts/download_model.py`. This is useful for Docker images, CI and offline machines.

Both ways check every file against its SHA-256 checksum. The file list lives in one place, `signbridge/web/model_setup.py`. To mirror the files somewhere else, set `SIGNBRIDGE_MODEL_URL` to a base URL that serves them under the same names.

## Local

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
PYTHONPATH=. python -m uvicorn signbridge.web.app:app --host 127.0.0.1 --port 8001

# second terminal
cd signbridge-web && npm install && npm run dev
```

The backend uses ONNX Runtime automatically when PyTorch or the PyTorch checkpoints aren't present. Set `SIGNBRIDGE_USE_ONNX=1` to force it.

## Docker

The root `Dockerfile` builds the frontend and backend into one image (port 3099) and fetches the Kokoro text-to-speech voice during the build.

```bash
docker build -t signbridge .
docker run -p 3099:3099 signbridge
```

To bake the recognition model into the image instead of downloading it on first launch, add `RUN python scripts/download_model.py` after the `COPY . /app` step.

## Render

`deploy/render.yaml` and `deploy/Dockerfile.render` describe a backend-only Render service. Point Render's Blueprint at `deploy/render.yaml`.

## Vercel

The lightweight serverless API in `api/` is described in [vercel.md](vercel.md).

## Environment variables

See [`.env.example`](../.env.example). All of them are optional:

| Variable | Purpose |
|---|---|
| `SIGNBRIDGE_API_URL` | Where the frontend proxies `/api/*` (default `http://127.0.0.1:8001`) |
| `SIGNBRIDGE_USE_ONNX` | `1` forces the ONNX Runtime backend |
| `SIGNBRIDGE_MODEL_URL` | Alternative base URL for the model weights |
| `GROQ_API_KEY` | Enables the LLM step that rewrites recognised signs as fluent English. Without it, rule-based ASL grammar is used |
