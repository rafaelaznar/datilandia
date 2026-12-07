/* planilandia · ui · 29-init (planilandia.html 38233-38709) */
"use strict";

    /* =====================================================================
       12 · INITIALISATION
       ===================================================================== */
    /* =====================================================================
       VIEWER
       Read-only view of the queries and scripts highlighted with a star. It
       filters them by text and keyword, runs the selected one and shows its
       paginated result. The opened file is never written back.
       ===================================================================== */

    const Viewer = {
      FINAL_KEYWORD: "final",
      DEFAULT_PAGE_SIZE: 100,

      /** Records per page of the results. It belongs to the session and is
       *  chosen in the configuration window of the header. */
      pageSize: 100,

      /** Text filter over the title and the description. */
      search: "",

      /** Keywords selected in the cloud (normalised). */
      activeKeywords: new Set(),

      /** Lower-case text without accents, to compare titles and descriptions. */
      normalize(text) {
        return String(text == null ? "" : text)
          .toLocaleLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
      },

      keywordsOf(item) {
        return Array.isArray(item && item.keywords) ? item.keywords : [];
      },

      /** Is the object highlighted with a star in datilandia? */
      isStarred(item) {
        return Boolean(item && item.starred === true);
      },

      hasKeyword(item, wanted) {
        return Viewer.keywordsOf(item).some(
          (keyword) => Viewer.normalize(keyword).trim() === wanted,
        );
      },

      /** Does the entry pass the text and keyword filters? */
      matches(entry) {
        const item = entry.item;
        if (!Viewer.isStarred(item)) {
          return false;
        }
        const text = Viewer.normalize(Viewer.search).trim();
        if (text !== "") {
          const haystack = `${Viewer.normalize(item.name)} ${Viewer.normalize(item.description)}`;
          if (!haystack.includes(text)) {
            return false;
          }
        }
        return [...Viewer.activeKeywords].every((keyword) => Viewer.hasKeyword(item, keyword));
      },

      /** Queries and scripts of the file that have to be listed, in order. */
      filteredEntries() {
        return Model.objectsInOrder(Store.project).filter((entry) => Viewer.matches(entry));
      },

      /** Starred entries whose title or description matches the text filter.
       *  The cloud uses them to offer its terms. */
      cloudEntries() {
        const text = Viewer.normalize(Viewer.search).trim();
        return Model.objectsInOrder(Store.project).filter((entry) => {
          if (!Viewer.isStarred(entry.item)) {
            return false;
          }
          if (text === "") {
            return true;
          }
          return `${Viewer.normalize(entry.item.name)} ${Viewer.normalize(entry.item.description)}`.includes(text);
        });
      },

      /** Terms of the cloud (the keyword «final» is not one of them). */
      cloudKeywords() {
        const counts = new Map();
        Viewer.cloudEntries().forEach((entry) => {
          Viewer.keywordsOf(entry.item).forEach((keyword) => {
            const key = Viewer.normalize(keyword).trim();
            if (key === "" || key === Viewer.FINAL_KEYWORD) {
              return;
            }
            const current = counts.get(key);
            if (current) {
              current.count += 1;
            } else {
              counts.set(key, { label: String(keyword).trim(), count: 1 });
            }
          });
        });
        return [...counts.entries()].sort((a, b) => b[1].count - a[1].count
          || a[1].label.localeCompare(b[1].label));
      },

      /** Paints the keyword cloud. */
      renderTagCloud() {
        const cloud = document.getElementById("viewer-tag-cloud");
        if (!cloud) {
          return;
        }
        cloud.textContent = "";
        Viewer.cloudKeywords().forEach(([key, data]) => {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.keyword = key;
          button.textContent = `${data.label} (${data.count})`;
          button.title = `Filtrar por «${data.label}»`;
          button.classList.toggle("active", Viewer.activeKeywords.has(key));
          cloud.appendChild(button);
        });
        if (Viewer.activeKeywords.size > 0) {
          const clear = document.createElement("button");
          clear.type = "button";
          clear.className = "viewer-tag-clear";
          clear.dataset.clear = "1";
          clear.textContent = "Quitar palabras";
          clear.title = "Quitar todas las palabras clave seleccionadas";
          cloud.appendChild(clear);
        }
      },

      /** Repaints the list after a filter changes. */
      applyFilters() {
        Viewer.renderTagCloud();
        Ui.renderSidebarObjects();
      },

      /** Shows or hides the message of the empty list. */
      updateEmptyMessage(visibleCount) {
        const message = document.getElementById("viewer-list-empty");
        if (!message) {
          return;
        }
        const count = visibleCount === undefined ? Viewer.filteredEntries().length : visibleCount;
        const withStarred = Model.objectsInOrder(Store.project).some((entry) => Viewer.isStarred(entry.item));
        message.hidden = count > 0;
        message.textContent = withStarred
          ? "No hay consultas ni scripts que coincidan con los filtros."
          : "No hay consultas ni scripts destacados con una estrella.";
      },

      /** Marks the rows of the list with the star they carry in the file. */
      decorateList(list) {
        list.querySelectorAll("li[data-name]").forEach((row) => {
          const kind = row.dataset.kind;
          const item = kind === "script"
            ? Model.findScript(Store.project, row.dataset.name)
            : Store.project.queries.find((candidate) => candidate.name === row.dataset.name);
          if (!item || !Viewer.isStarred(item)) {
            return;
          }
          const name = row.querySelector(".name");
          if (name && !name.querySelector(".viewer-star")) {
            const star = document.createElement("span");
            star.className = "viewer-star";
            star.title = "Destacada con una estrella";
            star.setAttribute("aria-label", "Destacada");
            const icon = Ui.icon("star");
            if (icon) {
              star.appendChild(icon);
            } else {
              star.textContent = "★";
            }
            name.insertBefore(star, name.firstChild);
          }
        });
      },

      /** Unfolds the folders when the file opens and resets the filters. */
      onProjectLoaded() {
        Viewer.search = "";
        Viewer.activeKeywords.clear();
        const field = document.getElementById("viewer-search");
        if (field) {
          field.value = "";
        }
        Model.foldersOf(Store.project, "objects").concat([""]).forEach((folder) => {
          Model.unfoldFolder(Store.project, folder, "objects");
        });
        UiProject.fileHandle = null;
        UiProject.markClean();
        Viewer.renderTagCloud();
        Ui.renderSidebarObjects();
        Viewer.setConfigInput(Viewer.pageSize);
      },

      /** Runs the query or the script that has just been selected, with the
       *  waiting window on screen while it is worked out. */
      async runActive() {
        if (Ui.state.view === "query") {
          document.getElementById("viewer-query-meta").textContent = "";
          await UiQueries.runWithBusy();
        } else if (Ui.state.view === "script") {
          document.getElementById("viewer-script-meta").textContent = "";
          await UiScripts.runWithBusy();
        }
        UiProject.markClean();
      },

      /** Millisecond label used in the result summary. */
      msText(ms) {
        if (!Number.isFinite(ms)) {
          return "—";
        }
        return ms < 0.05 ? "<0,05 ms" : `${ms.toFixed(1)} ms`;
      },

      /** Summary line: records, columns, pages and execution time. */
      updateQueryMeta() {
        const label = document.getElementById("viewer-query-meta");
        const result = UiQueries.lastResult;
        if (!label) {
          return;
        }
        if (!result) {
          label.textContent = "";
          return;
        }
        const info = Utils.pageInfo(result.rows.length, UiQueries.page, Viewer.pageSize);
        label.textContent = ` · ${result.rows.length} registros · ${result.columns.length} columnas · ${info.pages} páginas · ${Viewer.msText(result.ms)}`;
      },

      updateScriptMeta() {
        const label = document.getElementById("viewer-script-meta");
        const result = UiScripts.lastResult;
        if (!label) {
          return;
        }
        if (!result) {
          label.textContent = "";
          return;
        }
        const info = Utils.pageInfo(result.rows.length, UiScripts.page, Viewer.pageSize);
        label.textContent = ` · ${result.rows.length} registros · ${result.columns.length} columnas · ${info.pages} páginas · ${Viewer.msText(UiScripts.lastMs)}`;
      },

      /** Puts the page size in the configuration window. */
      setConfigInput(value) {
        const input = document.getElementById("viewer-rows-per-page");
        if (input) {
          input.value = String(value);
        }
      },

      openConfig() {
        const dialog = document.getElementById("dlg-viewer-config");
        if (!dialog) {
          return;
        }
        Viewer.setConfigInput(Viewer.pageSize);
        document.getElementById("viewer-config-warning").textContent = "";
        if (!dialog.open) {
          dialog.showModal();
        }
        const input = document.getElementById("viewer-rows-per-page");
        input.focus();
        input.select();
      },

      closeConfig() {
        const dialog = document.getElementById("dlg-viewer-config");
        if (dialog && dialog.open) {
          dialog.close();
        }
      },

      /** Applies the page size and repaints the result on screen. */
      applyConfig() {
        const input = document.getElementById("viewer-rows-per-page");
        const value = Math.floor(Number(input.value));
        if (!Number.isFinite(value) || value < 1) {
          document.getElementById("viewer-config-warning").textContent = "Escribe un número entero mayor que 0.";
          input.focus();
          return;
        }
        Viewer.pageSize = Math.min(value, 100000);
        Viewer.setConfigInput(Viewer.pageSize);
        Viewer.closeConfig();
        if (Ui.state.view === "query" && UiQueries.lastResult) {
          UiQueries.page = 0;
          UiQueries.renderResult();
        }
        if (Ui.state.view === "script" && UiScripts.lastResult) {
          UiScripts.page = 0;
          UiScripts.renderResult();
        }
        setStatus(`Registros por página: ${Viewer.pageSize}.`);
      },

      /** Makes the fields of the editors read-only and blocks saving. */
      lockDocument() {
        ["query-name", "query-description", "query-keywords", "script-name",
          "script-description", "script-keywords"].forEach((id) => {
          const field = document.getElementById(id);
          if (field) {
            field.readOnly = true;
          }
        });
        // No file is ever written back: saving is disabled, including Ctrl+S.
        UiProject.save = async () => {
          setStatus("Vista de solo lectura: el archivo no se modifica.");
          return false;
        };
        UiProject.shouldWarnOnClose = () => false;
        document.addEventListener("keydown", (event) => {
          const save = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey
            && (event.key === "s" || event.key === "S");
          if (save) {
            event.preventDefault();
            event.stopImmediatePropagation();
            setStatus("Vista de solo lectura: el archivo no se modifica.");
          }
        }, true);
      },

      bind() {
        const welcome = document.getElementById("welcome-open");
        if (welcome) {
          welcome.addEventListener("click", () => UiProject.open());
        }
        const search = document.getElementById("viewer-search");
        if (search) {
          search.addEventListener("input", () => {
            Viewer.search = search.value;
            Viewer.applyFilters();
          });
        }
        const cloud = document.getElementById("viewer-tag-cloud");
        if (cloud) {
          cloud.addEventListener("click", (event) => {
            const button = event.target.closest("button");
            if (!button) {
              return;
            }
            if (button.dataset.clear !== undefined) {
              Viewer.activeKeywords.clear();
            } else if (button.dataset.keyword !== undefined) {
              const key = button.dataset.keyword;
              if (Viewer.activeKeywords.has(key)) {
                Viewer.activeKeywords.delete(key);
              } else {
                Viewer.activeKeywords.add(key);
              }
            }
            Viewer.applyFilters();
          });
        }
        // The sidebar runs the object that has just been opened. This listener
        // is bound after the one of the list, so the selection is already on.
        const list = document.getElementById("list-queries");
        if (list) {
          list.addEventListener("click", (event) => {
            const row = event.target.closest("li[data-name]");
            if (!row || event.target.closest("button")) {
              return;
            }
            Viewer.runActive();
          });
        }
        document.getElementById("viewer-export-csv-query").addEventListener("click", () => {
          const query = UiQueries.activeQueryOrNull();
          UiQueries.openCsv(UiQueries.lastResult, query ? query.name : "", "query");
        });
        document.getElementById("viewer-export-csv-script").addEventListener("click", () => {
          const script = UiScripts.activeScriptOrNull();
          UiQueries.openCsv(UiScripts.lastResult, script ? script.name : "", "scripts");
        });
        document.getElementById("btn-viewer-config").addEventListener("click", () => Viewer.openConfig());
        document.getElementById("btn-close-viewer-config").addEventListener("click", () => Viewer.closeConfig());
        document.getElementById("btn-apply-viewer-config").addEventListener("click", () => Viewer.applyConfig());
        document.getElementById("dlg-viewer-config").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            Viewer.closeConfig();
          }
          if (event.key === "Enter" && event.target.id === "viewer-rows-per-page") {
            event.preventDefault();
            Viewer.applyConfig();
          }
        });
        Viewer.setConfigInput(Viewer.pageSize);
        Viewer.lockDocument();
      },
    };

    const App = {
      init() {
        Theme.load();
        Dialogs.bind();
        Busy.bind();
        UiProject.bind();
        Ui.bind();
        UiSearch.bind();
        UiSummary.bind();
        UiRelations.bind();
        UiSidebar.bind();
        UiFolders.bind();
        UiKeywordSearch.bind();
        UiDescriptionPreview.bind();
        UiQueries.bind();
        UiScripts.bind();
        UiQueryInsert.bind();
        UiDataLinks.bind();
        UiDependencies.bind();
        UiTableCsv.bind();
        UiJsonExport.bind();
        UiImport.bind();
        UiImportTypes.bind();
        UiUpdateTable.bind();
        UiMergeTables.bind();
        UiGlobal.bind();
        Settings.bind();
        Theme.bind();
        UiTests.bind();
        UiAutoTests.bind();
        UiLanguage.bind();
        Viewer.bind();
        Settings.apply();
        Viewer.renderTagCloud();
        Viewer.updateEmptyMessage();
        // The name of a project that has none is a label, so it is written in
        // the language the interface starts in (and the header shows it).
        Store.project.name = I18n.t("misc.untitled");
        UiProject.showName();
        Ui.showView("vacio");
        Ui.renderAll();
        setStatus(I18n.t("misc.readyToImport"));
      },

      /** Repaints the sidebar lists and the active view. */
      refresh() {
        Ui.renderAll();
      },
    };

    /** Public API for self-tests and external automation. */
    window.datilandia.api = {
      Utils,
      Model,
      Persistence,
      Importer,
      Search,
      Settings,
      SqlLexer,
      SqlParser,
      SqlValidator,
      SqlViews,
      SqlPlanner,
      SqlExecutor,
      SqlEngine,
      PivotParser,
      PivotEngine,
      PivotBuilder,
      SqlParams,
      SqlRename,
      ProjectGraph,
      ProjectTests,
      ScriptRunner,
      Sibyl: globalThis.Sibyl,
      sibyl: globalThis.sibyl,
      UiDescriptionPreview,
      UiScripts,
      UiDataLinks,
      UiDependencies,
      Viewer,
      Dialogs,
      Theme,
    };

    document.addEventListener("DOMContentLoaded", () => App.init());
