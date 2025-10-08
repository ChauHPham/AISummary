#!/usr/bin/env bash
set -euo pipefail

# macOS setup
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip wheel
pip install -r requirements.txt

# ffmpeg is required for whisper
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Installing ffmpeg via Homebrew (requires brew)"
  if ! command -v brew >/dev/null 2>&1; then
    echo "Homebrew not found. Please install from https://brew.sh/"
    exit 1
  fi
  brew install ffmpeg
fi

echo "Copy .env.example to .env and edit values:"
echo "  cp .env.example .env"
echo "Then run:"
echo "  source .venv/bin/activate && python app.py"
