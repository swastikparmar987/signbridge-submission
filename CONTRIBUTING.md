# Contributing to SignBridge

Thanks for helping make sign language easier to understand. Bug reports, new signs, accuracy improvements and documentation fixes are all welcome.

## Set up

```bash
git clone https://github.com/swastikparmar987/signbridge-submission.git
cd signbridge-submission

python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt

cd signbridge-web && npm ci
```

Run `python3 start.py` to start everything, as described in the [README](README.md#quick-start). The model downloads automatically the first time you open the site. To fetch it ahead of time, run `python scripts/download_model.py`.

## Run the checks

```bash
# Backend tests (from the repo root)
PYTHONPATH=. python -m pytest -q -rs tests

# Frontend lint and production build
cd signbridge-web && npm run lint && npm run build
```

Tests that need optional pieces (the downloaded model, PyTorch, Kokoro TTS or the ASL Citizen caches) skip with a reason when those aren't installed. CI runs the same commands on every pull request.

## Pull requests

1. Create a branch from `main`.
2. Keep each pull request focused on one change, and describe what it changes and why.
3. Add or update tests when you change behaviour.
4. Make sure the checks above pass.
5. For changes to recognition, include before/after accuracy on the ASL Citizen validation split.

## Code style

- **Python:** follow the existing style in `signbridge/`, with type hints on public functions and short docstrings for modules and classes.
- **TypeScript/React:** follow the ESLint config in `signbridge-web/`. Components live in `signbridge-web/components/`.
- Keep large files (model weights, datasets, videos) out of git. Publish weights as release assets and register them in `signbridge/web/model_setup.py`.

## Reporting bugs

Open an issue using the **Bug report** template. Include your OS, browser, the steps to reproduce, and any errors from the browser console or the backend terminal.

## License

By contributing, you agree that your contributions will be licensed under the [Apache License 2.0](LICENSE).
