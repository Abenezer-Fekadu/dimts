#!/bin/bash
# Builds libdimts_engine.so for Android into android/app/src/main/jniLibs. ABIs: arguments, or the two phones use.
set -eo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?set ANDROID_HOME}"
NDK=${ANDROID_NDK_HOME:-$(ls -d "$ANDROID_HOME"/ndk/* | sort -V | tail -1)}
BIN=$(ls -d "$NDK"/toolchains/llvm/prebuilt/*/bin | head -1)
OUT=../../android/app/src/main/jniLibs
[ $# -gt 0 ] || set -- arm64-v8a armeabi-v7a
for abi in "$@"; do
  extra=""
  case $abi in
    arm64-v8a) t=aarch64-linux-android cc=aarch64-linux-android24-clang ;;
    armeabi-v7a) t=armv7-linux-androideabi cc=armv7a-linux-androideabi24-clang; extra="-C target-feature=+neon" ;;
    x86_64) t=x86_64-linux-android cc=x86_64-linux-android24-clang ;;
    *) echo "unknown ABI $abi"; exit 1 ;;
  esac
  rustup target add "$t" >/dev/null 2>&1 || true
  v=CARGO_TARGET_$(echo $t | tr 'a-z-' 'A-Z_')_LINKER
  env "$v=$BIN/$cc" RUSTFLAGS="--remap-path-prefix=$HOME=/ --remap-path-prefix=$(cd ../.. && pwd)=/dimts $extra -C link-arg=-Wl,-z,max-page-size=16384" cargo build --release --target "$t"
  mkdir -p "$OUT/$abi"
  cp "target/$t/release/libdimts_engine.so" "$OUT/$abi/"
  ls -l "$OUT/$abi/libdimts_engine.so"
done
