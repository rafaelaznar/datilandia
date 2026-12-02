#!/usr/bin/env bash
# Builds:
#   build/planilandia.html          self-contained single-file HTML (monolith)
#   build/planilandia.modular.html  modular entry for the build/ directory
#   src/planilandia.modular.html    modular entry for an HTTP server
#   planilandia.html                redirect to src/planilandia.modular.html
#
# The engine is datilandia's canonical engine; the UI/App is planilandia's.
set -euo pipefail

source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/build-lib.sh"

OUT="build/planilandia.html"
MOD="build/planilandia.modular.html"
SRCMOD="src/planilandia.modular.html"
ROOTMOD="planilandia.html"
mkdir -p build

# Monolith: everything inline, no external references.
{
  cat src/html/planilandia/head.html
  cat src/html/planilandia/i18n-open.html
  cat src/datilandia/i18n/messages.js
  printf '\n'
  cat src/html/planilandia/i18n-close-main-open.html
  cat_files "${PLANILANDIA_ENGINE_FILES[@]}" "${PLANILANDIA_UI_FILES[@]}"
  cat src/html/planilandia/tail.html
} > "$OUT.tmp"

# Modular entry next to the monolith (paths relative to build/).
{
  cat src/html/planilandia/head.html
  printf '<script defer src="../src/datilandia/i18n/messages.js"></script>\n'
  cat_script_tags "../" "${PLANILANDIA_ENGINE_FILES[@]}" "${PLANILANDIA_UI_FILES[@]}"
  cat src/html/planilandia/modular-tail.html
} > "$MOD.tmp"

# Real modular entry served by the HTTP server (paths relative to src/).
{
  cat src/html/planilandia/head.html
  printf '<script defer src="datilandia/i18n/messages.js"></script>\n'
  cat_script_tags_rel "" "src/" "${PLANILANDIA_ENGINE_FILES[@]}" "${PLANILANDIA_UI_FILES[@]}"
  cat src/html/planilandia/modular-tail.html
} > "$SRCMOD.tmp"

# The root page only redirects to the modular entry.
write_redirect "$ROOTMOD" "src/planilandia.modular.html" "planilandia"

mv "$OUT.tmp" "$OUT"
mv "$MOD.tmp" "$MOD"
mv "$SRCMOD.tmp" "$SRCMOD"
printf 'OK  %s  (%s lines, %s bytes)\n' "$OUT" "$(wc -l < "$OUT")" "$(wc -c < "$OUT")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$MOD" "$(wc -l < "$MOD")" "$(wc -c < "$MOD")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$SRCMOD" "$(wc -l < "$SRCMOD")" "$(wc -c < "$SRCMOD")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$ROOTMOD" "$(wc -l < "$ROOTMOD")" "$(wc -c < "$ROOTMOD")"
