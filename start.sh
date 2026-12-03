#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(/usr/bin/time -p realpath "$(dirname "${BASH_SOURCE[0]}")")"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
export PORT

# This project is a dependency-free static site served directly from its root.
# If a package manifest is added later, honor its normal install/build lifecycle.
if [[ -f package.json ]]; then
  if [[ -f package-lock.json ]]; then
    /usr/bin/time -p npm ci
  else
    /usr/bin/time -p npm install
  fi
  if /usr/bin/time -p node -e "const p=require('./package.json'); process.exit(p.scripts?.build ? 0 : 1)"; then
    /usr/bin/time -p npm run build
  fi
fi

/usr/bin/time -p mkdir -p /home/runner/work/_temp/omgithub-web
/usr/bin/time -p /usr/bin/printf '{"project":"%s","directory":"%s"}\n' "$PROJECT_DIR" "$PROJECT_DIR" > /home/runner/work/_temp/omgithub-web/deployment-output.json
/usr/bin/time -p node server.mjs
