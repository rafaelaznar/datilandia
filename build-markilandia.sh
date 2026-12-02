#!/usr/bin/env bash
# Builds:
#   build/markilandia.html          self-contained single-file HTML (monolith)
#   build/markilandia.modular.html  modular entry for the build/ directory
#   src/markilandia.modular.html    modular entry for an HTTP server
#   markilandia.html                redirect to src/markilandia.modular.html
#
# The engine is datilandia's canonical engine; the app is markilandia's.
set -euo pipefail

source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/build-lib.sh"

OUT="build/markilandia.html"
MOD="build/markilandia.modular.html"
SRCMOD="src/markilandia.modular.html"
ROOTMOD="markilandia.html"
mkdir -p build

# Monolith: everything inline, no external references.
{
  cat src/html/markilandia/head.html
  cat src/html/markilandia/i18n-open.html
  cat src/datilandia/i18n/messages.js
  printf '\n'
  cat src/html/markilandia/i18n-close-engine-open.html
  cat_files "${MARKILANDIA_ENGINE_FILES[@]}" src/markilandia/bridge.js
  cat src/html/markilandia/engine-close-marked-open.html
  cat src/markilandia/marked.js
  printf '\n'
  cat src/html/markilandia/marked-close-app-open.html
  cat src/markilandia/app.js
  printf '\n'
  cat src/html/markilandia/tail.html
} > "$OUT.tmp"

# Modular entry next to the monolith (paths relative to build/).
{
  cat src/html/markilandia/head.html
  printf '<script defer src="../src/datilandia/i18n/messages.js"></script>\n'
  cat_script_tags "../" "${MARKILANDIA_ENGINE_FILES[@]}" src/markilandia/bridge.js
  printf '<script defer src="../src/markilandia/marked.js"></script>\n'
  printf '<script defer src="../src/markilandia/app.js"></script>\n'
  cat src/html/markilandia/modular-tail.html
} > "$MOD.tmp"

# Real modular entry served by the HTTP server (paths relative to src/).
{
  cat src/html/markilandia/head.html
  printf '<script defer src="datilandia/i18n/messages.js"></script>\n'
  cat_script_tags_rel "" "src/" "${MARKILANDIA_ENGINE_FILES[@]}" src/markilandia/bridge.js
  printf '<script defer src="markilandia/marked.js"></script>\n'
  printf '<script defer src="markilandia/app.js"></script>\n'
  cat src/html/markilandia/modular-tail.html
} > "$SRCMOD.tmp"

# The root page only redirects to the modular entry.
write_redirect "$ROOTMOD" "src/markilandia.modular.html" "markilandia"

mv "$OUT.tmp" "$OUT"
mv "$MOD.tmp" "$MOD"
mv "$SRCMOD.tmp" "$SRCMOD"
printf 'OK  %s  (%s lines, %s bytes)\n' "$OUT" "$(wc -l < "$OUT")" "$(wc -c < "$OUT")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$MOD" "$(wc -l < "$MOD")" "$(wc -c < "$MOD")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$SRCMOD" "$(wc -l < "$SRCMOD")" "$(wc -c < "$SRCMOD")"
printf 'OK  %s  (%s lines, %s bytes)\n' "$ROOTMOD" "$(wc -l < "$ROOTMOD")" "$(wc -c < "$ROOTMOD")"
