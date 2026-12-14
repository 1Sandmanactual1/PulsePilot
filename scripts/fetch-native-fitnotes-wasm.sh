#!/bin/sh
# Stage public upstream SQLite assets used in the browser. No data/credentials.
set -eu
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
curl --fail --silent --show-error --max-time 90 --max-filesize 3000000 \
  https://registry.npmjs.org/@sqlite.org/sqlite-wasm/-/sqlite-wasm-3.55.0-build1.tgz -o "$tmp"
node scripts/stage-native-fitnotes-wasm.mjs --stage "$tmp"
