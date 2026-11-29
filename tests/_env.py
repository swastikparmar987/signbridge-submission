"""What optional pieces are available, so tests can skip cleanly instead of failing.

The core test suite runs with only ``requirements.txt`` and ``requirements-dev.txt``.
Tests that need the downloaded model, PyTorch, Kokoro TTS or the (large, separately
distributed) ASL Citizen caches skip with a reason when those aren't present.
"""
import importlib.util
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
_ENSEMBLE_DIR = PROJECT_ROOT / "trained_models" / "full_2731" / "ensemble_v2"

HAS_TORCH = importlib.util.find_spec("torch") is not None
HAS_KOKORO = importlib.util.find_spec("kokoro_onnx") is not None and (
    PROJECT_ROOT / "trained_models" / "tts" / "kokoro-v0_19.onnx"
).exists()
HAS_MODEL = any(
    (_ENSEMBLE_DIR / name).exists()
    for name in ("exp16.onnx", "exp17.onnx", "exp16.int8.onnx", "exp17.int8.onnx")
)
HAS_LANDMARK_CACHE = (PROJECT_ROOT / "landmark_cache_packed" / "test_x.npy").exists()
HAS_EXEMPLARS = (PROJECT_ROOT / "data" / "dictionary_exemplars_32.npz").exists()

NEEDS_MODEL = "model weights not downloaded (run scripts/download_model.py)"
NEEDS_TORCH = "PyTorch not installed"
NEEDS_KOKORO = "Kokoro TTS not installed"
NEEDS_LANDMARK_CACHE = "ASL Citizen landmark cache (landmark_cache_packed/) not present"
NEEDS_EXEMPLARS = "dictionary exemplar cache (data/dictionary_exemplars_32.npz) not present"
