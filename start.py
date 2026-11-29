#!/usr/bin/env python3
"""Start SignBridge with one command:

    python3 start.py        (Windows: python start.py)

The first run installs the Python and Node.js dependencies (a few minutes).
Then it starts the AI server and the website together and opens
http://localhost:3000 in your browser. On first launch the website downloads
the recognition model automatically. Press Ctrl+C to stop everything.
"""
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.request
import venv
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "signbridge-web"
VENV = ROOT / ".venv"
BACKEND_PORT = int(os.environ.get("SIGNBRIDGE_BACKEND_PORT", "8001"))
FRONTEND_PORT = int(os.environ.get("PORT", "3000"))
URL = f"http://localhost:{FRONTEND_PORT}"
WINDOWS = os.name == "nt"


def say(msg: str) -> None:
    print(f"\033[38;5;208m▸\033[0m {msg}" if not WINDOWS else f"> {msg}", flush=True)


def venv_python() -> Path:
    return VENV / ("Scripts/python.exe" if WINDOWS else "bin/python")


def ensure_python_deps() -> None:
    py = venv_python()
    stamp = VENV / ".signbridge-installed"
    req = ROOT / "requirements.txt"
    if py.exists() and stamp.exists() and stamp.stat().st_mtime >= req.stat().st_mtime:
        return
    if not py.exists():
        say("Creating a Python environment in .venv …")
        venv.create(VENV, with_pip=True)
    say("Installing Python packages (first run only) …")
    subprocess.check_call([str(py), "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-r", str(req)])
    stamp.touch()


NODE_HELP = "Install Node.js (the LTS version) from https://nodejs.org, then run SignBridge again."


def npm() -> str:
    exe = shutil.which("npm.cmd" if WINDOWS else "npm")
    if not exe:
        sys.exit("\nSignBridge needs Node.js, and it isn't installed.\n" + NODE_HELP)
    return exe


def check_node() -> None:
    node = shutil.which("node")
    if not node:
        sys.exit("\nSignBridge needs Node.js, and it isn't installed.\n" + NODE_HELP)
    try:
        major = int(subprocess.check_output([node, "--version"], text=True).strip().lstrip("v").split(".")[0])
    except Exception:
        return
    if major < 20:
        sys.exit(f"\nSignBridge needs Node.js 20 or newer (you have {major}).\n" + NODE_HELP)


def ensure_node_deps() -> None:
    if (WEB / "node_modules" / ".bin").exists():
        return
    say("Installing website packages (first run only) …")
    subprocess.check_call([npm(), "install", "--no-audit", "--no-fund", "--loglevel=error"], cwd=WEB)


def wait_for(url: str, seconds: float) -> bool:
    deadline = time.time() + seconds
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2):
                return True
        except Exception:
            time.sleep(0.5)
    return False


def port_busy(port: int) -> bool:
    import socket

    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


def main() -> int:
    if sys.version_info < (3, 10):
        sys.exit("\nSignBridge needs Python 3.10 or newer.\nInstall it from https://www.python.org/downloads/, then run SignBridge again.")
    check_node()
    for port in (BACKEND_PORT, FRONTEND_PORT):
        if port_busy(port):
            sys.exit(f"Port {port} is already in use. Close whatever is using it (maybe another SignBridge window) and try again.")

    ensure_python_deps()
    ensure_node_deps()

    def on_ctrl_c(*_):
        # Ctrl+C also reaches the servers, so stop quietly instead of reporting a crash
        raise KeyboardInterrupt

    signal.signal(signal.SIGINT, on_ctrl_c)
    env = {**os.environ, "PYTHONPATH": str(ROOT), "SIGNBRIDGE_API_URL": f"http://127.0.0.1:{BACKEND_PORT}"}
    procs = []
    try:
        say("Starting the AI server …")
        procs.append(subprocess.Popen(
            [str(venv_python()), "-m", "uvicorn", "signbridge.web.app:app", "--host", "127.0.0.1", "--port", str(BACKEND_PORT), "--log-level", "warning"],
            cwd=ROOT, env=env,
        ))
        if not wait_for(f"http://127.0.0.1:{BACKEND_PORT}/api/model/status", 120):
            say("The AI server didn't start. See the messages above.")
            return 1

        say("Starting the website …")
        procs.append(subprocess.Popen([npm(), "run", "dev", "--", "-p", str(FRONTEND_PORT)], cwd=WEB, env=env,
                                      stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT))
        if not wait_for(f"{URL}/app", 180):
            say("The website didn't start. Try `cd signbridge-web && npm run dev` to see the error.")
            return 1

        print()
        say(f"SignBridge is running at {URL}")
        say("The first launch downloads the AI model (about 73 MB) inside the page.")
        say("Press Ctrl+C to stop.")
        webbrowser.open(URL)
        while all(p.poll() is None for p in procs):
            time.sleep(0.5)
        say("A server stopped unexpectedly. See the messages above.")
        return 1
    except KeyboardInterrupt:
        print()
        say("Stopping SignBridge …")
        return 0
    finally:
        for p in procs:
            if p.poll() is None:
                p.terminate()
        for p in procs:
            try:
                p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                p.kill()


if __name__ == "__main__":
    sys.exit(main())
