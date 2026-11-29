#!/usr/bin/env python3
"""Download the SignBridge model weights from the command line.

The web app downloads the model automatically the first time you open it, so
you only need this script for offline setup, Docker images or CI.

    python scripts/download_model.py

Set SIGNBRIDGE_MODEL_URL to download from a different base URL.
"""
import importlib.util
import sys
from pathlib import Path

# Load model_setup.py on its own, so this script needs only the Python standard library
# (importing the signbridge.web package would also start loading the web app).
_spec = importlib.util.spec_from_file_location(
    "model_setup", Path(__file__).resolve().parent.parent / "signbridge" / "web" / "model_setup.py"
)
_ms = importlib.util.module_from_spec(_spec)
sys.modules["model_setup"] = _ms  # dataclasses look the module up by name
_spec.loader.exec_module(_ms)
MODEL_FILES, base_url, download_file, is_present, sha256_of = (
    _ms.MODEL_FILES, _ms.base_url, _ms.download_file, _ms.is_present, _ms.sha256_of,
)


def main() -> int:
    print(f"Model source: {base_url()}")
    ok = True
    for f in MODEL_FILES:
        dest = f.path()
        if is_present(f) and sha256_of(dest) == f.sha256:
            print(f"[ok] {f.asset} already downloaded")
            continue

        def progress(done: int, total: int, name: str = f.asset) -> None:
            if total:
                print(f"\r[..] {name}: {done / 1e6:.1f} / {total / 1e6:.1f} MB", end="", flush=True)

        try:
            download_file(f, on_progress=progress)
            print(f"\r[ok] {f.asset} saved to {f.dest}" + " " * 20)
        except RuntimeError as e:
            print(f"\n[!!] {e}")
            ok = False

    print("All model files are ready." if ok else "Some files failed. Re-run the script to retry.")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
