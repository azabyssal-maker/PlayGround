#!/usr/bin/env bash
set -euo pipefail

: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an evidence directory outside the project}"

run_timed() {
  echo "+ $*"
  set +e
  /usr/bin/time -p "$@"
  status=$?
  set -e
  return "$status"
}

set +e
run_timed mkdir -p "$CAPTURE_DIR"
status=$?
set -e
if [[ $status -ne 0 ]]; then
  echo "Capture: failed to create evidence directory" >&2
  exit 1
fi

RUNTIME_DIR="${RUNTIME_DIR:-/home/runner/work/_temp/omgithub-runtime}"
CAPTURE_SCRIPT="$RUNTIME_DIR/scripts/default-capture.mjs"
if [[ ! -f "$CAPTURE_SCRIPT" ]]; then
  echo "Capture infrastructure: Playwright runtime script is missing: $CAPTURE_SCRIPT" >&2
  exit 75
fi

set +e
run_timed node "$CAPTURE_SCRIPT"
status=$?
set -e

if [[ $status -eq 75 ]]; then
  echo "Capture infrastructure/navigation failure (exit 75)" >&2
  exit 75
fi
if [[ $status -ne 0 ]]; then
  echo "Capture script/render defect (exit $status)" >&2
  exit 1
fi

exit 0
