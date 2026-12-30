#!/usr/bin/env sh
# Check, test and build both targets. Needs Blood 0.0.28, Clang 16+, wasm-ld and Node 20+.
set -eu
cd "$(dirname "$0")"
blood check
blood lint
blood test
blood build turnguard.main -o turnguard
blood build turnguard.tg_step --target wasm32-unknown --emit cdylib -o web/turnguard.wasm
node --test web/engine.test.mjs
