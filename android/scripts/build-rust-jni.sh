#!/usr/bin/env bash
# Cross-compiles `crates/sudoku-jni` into Android `.so` binaries using `cargo-ndk` and
# the dedicated `release-android` Cargo profile (`panic = "unwind"`).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OUT_DIR="${REPO_ROOT}/android/core/engine/src/main/jniLibs"

# Resolve ANDROID_NDK_HOME automatically from standard macOS/Linux SDK locations when unset.
if [[ -z "${ANDROID_NDK_HOME:-}" ]]; then
  SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
  if [[ -d "${SDK_ROOT}/ndk" ]]; then
    LATEST_NDK="$(ls -1 "${SDK_ROOT}/ndk" | sort -V | tail -n 1)"
    if [[ -n "${LATEST_NDK}" ]]; then
      export ANDROID_NDK_HOME="${SDK_ROOT}/ndk/${LATEST_NDK}"
    fi
  fi
fi

if [[ -z "${ANDROID_NDK_HOME:-}" || ! -d "${ANDROID_NDK_HOME}" ]]; then
  echo "Error: ANDROID_NDK_HOME is not set and could not be auto-detected." >&2
  exit 1
fi

mkdir -p "${OUT_DIR}"

echo "Building sudoku-jni for arm64-v8a, armeabi-v7a, x86_64 using NDK: ${ANDROID_NDK_HOME}"

cd "${REPO_ROOT}"
cargo ndk \
  --platform 26 \
  -t arm64-v8a \
  -t armeabi-v7a \
  -t x86_64 \
  -o "${OUT_DIR}" \
  build --profile release-android -p sudoku-jni

echo "Native libraries generated under ${OUT_DIR}"
