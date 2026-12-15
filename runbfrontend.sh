#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Optional project-local Node runtime; otherwise use a supported Node on PATH.
if [ -x .tools/node_modules/node/bin/node ]; then
  PATH="$PWD/.tools/node_modules/node/bin:$PATH"
  export PATH
fi
cd Web/UI
# Always sync after switching between the React and Angular branches.
npm ci
exec npm start -- "$@"
