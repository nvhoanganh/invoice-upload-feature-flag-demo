#!/bin/sh
set -eu
version=3.9.9
cache="${TMPDIR:-/tmp}/invoice-upload-build-tools"
mkdir -p "$cache"
if [ ! -x "$cache/apache-maven-$version/bin/mvn" ]; then
  url="https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/$version/apache-maven-$version-bin.tar.gz"
  curl -fsSL "$url" -o "$cache/maven.tgz"
  curl -fsSL "$url.sha512" -o "$cache/maven.sha512"
  expected=$(cat "$cache/maven.sha512")
  actual=$(shasum -a 512 "$cache/maven.tgz" | cut -d ' ' -f 1)
  [ "$actual" = "$expected" ] || { echo 'Maven checksum mismatch' >&2; exit 1; }
  tar -xzf "$cache/maven.tgz" -C "$cache"
fi
exec "$cache/apache-maven-$version/bin/mvn" "$@"
