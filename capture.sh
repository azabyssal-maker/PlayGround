#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(/usr/bin/time -p realpath "$(dirname "${BASH_SOURCE[0]}")")"
RUNTIME_DIR="${RUNTIME_DIR:-/home/runner/work/_temp/omgithub-runtime}"
: "${CAPTURE_URL:?Set CAPTURE_URL to the preview URL.}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory outside the source tree.}"

case "$(/usr/bin/time -p realpath -m "$CAPTURE_DIR")/" in
  "$PROJECT_DIR/"*)
    /usr/bin/printf 'CAPTURE_DIR must be outside the project source tree.\n' >&2
    exit 1
    ;;
esac

/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
cd "$PROJECT_DIR"
CAPTURE_STRICT=1 /usr/bin/time -p node "$RUNTIME_DIR/scripts/default-capture.mjs"
