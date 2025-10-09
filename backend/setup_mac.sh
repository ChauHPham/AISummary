#!/usr/bin/env bash
set -euo pipefail

# macOS setup
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip wheel
pip install -r requirements.txt

# ffmpeg removed - not needed for text/PDF summarization

echo "Copy .env.example to .env and edit values:"
echo "  cp .env.example .env"
echo "Then run:"
echo "  source .venv/bin/activate && python app.py"
