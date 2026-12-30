#!/bin/bash
# The voice embedding with its weights inside, for the page and the Android app: app/src/voices/voices.wasm
set -eo pipefail
cd "$(dirname "$0")"
TRIM="--remap-path-prefix=$HOME=/ --remap-path-prefix=$(cd ../.. && pwd)=/dimts"
RUSTFLAGS="$TRIM -C target-feature=+simd128 -C strip=symbols" cargo build --release --lib --target wasm32-unknown-unknown
mkdir -p ../../app/src/voices
cp target/wasm32-unknown-unknown/release/dimts_voices.wasm ../../app/src/voices/voices.wasm
ls -la ../../app/src/voices/voices.wasm
