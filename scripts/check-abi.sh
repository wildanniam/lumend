#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
# Generate beneath the shared package to use its pinned SDK without another install.
mkdir -p packages/shared/dist
tmp=$(mktemp -d "$PWD/packages/shared/dist/abi.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
export LUMEND_XDR_PATH="$tmp/events.json"
packages/shared/node_modules/.bin/stellar-js generate \
  --wasm target/wasm32v1-none/release/lumend.wasm --output-dir "$tmp/lumend"
pnpm exec tsc -p "$tmp/lumend" --rootDir "$tmp/lumend/src"
cargo test --locked -p lumend --test abi -- --ignored
pnpm exec tsx --test packages/shared/test/abi.ts
bash scripts/test-db.sh pnpm exec tsx --test apps/worker/test/indexer.test.ts
bash scripts/test-db.sh pnpm exec tsx --test apps/worker/test/restore.test.ts
pnpm exec tsx --test apps/worker/test/proof.test.ts
