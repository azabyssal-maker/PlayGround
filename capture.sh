#!/usr/bin/env bash
set -euo pipefail

: "${CAPTURE_URL:?CAPTURE_URL is required}"
: "${CAPTURE_DIR:?CAPTURE_DIR is required}"

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNTIME_DIR="${RUNTIME_DIR:-/home/runner/work/_temp/omgithub-runtime}"
CAPTURE_DIR="$(mkdir -p "$CAPTURE_DIR" && cd "$CAPTURE_DIR" && pwd)"
export CAPTURE_URL CAPTURE_DIR

cd "$PROJECT_DIR"
/usr/bin/time -p node "$RUNTIME_DIR/scripts/default-capture.mjs"

if [[ ! -s "$CAPTURE_DIR/final-desktop.png" || ! -s "$CAPTURE_DIR/final-mobile.png" ]]; then
  echo "Capture script/rendering defect: required PNG was not created or is empty." >&2
  exit 1
fi
