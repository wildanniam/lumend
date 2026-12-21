#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
version=30.0.1
# Archive digests from the official stellar/stellar-cli release.
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)
    target=aarch64-apple-darwin
    sha256=53e126c7be4ec096809a44cececdc7dee5131f261f3c8b85bdafb98053556d55 ;;
  Darwin-x86_64)
    target=x86_64-apple-darwin
    sha256=46a11bfaa1dce67f75f024594aaea04ee69c50407ea5663891e52fa107568acf ;;
  Linux-x86_64)
    target=x86_64-unknown-linux-gnu
    sha256=48c70074020e09af0a3ebbd2bf62d53c9aec47935e49a112d3cd90fb4e37658f ;;
  Linux-aarch64)
    target=aarch64-unknown-linux-gnu
    sha256=145785bb4bfd9711a7af1b4cf13a38ae31034421401a5fed061be35baf01373a ;;
  *)
    echo 'Unsupported platform. Use macOS or Linux (glibc), arm64 or x86_64.' >&2
    exit 1 ;;
esac

mkdir -p .tools/bin
tmp=$(mktemp -d .tools/stellar.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL --proto '=https' --retry 3 -o "$tmp/stellar.tar.gz" \
  "https://github.com/stellar/stellar-cli/releases/download/v$version/stellar-cli-$version-$target.tar.gz"
(
  cd "$tmp"
  if command -v sha256sum >/dev/null; then
    echo "$sha256  stellar.tar.gz" | sha256sum -c -
  else
    echo "$sha256  stellar.tar.gz" | shasum -a 256 -c -
  fi
  tar -xzf stellar.tar.gz stellar
  ./stellar --version
)
mv "$tmp/stellar" .tools/bin/stellar
