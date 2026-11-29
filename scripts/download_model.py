#!/usr/bin/env python3
"""Download the SignBridge model weights from the command line.

The web app downloads the model automatically the first time you open it, so
you only need this script for offline setup, Docker images or CI.

    python scripts/download_model.py

Set SIGNBRIDGE_MODEL_URL to download from a different base URL.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from signbridge.web.model_setup import MODEL_FILES, base_url, download_file, is_present, sha256_of  # noqa: E402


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
