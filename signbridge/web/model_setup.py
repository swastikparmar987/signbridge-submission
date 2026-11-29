"""Download and verify SignBridge model weights.

The trained weights are published as GitHub Release assets rather than kept in
git. This module is the single source of truth for which files exist, where
they go and their SHA-256 checksums. It is used both by the web backend (which
downloads in the background when the website is first opened) and by
``scripts/download_model.py`` (for offline or scripted setup).
"""
from __future__ import annotations

import hashlib
import os
import tempfile
import threading
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional

PROJECT_ROOT = Path(__file__).resolve().parents[2]

DEFAULT_BASE_URL = "https://github.com/swastikparmar987/signbridge/releases/download/model-v1"
CHUNK_SIZE = 1 << 20


@dataclass(frozen=True)
class ModelFile:
    asset: str
    dest: str
    sha256: str
    group: str  # "web": needed by the web app. "serverless": the lightweight Vercel API model.

    def path(self, root: Path = PROJECT_ROOT) -> Path:
        return root / self.dest


MODEL_FILES: List[ModelFile] = [
    ModelFile(
        "exp16.int8.onnx",
        "trained_models/full_2731/ensemble_v2/exp16.int8.onnx",
        "edbaf9a163c152b0db67444146e9b1a069c4d1066c2cfbac31a70a23f182ad28",
        "web",
    ),
    ModelFile(
        "exp17.int8.onnx",
        "trained_models/full_2731/ensemble_v2/exp17.int8.onnx",
        "9ef36d8947daaec0906cc05eddaa09b4490e242ea1cc5fce2337a6427e20a0b1",
        "web",
    ),
    ModelFile(
        # 3D hand animations for all 2,731 signs (Dictionary and Practice)
        "dictionary_exemplars_32.npz",
        "data/dictionary_exemplars_32.npz",
        "46599de4a2e9f44dad720bedac5efbe19aecb69f64925cef7b6f8bb473770d74",
        "web",
    ),
    ModelFile(
        "model.onnx.data",
        "api/model/model.onnx.data",
        "6a14e983aeb24e9ad384a9b86b7d4f3adff212e0bb3803188270856b598b9126",
        "serverless",
    ),
]


def base_url() -> str:
    return os.environ.get("SIGNBRIDGE_MODEL_URL", DEFAULT_BASE_URL).rstrip("/")


def files_for(groups: Iterable[str]) -> List[ModelFile]:
    wanted = set(groups)
    return [f for f in MODEL_FILES if f.group in wanted]


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(CHUNK_SIZE), b""):
            h.update(chunk)
    return h.hexdigest()


def is_present(f: ModelFile, root: Path = PROJECT_ROOT) -> bool:
    """Cheap check used on every status call: the file exists and is non-empty.

    Checksums are verified once, right after each download.
    """
    p = f.path(root)
    return p.is_file() and p.stat().st_size > 0


def download_file(
    f: ModelFile,
    root: Path = PROJECT_ROOT,
    on_progress: Optional[Callable[[int, int], None]] = None,
) -> None:
    """Download one file to a temp file, verify its checksum, then move it into place.

    Raises ``RuntimeError`` on network errors or a checksum mismatch. Never leaves a
    partial file at the destination.
    """
    dest = f.path(root)
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = f"{base_url()}/{f.asset}"
    fd, tmp_name = tempfile.mkstemp(dir=dest.parent, prefix=f".{f.asset}.", suffix=".part")
    tmp = Path(tmp_name)
    try:
        try:
            with urllib.request.urlopen(url, timeout=60) as resp, os.fdopen(fd, "wb") as out:
                total = int(resp.headers.get("Content-Length") or 0)
                done = 0
                while True:
                    chunk = resp.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    out.write(chunk)
                    done += len(chunk)
                    if on_progress:
                        on_progress(done, total)
        except Exception as e:  # network, HTTP 404, DNS, timeouts
            raise RuntimeError(f"Could not download {f.asset} from {url}: {e}") from e
        got = sha256_of(tmp)
        if got != f.sha256:
            raise RuntimeError(f"{f.asset} failed its checksum (got {got[:12]}…). Please retry.")
        tmp.replace(dest)
    finally:
        tmp.unlink(missing_ok=True)


class ModelDownloader:
    """Downloads missing model files on a background thread and reports progress.

    ``on_ready`` runs after all files are verified (for example, to load the model)
    so the app can go from "no model" to "ready" without a restart.
    """

    def __init__(
        self,
        groups: Iterable[str] = ("web",),
        root: Path = PROJECT_ROOT,
        on_ready: Optional[Callable[[], None]] = None,
    ) -> None:
        self.files = files_for(groups)
        self.root = root
        self.on_ready = on_ready
        self._lock = threading.Lock()
        self._thread: Optional[threading.Thread] = None
        self._state: Dict[str, Any] = {"status": "ready" if self.files_present() else "missing"}

    def files_present(self) -> bool:
        return all(is_present(f, self.root) for f in self.files)

    def state(self) -> Dict[str, Any]:
        with self._lock:
            state = dict(self._state)
        state["files"] = [
            {"name": f.asset, "present": is_present(f, self.root)} for f in self.files
        ]
        return state

    def _update(self, **changes: Any) -> None:
        with self._lock:
            self._state.update(changes)

    def mark_ready(self) -> None:
        self._update(status="ready", error=None)

    def start(self) -> Dict[str, Any]:
        """Start downloading if needed. Safe to call repeatedly."""
        with self._lock:
            busy = self._thread is not None and self._thread.is_alive()
            if not busy and self._state.get("status") != "ready":
                self._state = {"status": "downloading", "error": None}
                self._thread = threading.Thread(target=self._run, name="model-download", daemon=True)
                self._thread.start()
        return self.state()

    def _remote_size(self, f: ModelFile) -> int:
        try:
            req = urllib.request.Request(f"{base_url()}/{f.asset}", method="HEAD")
            with urllib.request.urlopen(req, timeout=20) as resp:
                return int(resp.headers.get("Content-Length") or 0)
        except Exception:
            return 0

    def _run(self) -> None:
        try:
            todo = [f for f in self.files if not is_present(f, self.root)]
            sizes = {f.asset: self._remote_size(f) for f in todo}
            total = sum(sizes.values())
            finished = 0
            self._update(bytes_done=0, bytes_total=total, num_files=len(todo), file_index=0)
            for i, f in enumerate(todo, start=1):
                self._update(current_file=f.asset, file_index=i)

                def progress(done: int, size: int, base: int = finished) -> None:
                    self._update(bytes_done=base + done)
                    if not total and size:
                        self._update(bytes_total=size)

                download_file(f, self.root, progress)
                finished += sizes.get(f.asset) or f.path(self.root).stat().st_size
                self._update(bytes_done=finished)
            self._update(status="loading", current_file=None)
            if self.on_ready:
                self.on_ready()
            self.mark_ready()
        except Exception as e:
            self._update(status="error", error=str(e))
