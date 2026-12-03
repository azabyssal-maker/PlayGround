#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
BUILD_DIR="$PROJECT_DIR/dist"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-${RUNNER_TEMP:-/home/runner/work/_temp}/omgithub-web}"

cd "$PROJECT_DIR"

run_timed() {
  echo "+ $*"
  /usr/bin/time -p "$@"
}

# Dependencies are only needed if this project supplies a Node package manifest.
if [[ -f "$PROJECT_DIR/package.json" ]]; then
  if [[ -f "$PROJECT_DIR/package-lock.json" || -f "$PROJECT_DIR/npm-shrinkwrap.json" ]]; then
    run_timed npm ci
  else
    run_timed npm install
  fi

  if node -e "const p=require('./package.json'); process.exit(p.scripts?.build ? 0 : 1)"; then
    run_timed npm run build
  fi
fi

mkdir -p "$BUILD_DIR"
# This is a static project. Rebuild its complete in-project dist from source.
run_timed rm -rf "$BUILD_DIR"
run_timed mkdir -p "$BUILD_DIR"
run_timed cp -a "$PROJECT_DIR/index.html" "$PROJECT_DIR/app.js" "$PROJECT_DIR/avatar.js" \
  "$PROJECT_DIR/styles.css" "$PROJECT_DIR/styles-avatar.css" "$PROJECT_DIR/styles-features.css" \
  "$PROJECT_DIR/server.mjs" "$BUILD_DIR/"
if [[ -d "$PROJECT_DIR/public" ]]; then
  run_timed cp -a "$PROJECT_DIR/public" "$BUILD_DIR/public"
fi

mkdir -p "$OPENCODE_WEB_DIR"
DEPLOYMENT_JSON=$(python3 - <<'PY'
import json
print(json.dumps({"project":"/home/runner/work/PlayGround/PlayGround","directory":"/home/runner/work/PlayGround/PlayGround/dist"}, separators=(",", ":")))
PY
)
printf '%s\n' "$DEPLOYMENT_JSON" > "$OPENCODE_WEB_DIR/deployment-output.json"

export PORT
cd "$BUILD_DIR"
run_timed node server.mjs
