#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/home/runner/work/PlayGround/PlayGround"
cd "$PROJECT_DIR"

# Timing for each setup command.
/usr/bin/time -p mkdir -p dist public
/usr/bin/time -p rm -rf dist/*

# This project has no package manifest or build step. Produce a static deployment
# snapshot inside the project so the required directory is explicit and stable.
/usr/bin/time -p cp index.html dist/index.html
for file in app.js avatar.js styles.css styles-avatar.css styles-features.css; do
  /usr/bin/time -p cp "$file" "dist/$file"
done
/usr/bin/time -p cp -a public/. dist/

STATIC_DIR="$PROJECT_DIR/dist"
METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
/usr/bin/time -p mkdir -p "$METADATA_DIR"
/usr/bin/time -p python3 - "$METADATA_DIR/deployment-output.json" "$PROJECT_DIR" "$STATIC_DIR" <<'PY'
import json
import sys

path, project, directory = sys.argv[1:]
with open(path, "w", encoding="utf-8") as f:
    json.dump({"project": project, "directory": directory}, f)
PY

PORT="${PORT:-3000}"
export PORT
/usr/bin/time -p node server.mjs
