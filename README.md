<div align="center">

<img src="signbridge-web/public/logo.png" alt="SignBridge logo" width="110">

# SignBridge

### Real-time American Sign Language recognition, translation and learning, in the browser

<p>
<img src="https://img.shields.io/badge/Top--1_accuracy-71.89%25-FF7A00?style=flat-square" alt="Top-1 accuracy 71.89%">
<img src="https://img.shields.io/badge/Top--5_accuracy-90.38%25-FF7A00?style=flat-square" alt="Top-5 accuracy 90.38%">
<img src="https://img.shields.io/badge/signs-2%2C731-1F1A2E?style=flat-square" alt="2,731 signs">
<img src="https://img.shields.io/badge/latency-~12_ms-1F1A2E?style=flat-square" alt="about 12 ms latency">
</p>
<p>
<a href="https://github.com/swastikparmar987/signbridge-submission/actions/workflows/ci.yml"><img src="https://github.com/swastikparmar987/signbridge-submission/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-blue?style=flat-square" alt="Apache 2.0 license"></a>
<img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.10+">
<img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI">
<img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16">
<img src="https://img.shields.io/badge/ONNX_Runtime-005CED?style=flat-square&logo=onnx&logoColor=white" alt="ONNX Runtime">
<img src="https://img.shields.io/badge/MediaPipe-0097A7?style=flat-square&logo=google&logoColor=white" alt="MediaPipe">
</p>

<img src=".github/assets/demo.webp" alt="SignBridge recognising the ASL sign LABEL live from a webcam and turning it into the sentence 'I am labeling the items.'" width="800">

<sub>Live demo: a signer makes the ASL sign <b>LABEL</b>. SignBridge tracks both hands, recognises the sign at 99% confidence and writes the sentence aloud. (Clip from the ASL Citizen test set; the signer's face is blurred.)</sub>

</div>

---

## What is SignBridge?

SignBridge turns a webcam into an **American Sign Language (ASL) interpreter**. It tracks your hands in the browser with MediaPipe, describes every frame with **476 kinematic features**, and recognises **2,731 ASL signs** with an ensemble of a Conformer and a Pyramid BiGRU. Recognised signs become English sentences that are spoken aloud.

It's also a place to **learn**. A 3D dictionary shows how every sign is made, a practice game scores your signing, and the Custom Sign Learner picks up a new sign from just 3 recordings.

<table>
<tr>
<td align="center" width="33%"><h3>71.89%</h3>Top-1 accuracy on <b>32,941</b> test clips from <b>11 signers never seen</b> in training</td>
<td align="center" width="33%"><h3>2,731</h3>ASL signs recognised, plus fingerspelling and continuous signing</td>
<td align="center" width="33%"><h3>~12 ms</h3>per prediction on a CPU, with no GPU or PyTorch needed (ONNX Runtime)</td>
</tr>
</table>

## Contents

- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Quick start](#quick-start)
- [Results](#results)
- [Architecture](#architecture)
- [REST API](#rest-api)
- [Project structure](#project-structure)
- [Contributing](#contributing)
- [License](#license)

---

## Screenshots

<table>
<tr>
<td width="50%"><img src=".github/assets/screen-live-recognition.webp" alt="Live studio recognising a sign with the hand skeleton drawn over the video"><p align="center"><b>Live studio</b>: hand tracking, top-5 signs and the translated sentence</p></td>
<td width="50%"><img src=".github/assets/screen-studio-menu.webp" alt="Studio menu with Words, Continuous and Fingerspelling modes"><p align="center"><b>Three ways to sign</b>: single words, continuous sentences, fingerspelling</p></td>
</tr>
<tr>
<td width="50%"><img src=".github/assets/screen-dictionary.webp" alt="3D sign dictionary showing animated hands signing FRIEND with step-by-step instructions"><p align="center"><b>3D dictionary</b>: all 2,731 signs animated, with how-to steps</p></td>
<td width="50%"><img src=".github/assets/screen-custom-learner.webp" alt="Custom Sign Learner: pick a sign, record 3 clips, test it"><p align="center"><b>Custom Sign Learner</b>: teach it your own sign from 3 clips</p></td>
</tr>
<tr>
<td width="50%"><img src=".github/assets/screen-practice.webp" alt="Practice game with four levels of signs"><p align="center"><b>Practice</b>: copy the sign on camera and get scored</p></td>
<td width="50%"><img src=".github/assets/screen-landing.webp" alt="SignBridge landing page"><p align="center"><b>Landing page</b>, which opens with a 3D intro</p></td>
</tr>
</table>

### The landing page: two hands, ten moments

The landing page tells the story with two 3D hands, a signer and a listener, joined by a bridge of light. Beyond signing, they react to you:

<p align="center"><img src=".github/assets/landing-moments.webp" alt="The signer fingerspells HELLO; each letter crosses the light bridge and lands in a glowing row, then the hands meet in a high five" width="720"></p>

| Moment | What happens | Where |
|---|---|---|
| **First touch** | The hands reach in from both sides, index fingers nearly meet, and a spark lights the bridge | Opening |
| **Light painting** | Fingertips leave trails of light that drift to the listener | How it works |
| **Fall apart, come together** | The signer dissolves into its 21 tracking points, which fly across and rebuild it | How it works |
| **Sign to sound** | Each sign travels as a sound wave; the English word lands on the listener and is spoken | How it works |
| **Shared heartbeat** | On "I love you", both hands pulse together and the light braids into a double stream | Moments |
| **Catch the light** | Click anywhere to throw a spark that the listener catches | Anywhere |
| **High five** | Click the listener and the hands meet in the middle | Anywhere |
| **Spell your name** | Type a name; it's fingerspelled letter by letter and assembles in light | Try it |
| **Ask the hands** | Say something; the signer signs it and the listener answers | Try it |
| **Mirror me** | Turn on your camera and the 3D hand copies yours, finger by finger | Try it |

---

## How it works

```mermaid
flowchart LR
    A["🎥 Webcam"] --> B["✋ MediaPipe Hands<br/>21 points × 2 hands<br/>(runs in the browser)"]
    B --> C["🪟 32-frame window"]
    C --> D["📐 476 kinematic features<br/>per frame"]
    D --> E["🧠 Conformer"]
    D --> F["🧠 Pyramid BiGRU"]
    E --> G["⚖️ Weighted blend<br/>0.55 / 0.45"]
    F --> G
    G --> H{"🚦 Is it a sign?<br/>NO_SIGN gate"}
    H -- yes --> I["🏷️ Top-5 signs"]
    H -- no --> C
    I --> J["💬 ASL grammar → English"]
    J --> K["🔊 Speech"]
```

**1. Find the hands.** MediaPipe tracks 21 points on each hand, in the browser, so video never leaves your computer. Only hand coordinates are sent to the backend.

<p align="center"><img src=".github/assets/hand-landmarks.webp" alt="MediaPipe 21-point hand model" width="720"></p>

**2. Describe the motion.** Raw coordinates aren't enough to tell similar signs apart. Each frame is centred on the wrist and scaled to the palm, then expanded into **476 features**: positions, velocities, bone directions, finger bend, fingertip distances, palm orientation and how the two hands move relative to each other.

<p align="center"><img src=".github/assets/features.webp" alt="Breakdown of the 476 features per frame" width="720"></p>

**3. Recognise the sign.** Two different networks each score all 2,731 signs, and their answers are blended. A separate "is this a sign at all?" head (NO_SIGN gate) keeps resting hands from producing false words. It produced **zero false signs on 100 resting-hand streams**.

**4. Speak it.** Recognised signs (glosses) are turned into an English sentence with ASL grammar rules and an LLM fallback, then read aloud with offline Kokoro text-to-speech.

---

## Quick start

You need **Python 3.10+** and **Node.js 20+**. Then it's one command:

```bash
git clone https://github.com/swastikparmar987/signbridge-submission.git
cd signbridge-submission
python3 start.py          # Windows: python start.py
```

The first run installs everything (a few minutes), starts SignBridge and opens **http://localhost:3000** in your browser. That's the only address you need. The landing page is at `/` and the studio is at `/app`. Allow camera access when asked, and press **Ctrl+C** in the terminal to stop.

<details>
<summary>Prefer to start the two parts yourself?</summary>

SignBridge is a FastAPI server (the AI, on port 8001) and a Next.js website (port 3000) that talks to it. In two terminals:

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
PYTHONPATH=. python -m uvicorn signbridge.web.app:app --host 127.0.0.1 --port 8001
```

```bash
cd signbridge-web && npm install && npm run dev
```

Then open http://localhost:3000.
</details>

### First launch

The first time you open SignBridge, it downloads the recognition model and the 3D sign animations (about 73 MB) automatically and shows the progress. When the download finishes, the studio opens on its own, with no restart. Every file is checked against its SHA-256 checksum, and later launches start instantly.

<p align="center"><img src=".github/assets/screen-first-launch.webp" alt="First-launch screen downloading the recognition model with a progress bar" width="640"></p>

To install the model ahead of time instead (for example for Docker, CI or an offline machine), run `python scripts/download_model.py`.

> [!TIP]
> The studio starts in **Conversation mode**, which listens for about 100 everyday signs and is the most accurate. To use all 2,731 signs, open the studio's settings (⚙️) and switch **Conversation mode** off.

The deployed model is an INT8 build of Ensemble V2 for fast CPU inference. On 4,000 test clips it scored 71.75% Top-1 against 71.80% for the full-precision model, and gave the same top answer 99.3% of the time.

More setup options, including Docker, Render, Vercel and environment variables, are in [docs/deployment.md](docs/deployment.md).

---

## Results

All numbers are on the official **ASL Citizen** test split: **32,941 clips, 2,731 signs, 11 signers never seen** in training or validation. Model choice, ensemble weights and thresholds were tuned on the validation split only.

| Metric | Conformer (exp16) | Pyramid BiGRU (exp17) | **Ensemble V2 (deployed)** |
|---|---|---|---|
| Top-1 | 70.66% | 69.43% | **71.89%** |
| Top-3 | 85.80% | 85.53% | **87.01%** |
| Top-5 | 89.27% | 89.22% | **90.38%** |
| Macro F1 | 70.03% | 68.67% | **71.21%** |
| NO_SIGN AUROC | 0.99984 | 0.99952 | 0.99981 |
| Latency per window | | | 11.87 ms (ONNX, Apple M2 Pro) |

### From 34.8% to 71.9% in 17 experiments

<p align="center"><img src=".github/assets/accuracy-progression.webp" alt="Test Top-1 accuracy rising from 34.8% for the baseline GRU to 71.9% for Ensemble V2" width="820"></p>

The biggest jump (**52.7% → 70.7%**) came from replacing raw coordinates with the 476 kinematic features. Describing the hand better mattered far more than further classifier tuning.

<details>
<summary><b>All experiments</b></summary>

| Experiment | Model | Top-1 | Top-3 | Top-5 | Macro F1 |
|---|---|---|---|---|---|
| Baseline | GRU (126-D coordinates) | 34.84% | | 61.54% | |
| exp1 | GRU + augmentation | 36.56% | 55.69% | 63.21% | 36.36% |
| exp2 | BiGRU + attention pooling | 47.47% | 65.90% | 72.32% | 47.25% |
| exp3 | + velocity features | 45.69% | 65.05% | 71.62% | 45.41% |
| exp4 | Masked BiGRU | 43.05% | 61.98% | 68.89% | 42.91% |
| exp5 | + label smoothing, cosine LR | 48.62% | 66.92% | 72.89% | 48.43% |
| exp6 | + class balancing | 48.91% | 66.96% | 72.75% | 48.65% |
| exp7 | BiGRU + ArcFace | 49.75% | 68.40% | 74.35% | 49.82% |
| exp8 | + domain augmentation | 49.20% | 68.50% | 74.72% | 49.07% |
| exp9 | BiGRU + true ArcFace | 51.09% | 69.92% | 75.97% | 50.41% |
| exp11 | Adapter + BiGRU-ArcFace | 51.24% | 70.18% | 76.16% | 50.56% |
| exp12 | ST-GCN + ArcFace | 31.91% | 49.12% | 56.34% | 30.35% |
| exp13 | + skeleton warp | 51.41% | 70.06% | 76.33% | 50.26% |
| exp14c | Adapter + BiGRU (261-D) | 52.70% | 71.41% | 77.46% | 51.87% |
| exp17 | Pyramid BiGRU (476-D) | 69.43% | 85.53% | 89.22% | 68.67% |
| exp16 | Conformer (476-D) | 70.66% | 85.80% | 89.27% | 70.03% |
| **Ensemble V2** | **exp16 + exp17** | **71.89%** | **87.01%** | **90.38%** | **71.21%** |

</details>

### Training

<p align="center"><img src=".github/assets/training-curves.webp" alt="Training loss and validation accuracy for both models" width="820"></p>

### Works for new signers, and under noise

<table>
<tr>
<td width="50%"><img src=".github/assets/per-signer.webp" alt="Per-signer accuracy for the 11 unseen test signers"></td>
<td width="50%"><img src=".github/assets/robustness.webp" alt="Accuracy under mirrored input, offset crops and dropped frames"></td>
</tr>
<tr>
<td>Top-1 ranges from <b>61.8% to 84.8%</b> across the 11 unseen signers (Top-5: 84.3% to 97.7%).</td>
<td>Accuracy holds up with <b>mirrored (left-handed) input</b>, offset crops and <b>20% of frames dropped</b>.</td>
</tr>
</table>

**Where it still struggles:** the most common mix-ups (`ART`↔`DRAW`, `RAZOR`↔`SHAVE`, `OR`↔`THEN`) are noun/verb pairs or signs that differ mainly by facial expression or location. A hands-only model can't fully see those.

---

## Architecture

<p align="center"><img src=".github/assets/architecture.webp" alt="System layers: presentation, API, recognition, language and speech, data and models" width="820"></p>

| | Conformer (exp16) | Pyramid BiGRU (exp17) |
|---|---|---|
| Input | 32 frames × 476 features | 32 frames × 476 features |
| Encoder | 4 Conformer blocks, 6 heads, width 384 | 3 residual BiGRU layers, hidden 320 |
| Pooling | Masked mean + max + attention → 512-D | same |
| Head | Sub-center ArcFace (2 centres, s = 32, m = 0.30) + NO_SIGN head | same |
| Parameters | 14.0 M | 11.2 M |
| Training | 38 epochs, 1.1 h on an M2 Pro | 30 epochs, 0.6 h, distilled from exp16 |

Both models are exported to ONNX, so the backend runs **without PyTorch** in a 512 MB container.

---

## Features

| | |
|---|---|
| 🎥 **Live recognition** | 32-frame window, about 12 ms per prediction |
| 🔁 **Continuous signing** | Motion-based segmentation splits a stream into separate signs |
| 🔤 **Fingerspelling** | Letter-by-letter spelling with a calibrated alphabet model |
| 🙌 **Custom Sign Learner** | Teach a new sign from 3 recordings, no retraining |
| 🗣️ **Translation and speech** | ASL grammar rules + LLM fallback, offline Kokoro TTS |
| 📚 **3D dictionary** | All 2,731 signs, animated, with step-by-step instructions |
| 🎮 **Practice game** | 4 levels; copy the sign and get scored |
| 📁 **Video upload** | Recognise signs in `.mp4`, `.mov` or `.webm` files |
| 🛠️ **Diagnostics** | Press `D` for live hand-tracking and latency telemetry |

## REST API

| Method | Route | Description |
|:---:|---|---|
| `GET` | `/api/health` | Server status, engine, class count, model metrics |
| `POST` | `/api/predict/sequence` | Predict from `{"sequence": [...]}` of shape `(32, 42, 3)` |
| `POST` | `/api/predict/video` | Multipart video upload (`.mp4`, `.mov`, `.webm`) |
| `GET` | `/api/vocabulary` | Paginated sign list with search |
| `GET` | `/api/demonstration/{gloss}` | Demo video metadata for a sign |
| `GET` | `/api/teach-me` | Random sign to practise |

## Project structure

```
signbridge-submission/
├── signbridge/              # Python package
│   ├── preprocessing/       #   landmark cleanup, normalisation, 476-D features
│   ├── models/, training/   #   Conformer, Pyramid BiGRU, ArcFace, training loop
│   ├── inference/           #   ONNX + PyTorch predictors, NO_SIGN gate
│   ├── continuous/          #   segmenter and decoder for continuous signing
│   ├── fingerspelling/      #   fingerspelling engine
│   ├── personalization/     #   Custom Sign Learner
│   ├── language/, tts/      #   gloss → English, text-to-speech
│   └── web/                 #   FastAPI backend
├── signbridge-web/          # Next.js studio frontend
├── api/                     # lightweight serverless API (Vercel)
├── trained_models/          # model configs (weights download on first launch)
├── data/vocabulary/         # curated sign lists (conversation, demo)
├── scripts/                 # training, evaluation and model download scripts
├── tests/                   # pytest suite (run in CI)
├── docs/                    # deployment, Vercel and fingerspelling guides
└── deploy/                  # Render configuration
```

---

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests and pull request guidelines.

## License

SignBridge is released under the [Apache License 2.0](LICENSE).

---

<div align="center">

<img src="signbridge-web/public/logo.png" alt="" width="36">

**SignBridge**: making sign language understood, one sign at a time.

<sub>Trained and evaluated on the <a href="https://www.microsoft.com/en-us/research/project/asl-citizen/">ASL Citizen</a> dataset. Hand tracking by <a href="https://developers.google.com/mediapipe">MediaPipe</a>.</sub>

</div>
