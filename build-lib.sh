#!/usr/bin/env bash
# Shared configuration for the three build scripts.
# Sources the canonical engine of datilandia for every application.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
export LC_ALL=C

# Canonical engine: always datilandia's code. Sibyl (the functional library of
# the JavaScript scripts) loads first, so the script runner finds it in the
# global scope and passes it to the user code.
ENGINE_FILES=(
  src/sibyl/sibyl.js
  src/datilandia/engine/01-core.js
  src/datilandia/engine/02-i18n-service.js
  src/datilandia/engine/03-dialogs.js
  src/datilandia/engine/04-theme.js
  src/datilandia/engine/05-model.js
  src/datilandia/engine/06-search.js
  src/datilandia/engine/07-persistence.js
  src/datilandia/engine/08-partial-project.js
  src/datilandia/engine/09-import.js
  src/datilandia/engine/10-sql.js
  src/datilandia/engine/11-pivot.js
  src/datilandia/engine/12-script-runner.js
  src/datilandia/engine/13-project-tests.js
  src/datilandia/engine/14-format.js
)

# Engine subset for planilandia: everything except the partial-file support,
# which its UI does not use.
PLANILANDIA_ENGINE_FILES=(
  src/sibyl/sibyl.js
  src/datilandia/engine/01-core.js
  src/datilandia/engine/02-i18n-service.js
  src/datilandia/engine/03-dialogs.js
  src/datilandia/engine/04-theme.js
  src/datilandia/engine/05-model.js
  src/datilandia/engine/06-search.js
  src/datilandia/engine/07-persistence.js
  src/datilandia/engine/08-partial-project.js
  src/datilandia/engine/09-import.js
  src/datilandia/engine/10-sql.js
  src/datilandia/engine/11-pivot.js
  src/datilandia/engine/12-script-runner.js
  src/datilandia/engine/13-project-tests.js
)

# Engine subset for markilandia: the original embedded engine did not carry
# dialogs, themes, partial files, import UI helpers or project tests.
MARKILANDIA_ENGINE_FILES=(
  src/sibyl/sibyl.js
  src/datilandia/engine/01-core.js
  src/datilandia/engine/02-i18n-service.js
  src/datilandia/engine/05-model.js
  src/datilandia/engine/06-search.js
  src/datilandia/engine/07-persistence.js
  src/datilandia/engine/08-partial-project.js
  src/datilandia/engine/10-sql.js
  src/datilandia/engine/11-pivot.js
  src/datilandia/engine/12-script-runner.js
)

# Sibyl's own test suite: only datilandia embeds it, because it is the only
# application with the "Sibyl tests" button.
DATILANDIA_TEST_FILES=(
  src/sibyl/sibyl.test.js
)

DATILANDIA_UI_FILES=(
  src/datilandia/ui/01-tables.js
  src/datilandia/ui/02-summary.js
  src/datilandia/ui/03-relations.js
  src/datilandia/ui/04-dependencies.js
  src/datilandia/ui/05-sidebar.js
  src/datilandia/ui/06-split.js
  src/datilandia/ui/07-search.js
  src/datilandia/ui/08-queries.js
  src/datilandia/ui/09-scripts.js
  src/datilandia/ui/10-table-csv.js
  src/datilandia/ui/11-json-export.js
  src/datilandia/ui/12-tests-ui.js
  src/datilandia/ui/13-import.js
  src/datilandia/ui/14-import-types.js
  src/datilandia/ui/15-update-table.js
  src/datilandia/ui/16-merge-tables.js
  src/datilandia/ui/17-project.js
  src/datilandia/ui/18-busy.js
  src/datilandia/ui/19-format.js
  src/datilandia/ui/19-query-insert.js
  src/datilandia/ui/20-partial-files.js
  src/datilandia/ui/21-settings.js
  src/datilandia/ui/22-language.js
  src/datilandia/ui/23-help.js
  src/datilandia/ui/24-dashboard.js
  src/datilandia/ui/25-folders.js
  src/datilandia/ui/26-keyword-search.js
  src/datilandia/ui/27-description.js
  src/datilandia/ui/28-history.js
  src/datilandia/ui/29-global.js
  src/datilandia/ui/30-self-tests.js
  src/datilandia/ui/31-init.js
  src/datilandia/ui/32-header-menus.js
  src/datilandia/ui/33-samples.js
)

PLANILANDIA_UI_FILES=(
  src/planilandia/ui/01-tables.js
  src/datilandia/ui/02-summary.js
  src/datilandia/ui/03-relations.js
  src/datilandia/ui/04-dependencies.js
  src/planilandia/ui/05-sidebar.js
  src/datilandia/ui/07-search.js
  src/planilandia/ui/07-queries.js
  src/planilandia/ui/08-scripts.js
  src/datilandia/ui/10-table-csv.js
  src/planilandia/ui/10-json-export.js
  src/datilandia/ui/12-tests-ui.js
  src/datilandia/ui/13-import.js
  src/datilandia/ui/14-import-types.js
  src/datilandia/ui/15-update-table.js
  src/datilandia/ui/16-merge-tables.js
  src/datilandia/ui/17-project.js
  src/datilandia/ui/18-busy.js
  src/planilandia/ui/18-query-insert.js
  src/datilandia/ui/21-settings.js
  src/datilandia/ui/22-language.js
  src/datilandia/ui/23-help.js
  src/planilandia/ui/22-dashboard.js
  src/datilandia/ui/25-folders.js
  src/planilandia/ui/24-keyword-search.js
  src/planilandia/ui/25-description.js
  src/datilandia/ui/28-history.js
  src/datilandia/ui/29-global.js
  src/planilandia/ui/28-self-tests.js
  src/planilandia/ui/29-init.js
)

require_file() {
  if [ ! -f "$1" ]; then
    printf 'build: missing file: %s\n' "$1" >&2
    exit 1
  fi
}

# Concatenates files with a newline between them. A missing file aborts the
# build instead of producing a silently broken bundle. Inline scripts cannot
# contain a literal </script: the HTML parser would close the block, so every
# closing tag is escaped as <\/script (the same text in JavaScript).
cat_files() {
  local f
  for f in "$@"; do
    require_file "$f"
    sed 's|</script|<\\/script|g' "$f"
    printf '\n'
  done
}

# Emits one classic <script defer src="..."> per file. Used by the modular
# outputs; the paths are prefixed so the HTML can live in build/.
cat_script_tags() {
  local prefix="$1"
  shift
  local f
  for f in "$@"; do
    require_file "$f"
    printf '<script defer src="%s%s"></script>\n' "$prefix" "$f"
  done
}

# Emits <script defer src> tags for files whose paths are relative to a
# directory other than the repository root. `strip` is removed from each path.
cat_script_tags_rel() {
  local prefix="$1"
  local strip="$2"
  shift 2
  local f rel
  for f in "$@"; do
    require_file "$f"
    rel="${f#"$strip"}"
    printf '<script defer src="%s%s"></script>\n' "$prefix" "$rel"
  done
}

# Writes a small redirect page (meta refresh + JavaScript + link fallback).
write_redirect() {
  local out="$1"
  local target="$2"
  local title="$3"
  cat > "$out.tmp" <<EOF
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta http-equiv="refresh" content="0; url=$target">
  <title>$title</title>
  <link rel="canonical" href="$target">
</head>
<body>
  <p><a href="$target">Abrir $title</a></p>
  <script>location.replace("$target");</script>
</body>
</html>
EOF
  mv "$out.tmp" "$out"
}
