#!/bin/sh
set -eu

cd "$(dirname "$0")"

if [ -f .env ]; then
  . ./.env
fi
: "${LAUNCHDARKLY_SDK_KEY:?Set LAUNCHDARKLY_SDK_KEY in the root .env or your shell}"
export LAUNCHDARKLY_SDK_KEY

if [ -n "${JAVA_HOME:-}" ]; then
  export JAVA_HOME
  PATH="$JAVA_HOME/bin:$PATH"
  export PATH
fi

if ! java -version >/dev/null 2>&1; then
  printf '%s\n' 'Java 17+ is required. Set JAVA_HOME to your JDK in .env or your shell.' >&2
  exit 1
fi

./mvnw -q -DskipTests package
exec java -jar target/invoice-upload-feature-flag-demo-1.0.0.jar
