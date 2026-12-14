#!/bin/sh
set -eu

cd "$(dirname "$0")"

# Prefer the project-local Node runtime when available (no global shell change needed).
if [ -x .tools/node_modules/node/bin/node ]; then
  PATH="$PWD/.tools/node_modules/node/bin:$PATH"
  export PATH
fi

cd Web/UI

if [ ! -x node_modules/.bin/vite ]; then
  npm ci
fi

exec npm run dev -- "$@"
