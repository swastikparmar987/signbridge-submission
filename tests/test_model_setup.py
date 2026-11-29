"""Tests for the model downloader, using a local file:// source instead of GitHub."""
import hashlib
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from signbridge.web import model_setup
from signbridge.web.model_setup import ModelDownloader, ModelFile, download_file


def _make_release(tmp: Path, files: dict) -> list:
    """Write fake release assets and return matching ModelFile entries."""
    src = tmp / "release"
    src.mkdir()
    entries = []
    for name, data in files.items():
        (src / name).write_bytes(data)
        entries.append(ModelFile(name, f"models/{name}", hashlib.sha256(data).hexdigest(), "ensemble"))
    return entries


def _wait_for(downloader: ModelDownloader, statuses, timeout: float = 10.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        state = downloader.state()
        if state["status"] in statuses:
            return state
        time.sleep(0.02)
    raise AssertionError(f"timed out; last state {downloader.state()}")


class TestModelSetup(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.root = self.tmp / "project"
        self.root.mkdir()

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def _env(self):
        return mock.patch.dict("os.environ", {"SIGNBRIDGE_MODEL_URL": (self.tmp / "release").as_uri()})

    def test_downloads_verifies_and_calls_on_ready(self) -> None:
        entries = _make_release(self.tmp, {"a.onnx": b"a" * 5000, "b.onnx": b"b" * 3000})
        loaded = threading.Event()
        with self._env(), mock.patch.object(model_setup, "MODEL_FILES", entries):
            dl = ModelDownloader(groups=("ensemble",), root=self.root, on_ready=loaded.set)
            self.assertEqual(dl.state()["status"], "missing")
            dl.start()
            state = _wait_for(dl, {"ready", "error"})
        self.assertEqual(state["status"], "ready", state)
        self.assertTrue(loaded.is_set())
        self.assertEqual(state["bytes_done"], 8000)
        self.assertEqual(state["bytes_total"], 8000)
        self.assertEqual((self.root / "models/a.onnx").read_bytes(), b"a" * 5000)

    def test_checksum_mismatch_reports_error_and_leaves_no_file(self) -> None:
        entries = _make_release(self.tmp, {"a.onnx": b"real bytes"})
        bad = [ModelFile("a.onnx", "models/a.onnx", "0" * 64, "ensemble")]
        with self._env(), mock.patch.object(model_setup, "MODEL_FILES", bad):
            dl = ModelDownloader(groups=("ensemble",), root=self.root)
            dl.start()
            state = _wait_for(dl, {"ready", "error"})
        self.assertEqual(state["status"], "error")
        self.assertIn("checksum", state["error"])
        self.assertFalse((self.root / "models/a.onnx").exists())
        self.assertEqual(list((self.root / "models").glob("*.part")), [])
        del entries

    def test_missing_asset_reports_error(self) -> None:
        (self.tmp / "release").mkdir()
        entries = [ModelFile("nope.onnx", "models/nope.onnx", "0" * 64, "ensemble")]
        with self._env(), mock.patch.object(model_setup, "MODEL_FILES", entries):
            dl = ModelDownloader(groups=("ensemble",), root=self.root)
            dl.start()
            state = _wait_for(dl, {"ready", "error"})
        self.assertEqual(state["status"], "error")
        self.assertIn("Could not download nope.onnx", state["error"])

    def test_start_is_idempotent_while_downloading(self) -> None:
        entries = _make_release(self.tmp, {"a.onnx": b"x" * 1000})
        gate = threading.Event()
        calls = []

        def slow_download(f, root, on_progress=None):
            calls.append(f.asset)
            gate.wait(5)
            return download_file(f, root, on_progress)

        with self._env(), mock.patch.object(model_setup, "MODEL_FILES", entries), mock.patch.object(
            model_setup, "download_file", slow_download
        ):
            dl = ModelDownloader(groups=("ensemble",), root=self.root)
            dl.start()
            dl.start()
            dl.start()
            gate.set()
            state = _wait_for(dl, {"ready", "error"})
        self.assertEqual(state["status"], "ready", state)
        self.assertEqual(calls, ["a.onnx"])

    def test_already_present_is_ready_without_downloading(self) -> None:
        entries = _make_release(self.tmp, {"a.onnx": b"y" * 10})
        (self.root / "models").mkdir()
        (self.root / "models/a.onnx").write_bytes(b"y" * 10)
        with mock.patch.object(model_setup, "MODEL_FILES", entries):
            dl = ModelDownloader(groups=("ensemble",), root=self.root)
        self.assertEqual(dl.state()["status"], "ready")


if __name__ == "__main__":
    unittest.main()
