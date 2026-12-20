#!/usr/bin/env bash
# Build both programs from source. All Solana accounts exist only inside LiteSVM.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
rev=f8f0eee584b57490a6821973b0a8f91bdc2fa01c # rattlec v0.4.0

(
  unset CARGO_TARGET_DIR
  cd "$work"
  curl -fsSL --retry 3 --max-time 90 "https://codeload.github.com/RattleSolana/rattlec/tar.gz/$rev" -o src.tgz
  echo '982d9e23d78b6758e3ca8739908817db8b6b6b708983bdcc86ea68c7271df29c  src.tgz' | shasum -a 256 -c -
  tar -xzf src.tgz
  cd "rattlec-$rev"
  cargo build --locked --bin rattlec
  target/debug/rattlec build "$here/amm.rt" -o "$work/candidate.so"
  cargo build-sbf --tools-version v1.56 --arch v3 --manifest-path benchmarks/programs/anchor/amm/Cargo.toml -- --locked
  cp benchmarks/programs/target/deploy/anchor_amm.so "$work/original.so"
) >&2

echo '## Draft Compare · Anchor → Rattle'
echo
echo 'One pool. Same client. Local replay in LiteSVM.'
echo
cargo run --quiet --locked -- "$work/original.so" "$work/candidate.so"
