#!/usr/bin/env bash
# Regenerate the character voices in a throwaway Python container (CPU only).
#   scripts/voices/run.sh            # every line
#   scripts/voices/run.sh ar         # Arabic only
#   scripts/voices/run.sh duke-ar    # one line
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
docker run --rm -v "$REPO":/repo -w /repo/scripts/voices -e TAKES="${TAKES:-3}" python:3.11-slim bash -c '
  apt-get update -qq >/dev/null && apt-get install -y -qq ffmpeg git >/dev/null
  pip install -q torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu
  pip install -q chatterbox-tts faster-whisper soundfile
  python generate.py '"${1:-}"
