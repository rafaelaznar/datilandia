#!/usr/bin/env bash
# Builds:
#   build/datilandia.html            self-contained single-file HTML (monolith)
#   build/datilandia.modular.html    modular entry for the build/ directory
#   src/datilandia.modular.html      modular entry for an HTTP server
#   index.html                       redirect to src/datilandia.modular.html
set -euo pipefail

source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/build-lib.sh"

OUT="build/datilandia.html"
MOD="build/datilandia.modular.html"
SRCMOD="src/datilandia.modular.html"
ROOTMOD="index.html"
mkdir -p build

# Monolith: everything inline, no external references.
{
  cat src/html/datilandia/head.html
  cat src/html/datilandia/i18n-open.html
  cat src/datilandia/i18n/messages.js
  printf '\n'
  cat src/html/datilandia/i18n-close-main-open.html
  cat_files "${ENGINE_FILES[@]}" "${DATILANDIA_TEST_FILES[@]}" "${DATILANDIA_UI_FILES[@]}"
  cat src/html/datilandia/tail.html
} > "$OUT.tmp"

# Modular entry next to the monolith (paths relative to build/).
{
  cat src/html/datilandia/head.html
  printf '<script defer src="../src/datilandia/i18n/messages.js"></script>\n'
  cat_script_tags "../" "${ENGINE_FILES[@]}" "${DATILANDIA_TEST_FILES[@]}" "${DATILANDIA_UI_FILES[@]}"
  cat src/html/datilandia/modular-tail.html
} > "$MOD.tmp"

# Real modular entry served by the HTTP server (paths relative to src/).
{
  cat src/html/datilandia/head.html
  printf '<script defer src="datilandia/i18n/messages.js"></script>\n'
  cat_script_tags_rel "" "src/" "${ENGINE_FILES[@]}" "${DATILANDIA_TEST_FILES[@]}" "${DATILANDIA_UI_FILES[@]}"
  cat src/html/datilandia/modular-tail.html
} > "$SRCMOD.tmp"

# The root page only redirects to the modular entry.
write_redirect "$ROOTMOD" "src/datilandia.modular.html" "datilandia"

# Embed the example projects (gzipped and base64) in the three pages, so the
# Tests window can open them from file:// too. The sources of the samples stay
# in samples/ and are not copied into the bundles.
node ./embed-samples.js "$OUT.tmp" "$MOD.tmp" "$SRCMOD.tmp"

mv "$OUT.tmp" "$OUT"
mv "$MOD.tmp" "$MOD"
mv "$SRCMOD.tmp" "$SRCMOD"
printf 'OK  %s  (%s lines, %s bytes)\n' "$OUT" "$(wc -l < "$OUT")" "$(wc -c < "$OUT")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$MOD" "$(wc -l < "$MOD")" "$(wc -c < "$MOD")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$SRCMOD" "$(wc -l < "$SRCMOD")" "$(wc -c < "$SRCMOD")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$ROOTMOD" "$(wc -l < "$ROOTMOD")" "$(wc -c < "$ROOTMOD")"
