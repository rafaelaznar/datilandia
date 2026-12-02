/* datilandia · ui · 08-queries (index.html 23331-24554) */
"use strict";

    /* =====================================================================
       7 · QUERIES UI
       SQL editor, run, results, plan and error panel.
       ===================================================================== */

    const UiQueries = {
      /** Last result run (to preview, copy and download as CSV). */
      lastResult: null,

      /** Value chosen for each parameter of each query, by query object: the
       *  selections live in the session and are not written in the project. */
      paramValues: new WeakMap(),

      /** Last analysis of the parameters of the open query, to key and refresh
       *  the chosen values when the SQL is edited. */
      lastParams: [],

      /** Index chosen for the parameters of the open query, in the order the
       *  placeholders appear in the SQL. */
      lastSelections: [],

      /** Current page of the result and selected row (grey). */
      page: 0,
      selectedRow: null,

      /** Query whose pastel palette is open (null when it is closed) and the
       *  swatch it was opened from. */
      colorQuery: null,
      colorButton: null,
      colorKind: "queries",

      /** Result and name used by the shared CSV and create-table windows. */
      csvResult: null,
      csvKind: "query",
      csvName: "",
      createTableResult: null,
      createTableName: "",

      /** Wires the events of the queries view. */
      bind() {
        document.getElementById("btn-new-query").addEventListener("click", () => UiQueries.create());
        document.getElementById("list-queries").addEventListener("click", (event) => {
          const item = event.target.closest("li[data-name]");
          const isScript = Boolean(item && item.dataset.kind === "script");
          const star = event.target.closest("button.star-query");
          if (star) {
            UiQueries.toggleStarred(star.dataset.name, isScript ? "scripts" : "queries");
            return;
          }
          const move = event.target.closest("button.move-query");
          if (move) {
            if (isScript) {
              UiScripts.move(move.dataset.name, Number(move.dataset.step));
            } else {
              UiQueries.move(move.dataset.name, Number(move.dataset.step));
            }
            return;
          }
          const swatch = event.target.closest("button.color-query");
          if (swatch) {
            if (isScript) {
              UiQueries.openColor(swatch.dataset.name, swatch, "scripts");
            } else {
              UiQueries.openColor(swatch.dataset.name, swatch);
            }
            return;
          }
          const removeMark = event.target.closest("button.delete-query");
          if (removeMark) {
            if (isScript) {
              UiScripts.removeScript(removeMark.dataset.name);
            } else {
              UiQueries.removeQuery(removeMark.dataset.name);
            }
            return;
          }
          const duplicate = event.target.closest("button.duplicate-query");
          if (duplicate) {
            if (isScript) {
              UiScripts.duplicate(duplicate.dataset.name);
            } else {
              UiQueries.duplicate(duplicate.dataset.name);
            }
            return;
          }
          const copy = event.target.closest("button.copy-name");
          if (copy) {
            if (isScript) {
              UiScripts.copyNamed(copy.dataset.name);
            } else {
              UiQueries.copyNamed(copy.dataset.name);
            }
            return;
          }
          if (item) {
            if (isScript) {
              UiScripts.select(item.dataset.name);
            } else {
              UiQueries.select(item.dataset.name);
            }
          }
        });
        document.getElementById("btn-run").addEventListener("click", () => UiQueries.runWithBusy());
        document.getElementById("btn-save-test").addEventListener("click", () => UiQueries.saveTestWithBusy());
        document.getElementById("btn-quitar-test").addEventListener("click", () => UiQueries.removeTest());
        document.getElementById("btn-create-table-result").addEventListener("click", () => UiQueries.openCreateTable());
        document.getElementById("btn-close-result-table").addEventListener("click", () => UiQueries.closeCreateTable());
        document.getElementById("btn-result-table-cancel").addEventListener("click", () => UiQueries.closeCreateTable());
        document.getElementById("btn-result-table-create").addEventListener("click", () => UiQueries.createTableFromResult());
        document.getElementById("result-table-name").addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            UiQueries.createTableFromResult();
          }
        });
        document.getElementById("dlg-result-table").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiQueries.closeCreateTable();
          }
        });
        document.getElementById("btn-delete-query").addEventListener("click", () => UiQueries.remove());
        document.getElementById("query-name").addEventListener("change", () => UiQueries.renameFromInput());
        document.getElementById("btn-copy-query-name").addEventListener("click", () => UiQueries.copyName());
        document.getElementById("query-description").addEventListener("change", () => UiQueries.saveDescription());
        document.getElementById("query-keywords").addEventListener("change", () => UiQueries.saveKeywords());
        document.getElementById("query-params").addEventListener("change", (event) => {
          const select = event.target.closest("select[data-param]");
          if (select) {
            UiQueries.changeParam(Number(select.dataset.param), Number(select.value));
          }
        });
        document.getElementById("query-sql").addEventListener("change", () => UiQueries.saveSql());
        document.getElementById("query-sql").addEventListener("keydown", (event) => {
          if (event.ctrlKey && event.code === "Space") {
            event.preventDefault();
            UiQueryInsert.toggleOpen();
            return;
          }
          if (event.ctrlKey && event.key === "Enter") {
            event.preventDefault();
            UiQueries.runWithBusy();
          }
        });
        document.getElementById("btn-exportar-csv").addEventListener("click", () => UiQueries.openCsv());
        document.getElementById("btn-close-csv").addEventListener("click", () => UiQueries.closeCsv());
        document.getElementById("dlg-csv").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiQueries.closeCsv();
          }
        });
        document.getElementById("btn-copiar-csv").addEventListener("click", () => UiQueries.copyCsv());
        document.getElementById("btn-descargar-csv").addEventListener("click", () => UiQueries.downloadCsv());
        document.getElementById("csv-separador").addEventListener("change", () => UiQueries.syncCsvDelimiter());
        document.getElementById("csv-separador-otro").addEventListener("input", () => UiQueries.renderCsv());
        document.getElementById("csv-header").addEventListener("change", () => UiQueries.renderCsv());
        document.getElementById("csv-decimal-comma").addEventListener("change", () => UiQueries.renderCsv());
        document.getElementById("btn-res-pag-prev").addEventListener("click", () => UiQueries.changeResultPage(-1));
        document.getElementById("btn-res-pag-next").addEventListener("click", () => UiQueries.changeResultPage(1));
        document.getElementById("btn-res-pag-first").addEventListener("click", () => UiQueries.goToFirstResultPage());
        document.getElementById("btn-res-pag-last").addEventListener("click", () => UiQueries.goToLastResultPage());
        document.getElementById("query-result").addEventListener("click", (event) => {
          const row = event.target.closest("tr[data-index]");
          if (row) {
            UiQueries.selectResultRow(Number(row.dataset.index));
          }
        });
        document.getElementById("query-color-popup").addEventListener("click", (event) => {
          const swatch = event.target.closest("button[data-color]");
          if (swatch) {
            UiQueries.setColor(UiQueries.colorQuery, swatch.dataset.color);
          }
        });
        document.addEventListener("pointerdown", (event) => {
          if (UiQueries.colorQuery === null || !(event.target instanceof Element)) {
            return;
          }
          if (!event.target.closest("#query-color-popup, button.color-query")) {
            UiQueries.closeColor();
          }
        });
        document.addEventListener("keydown", (event) => {
          if (UiQueries.colorQuery !== null && event.key === "Escape") {
            event.preventDefault();
            UiQueries.closeColor();
          }
        });
        window.addEventListener("resize", () => {
          if (UiQueries.colorQuery !== null) {
            UiQueries.placeColorPopup();
          }
        });
        //  The palette hangs under a swatch of the sidebar: when the list
        //  scrolls it would point at another row, so it closes.
        document.getElementById("sidebar").addEventListener("scroll", () => UiQueries.closeColor());
        UiQueries.updateCreateTableButton();
      },

      activeQueryOrNull() {
        return Ui.state.activeQuery
          ? Store.project.queries.find((query) => query.name === Ui.state.activeQuery) || null
          : null;
      },

      /** Creates a new query with a free name and selects it. */
      create() {
        const existing = new Set(Store.project.queries.map((query) => query.name));
        let name = "query";
        let suffix = 2;
        while (existing.has(name)) {
          name = I18n.t("queries.suffixedName", { n: suffix });
          suffix += 1;
        }
        const firstTable = Store.project.tables[0];
        const query = {
          name,
          description: "",
          sql: firstTable ? `SELECT * FROM ${Utils.sqlIdentifier(firstTable.name)}` : I18n.t("queries.defaultSql"),
        };
        Store.project.queries.push(query);
        UiProject.markDirty();
        UiQueries.select(name);
        setStatus(I18n.t("queries.created", { name: name }));
      },

      /** Duplicates a query of the list with its copy icon and opens the copy. */
      duplicate(name) {
        const result = Model.duplicateQuery(Store.project, name);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiQueries.select(result.query.name);
        setStatus(I18n.t("queries.duplicated", { name: name, copy: result.query.name }));
      },

      /** Moves a query one place up or down inside its folder, with the arrows
       *  of its row of the list. */
      move(name, step) {
        const result = Model.moveObject(Store.project, "query", name, step);
        if (!result.ok) {
          if (result.error) {
            setStatus(result.error);
          }
          return;
        }
        UiProject.markDirty();
        Ui.renderSidebarQueries();
        setStatus(I18n.t(step < 0 ? "queries.movedUp" : "queries.movedDown", { name: name }));
      },

      /** Element of the pastel palette. */
      colorPopup() {
        return document.getElementById("query-color-popup");
      },

      /** Paints the palette with the pastel colours and the «no colour» option,
       *  in the language of the interface. */
      renderColorPopup() {
        const popup = UiQueries.colorPopup();
        popup.textContent = "";
        Model.PASTEL_COLORS.forEach((color) => {
          const swatch = document.createElement("button");
          swatch.type = "button";
          swatch.dataset.color = color.hex;
          swatch.style.background = color.hex;
          const label = I18n.t(color.label);
          swatch.title = label;
          swatch.setAttribute("aria-label", label);
          popup.appendChild(swatch);
        });
        const none = document.createElement("button");
        none.type = "button";
        none.className = "color-none";
        none.dataset.color = "";
        none.textContent = I18n.t("queries.colorNone");
        none.title = I18n.t("queries.colorNone");
        none.setAttribute("aria-label", I18n.t("queries.colorNone"));
        popup.appendChild(none);
      },

      /** Opens the palette under the swatch of that query or script, with the
       *  colour that the item has just now marked. */
      openColor(name, button, kind) {
        UiQueries.renderColorPopup();
        const spec = Model.groupOf(kind || "queries");
        const item = (Store.project[spec.items] || []).find((candidate) => candidate.name === name);
        const current = (item && item.color) || "";
        UiQueries.colorKind = kind || "queries";
        UiQueries.colorQuery = name;
        UiQueries.colorButton = button;
        const popup = UiQueries.colorPopup();
        popup.querySelectorAll("button[data-color]").forEach((swatch) => {
          swatch.classList.toggle("chosen", swatch.dataset.color === current);
        });
        popup.hidden = false;
        UiQueries.placeColorPopup();
        const first = popup.querySelector("button");
        if (first) {
          first.focus();
        }
      },

      /** Puts the palette under the swatch, inside the window. */
      placeColorPopup() {
        const box = UiQueries.colorButton.getBoundingClientRect();
        const popup = UiQueries.colorPopup();
        const width = popup.offsetWidth;
        const height = popup.offsetHeight;
        const left = Math.max(4, Math.min(box.left, window.innerWidth - width - 4));
        const top = box.bottom + 2 + height > window.innerHeight - 4
          ? Math.max(4, box.top - height - 2)
          : box.bottom + 2;
        popup.style.left = `${left}px`;
        popup.style.top = `${top}px`;
      },

      /** Closes the palette. */
      closeColor() {
        if (UiQueries.colorQuery === null) {
          return;
        }
        UiQueries.colorQuery = null;
        UiQueries.colorButton = null;
        UiQueries.colorPopup().hidden = true;
      },

      /** Paints the row of a query with a pastel colour ("" takes it away). It
       *  only changes the background of the list, never the SQL nor the result. */
      setColor(name, hex) {
        const spec = Model.groupOf(UiQueries.colorKind);
        const item = (Store.project[spec.items] || []).find((candidate) => candidate.name === name);
        if (!item) {
          return;
        }
        if (hex === "") {
          delete item.color;
        } else if (Model.isPastelColor(hex)) {
          item.color = hex;
        } else {
          return;
        }
        UiQueries.closeColor();
        UiProject.markDirty();
        UiFolders.repaint(UiQueries.colorKind);
        const prefix = UiQueries.colorKind === "scripts" ? "scripts." : "queries.";
        setStatus(I18n.t(hex === "" ? `${prefix}colorCleared` : `${prefix}colorSet`, { name: name }));
      },

      /** Marks a query or a script with a star, or takes the star away. The
       *  mark travels in the project, so the file remembers it. */
      toggleStarred(name, kind) {
        const spec = Model.groupOf(kind);
        const item = (Store.project[spec.items] || []).find((candidate) => candidate.name === name);
        if (!item) {
          return;
        }
        if (item.starred) {
          delete item.starred;
        } else {
          item.starred = true;
        }
        UiProject.markDirty();
        UiFolders.repaint(kind);
        const prefix = kind === "scripts" ? "scripts." : "queries.";
        setStatus(I18n.t(item.starred ? `${prefix}starSet` : `${prefix}starCleared`, { name: name }));
      },

      /** Opens a query generated by the program (the figures of the
       *  relationship matrix, the related rows of the table view): it creates it
       *  when it does not exist, brings it up to date when it did, selects it
       *  and runs it to see its rows. */
      openGenerated(name, description, sql) {
        const existente = Store.project.queries.find((candidate) => candidate.name === name);
        if (existente) {
          existente.sql = sql;
          existente.description = description;
        } else {
          Store.project.queries.push({ name, description, sql });
        }
        UiProject.markDirty();
        // select() repaints the list and leaves the new query open; repainting
        // it here as well painted the whole sidebar twice.
        UiQueries.select(name);
        UiQueries.execute();
      },

      async remove() {
        const query = UiQueries.activeQueryOrNull();
        if (query) {
          await UiQueries.removeQuery(query.name);
        }
      },

      /** Deletes the query with that name, with its bin icon, after the
       *  confirmation. When it is the open one the view is emptied, as
       *  «Delete query» does. */
      async removeQuery(name) {
        const query = Store.project.queries.find((candidate) => candidate.name === name);
        if (!query) {
          return;
        }
        // The queries and scripts that read it will stop working. The graph
        // already resolves a name that is also a table to the table, so those
        // FROMs do not count as dependents of this query.
        const affected = ProjectGraph.dependentsOf(Store.project, "query", query.name)
          .filter((ref) => !(ref.kind === "query" && ref.name === query.name))
          .map((ref) => ref.name);
        const warning = affected.length === 0
          ? ""
          : I18n.t("queries.usedAsTableWarning", { count: affected.length, names: SqlRename.listNames(affected) });
        if (!(await Dialogs.confirm(I18n.t("queries.confirmRemove", { name: query.name, warning: warning })))) {
          return;
        }
        const wasActive = Ui.state.activeQuery === name;
        Store.project.queries = Store.project.queries.filter((candidate) => candidate !== query);
        UiProject.markDirty();
        if (wasActive) {
          Ui.state.activeQuery = null;
        }
        Ui.renderSidebarQueries();
        const orphans = affected.length === 0
          ? ""
          : I18n.t("queries.orphans", { count: affected.length, names: SqlRename.listNames(affected) });
        if (wasActive) {
          UiQueries.updateTestControls();
          Ui.showView("vacio");
        }
        setStatus(I18n.t("queries.removed", { name: name, orphans: orphans }));
      },

      /** Parameters of the SQL of the editor, already analysed: their options
       *  come from the ranges, the SELECTs and the names written in them. */
      analyzedParams(query) {
        const editor = document.getElementById("query-sql");
        const sql = editor && editor.value !== undefined ? editor.value : (query ? query.sql : "");
        return SqlParams.analyze(sql, Store.project);
      },

      /** Chosen option of each parameter of the query (the default one when
       *  the stored choice does not exist or does not fit the new options). */
      selectionsFor(query, analysis) {
        const stored = (query && UiQueries.paramValues.get(query)) || new Map();
        return analysis.params.map((param) => {
          const selected = stored.get(param.source || param.raw);
          return Number.isInteger(selected) && selected >= 0 && selected < param.options.length
            ? selected
            : param.defaultIndex;
        });
      },

      /** Paints the bar of parameters: one drop-down per placeholder of the
       *  SQL, with the name of the field it filters as its header, or the
       *  reason why it cannot be offered. It is hidden when the query has no
       *  parameters. It is called after running the query. */
      renderParams() {
        const bar = document.getElementById("query-params");
        if (!bar) {
          return;
        }
        const query = UiQueries.activeQueryOrNull();
        bar.textContent = "";
        if (!query) {
          bar.hidden = true;
          return;
        }
        const analysis = UiQueries.analyzedParams(query);
        if (!analysis.ok || analysis.params.length === 0) {
          bar.hidden = true;
          return;
        }
        const selections = UiQueries.selectionsFor(query, analysis);
        UiQueries.lastParams = analysis.params;
        UiQueries.lastSelections = selections;
        bar.hidden = false;
        analysis.params.forEach((param, index) => {
          const item = document.createElement("span");
          item.className = "param";
          const header = document.createElement("span");
          header.className = "param-head";
          header.textContent = param.header || I18n.t("params.parameter", { n: index + 1 });
          header.title = I18n.t("params.chooseTip", { raw: param.raw });
          item.appendChild(header);
          if (param.error) {
            const error = document.createElement("span");
            error.className = "param-error";
            error.textContent = param.error;
            error.title = param.hint || param.error;
            item.appendChild(error);
          } else {
            const select = document.createElement("select");
            select.dataset.param = String(index);
            select.title = I18n.t("params.chooseTip", { raw: param.raw });
            select.setAttribute("aria-label", I18n.t("params.parameter", { n: index + 1 }));
            param.options.forEach((option, optionIndex) => {
              const choice = document.createElement("option");
              choice.value = String(optionIndex);
              choice.textContent = option.label;
              if (optionIndex === selections[index]) {
                choice.selected = true;
              }
              select.appendChild(choice);
            });
            select.value = String(selections[index]);
            item.appendChild(select);
          }
          bar.appendChild(item);
        });
      },

      /** Empties and hides the bar: it is only shown after running the query. */
      hideParams() {
        const bar = document.getElementById("query-params");
        if (!bar) {
          return;
        }
        bar.textContent = "";
        bar.hidden = true;
        UiQueries.lastParams = [];
        UiQueries.lastSelections = [];
      },

      /** Repaints the bar only when it is on screen (a language change). */
      refreshParams() {
        const bar = document.getElementById("query-params");
        if (!bar || bar.hidden) {
          return;
        }
        UiQueries.renderParams();
      },

      /** Remembers the value chosen in one drop-down of the bar and runs the
       *  query again so the result follows it. The run is the same synchronous
       *  work of the Run button: the value is already on screen. */
      changeParam(index, selected) {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return;
        }
        const param = UiQueries.lastParams[index];
        if (!param) {
          return;
        }
        const stored = new Map(UiQueries.paramValues.get(query) || []);
        stored.set(param.source || param.raw, selected);
        UiQueries.paramValues.set(query, stored);
        UiQueries.lastSelections[index] = selected;
        const outcome = UiQueries.execute();
        if (outcome) {
          setStatus(I18n.t("params.changed", { name: query.name }));
        }
      },

      /** Selects a query and loads its content into the editor. */
      select(name) {
        const query = Store.project.queries.find((candidate) => candidate.name === name);
        if (!query) {
          return;
        }
        UiQueryInsert.hide();
        UiDataLinks.hide();
        // Queries and scripts share one list: only one of them is ever open.
        Ui.state.activeScript = null;
        Ui.state.activeQuery = name;
        Ui.renderSidebarQueries();
        UiFolders.reveal("queries", name);
        Ui.showView("query");
        document.getElementById("query-name").value = query.name;
        document.getElementById("query-description").value = query.description || "";
        document.getElementById("query-keywords").value = Ui.keywordsText(query.keywords);
        UiFolders.fillEditorOptions("queries");
        document.getElementById("query-sql").value = query.sql;
        UiQueries.clearOutput();
        UiQueries.updateTestControls();
        setStatus(I18n.t("queries.selected", { name: name }));
      },

      clearOutput() {
        document.getElementById("query-plan").textContent = "";
        const panel = document.getElementById("query-error");
        panel.hidden = true;
        panel.textContent = "";
        document.getElementById("query-result").textContent = "";
        UiQueries.closeCsv();
        document.getElementById("query-csv-text").value = "";
        document.getElementById("query-csv-warning").textContent = "";
        document.getElementById("query-paginacion").hidden = true;
        UiQueries.lastResult = null;
        UiQueries.csvResult = null;
        UiQueries.csvKind = "query";
        UiQueries.csvName = "";
        UiQueries.page = 0;
        UiQueries.selectedRow = null;
        UiQueries.updateCreateTableButton();
        UiQueries.hideParams();
      },

      async renameFromInput() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return;
        }
        const input = document.getElementById("query-name");
        const name = input.value.trim();
        if (name === query.name) {
          input.value = query.name;
          return;
        }
        if (!name) {
          await Dialogs.alert(I18n.t("queries.nameEmpty"));
          input.value = query.name;
          return;
        }
        if (Store.project.queries.some((candidate) => candidate !== query && candidate.name === name)) {
          await Dialogs.alert(I18n.t("queries.nameExists", { name: name }));
          input.value = query.name;
          return;
        }
        const oldName = query.name;
        // A FROM is rewritten only when the name is resolved by this query.
        // A table or a script with the same name has precedence and is left
        // alone, exactly as when renaming a table.
        const shadowed = (value) => {
          const resolved = ProjectGraph.resolveSqlSource(Store.project, value);
          return Boolean(resolved && resolved.kind !== "query");
        };
        query.name = name;
        const changed = shadowed(oldName) || shadowed(name)
          ? 0
          : SqlRename.renameTableInProject(Store.project, oldName, name);
        const scriptsChanged = ProjectGraph.renameScriptRefs(Store.project, "query", oldName, name);
        UiProject.markDirty();
        Model.renameObjectOrder(Store.project, "query", oldName, name);
        Ui.state.activeScript = null;
        Ui.state.activeQuery = name;
        UiQueries.refreshEditor();
        Ui.renderAll();
        const seguimiento = [
          changed === 0 ? "" : I18n.t("queries.updatedSuffix", { count: changed }),
          scriptsChanged === 0 ? "" : I18n.t("scripts.updatedSuffix", { count: scriptsChanged }),
        ].filter(Boolean).join(" ");
        setStatus(I18n.t("queries.renamed", { old: oldName, new: name, note: seguimiento }));
      },

      /** Copies the name of the open query to the clipboard. */
      copyName() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return;
        }
        Ui.copyToClipboard(query.name, document.getElementById("query-name"), "queries.nameCopied", query.name);
      },

      /** Copies the name of a query from its row of the sidebar. */
      copyNamed(name) {
        const query = Store.project.queries.find((candidate) => candidate.name === name);
        if (!query) {
          return;
        }
        Ui.copyToClipboard(
          query.name,
          Ui.sidebarNameLabel("list-queries", query.name, "query"),
          "queries.nameCopied",
          query.name,
        );
      },

      saveDescription() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return;
        }
        const value = document.getElementById("query-description").value.trim();
        if (value !== query.description) {
          query.description = value;
          UiProject.markDirty();
          setStatus(I18n.t("queries.descriptionUpdated", { name: query.name }));
        }
      },

      /** Saves the keywords written in the editor (comma-separated). They are
       *  metadata: the query behaves the same, but they show in its tip. */
      saveKeywords() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return;
        }
        const input = document.getElementById("query-keywords");
        const keywords = Ui.parseKeywords(input.value);
        const current = query.keywords || [];
        if (keywords.join("\u0000") === current.join("\u0000")) {
          input.value = Ui.keywordsText(current);
          return;
        }
        if (keywords.length > 0) {
          query.keywords = keywords;
        } else {
          delete query.keywords;
        }
        input.value = Ui.keywordsText(keywords);
        UiProject.markDirty();
        Ui.renderSidebarQueries();
        setStatus(I18n.t("queries.keywordsUpdated", { name: query.name }));
      },

      /** Dumps the current SQL of the active query into the editor. It is needed
       *  when the text changes outside the editor (for example when renaming a
       *  field of the table, which rewrites the queries that use it). */
      refreshEditor() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return;
        }
        const editor = document.getElementById("query-sql");
        if (editor.value !== query.sql) {
          editor.value = query.sql;
          UiQueries.hideParams();
        }
      },

      saveSql() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return;
        }
        const value = document.getElementById("query-sql").value;
        if (value !== query.sql) {
          query.sql = value;
          UiProject.markDirty();
          UiDataLinks.update();
          UiQueries.hideParams();
        }
      },

      /** Runs the SQL of the editor and shows results, plan or error. Returns
       *  the engine result, or null when there is nothing to run or the SQL
       *  fails (the warning is already on screen). */
      execute(defaultParams) {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          return null;
        }
        const currentSql = document.getElementById("query-sql").value;
        if (currentSql !== query.sql) {
          query.sql = currentSql;
          UiProject.markDirty();
          UiDataLinks.update();
        }
        const sql = query.sql.trim();
        UiQueries.clearOutput();
        if (sql === "") {
          UiQueries.showError({
            title: I18n.t("queries.emptyEditorTitle"),
            message: I18n.t("queries.emptyEditor"),
            hint: I18n.t("queries.emptyEditorHint"),
            line: null,
            col: null,
            snippet: "",
          });
          return null;
        }
        const analysis = UiQueries.analyzedParams(query);
        const selections = defaultParams || !analysis.ok
          ? null
          : UiQueries.selectionsFor(query, analysis);
        const outcome = SqlEngine.runSafe(sql, Store.project, null, selections);
        if (!outcome.ok) {
          UiQueries.showError(UiQueries.describeError(outcome.error));
          UiQueries.renderParams();
          setStatus(I18n.t("queries.errorStatus", { name: query.name, message: outcome.error.message }));
          return null;
        }
        UiQueries.showResult(outcome.result);
        UiQueries.renderParams();
        const msText = outcome.result.ms < 0.05 ? "<0.05" : outcome.result.ms.toFixed(1);
        setStatus(I18n.t("queries.executed", { name: query.name, rows: outcome.result.rows.length, ms: msText }));
        return outcome;
      },

      /** Message of the waiting window while the open query runs. */
      busyMessage() {
        const query = UiQueries.activeQueryOrNull();
        return query
          ? I18n.t("busy.runningQuery", { name: query.name })
          : I18n.t("busy.working");
      },

      /** Runs the SQL of the editor with the waiting window on screen: a long
       *  query keeps the spinner up until it ends, and a quick one closes the
       *  window before it shows up. */
      async runWithBusy() {
        await Busy.run(UiQueries.busyMessage(), () => UiQueries.execute());
      },

      /** Turns the result into the asserted one with the waiting window on
       *  screen: it runs the query first, which can take a while. */
      async saveTestWithBusy() {
        await Busy.run(UiQueries.busyMessage(), () => UiQueries.saveAsTest());
      },

      /** Runs the query and stores its result as the asserted result (assert)
       *  of that query. The project goes into test mode. */
      async saveAsTest() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          setStatus(I18n.t("queries.openToConvert"));
          return false;
        }
        UiQueries.paramValues.delete(query);
        const outcome = UiQueries.execute(true);
        if (!outcome) {
          return false;
        }
        const rows = outcome.result.rows.length;
        if (query.assert && !(await Dialogs.confirm(
          I18n.t("queries.confirmReplaceAssert", { name: query.name, assert: UiSummary.assertText(query), rows: ProjectTests.rowsText(rows) }),
        ))) {
          setStatus(I18n.t("queries.keptPreviousAssert", { name: query.name }));
          return false;
        }
        query.assert = Persistence.assertFromResult(outcome.result);
        UiProject.markDirty();
        Ui.renderAll();
        setStatus(I18n.t("queries.convertedToTest", { name: query.name, assert: UiSummary.assertText(query) }));
        return true;
      },

      /** Opens the window to create a table from a result (the query one by
       *  default, or the one of a script). */
      openCreateTable(result, name) {
        const data = result || UiQueries.lastResult;
        if (!data) {
          setStatus(I18n.t("resultTable.noResult"));
          return;
        }
        UiQueries.createTableResult = data;
        UiQueries.createTableName = name || "";
        const query = UiQueries.activeQueryOrNull();
        const base = Utils.slugify(UiQueries.createTableName || (query ? query.name : "")) || I18n.t("resultTable.defaultName");
        const input = document.getElementById("result-table-name");
        input.value = Model.uniqueTableName(Store.project, base);
        document.getElementById("result-table-info").textContent = I18n.t("resultTable.info", {
          columns: data.columns.map(String).join(", "),
          rows: data.rows.length,
        });
        const dialog = document.getElementById("dlg-result-table");
        if (!dialog.open) {
          dialog.showModal();
        }
        input.focus();
        input.select();
        setStatus(I18n.t("resultTable.status"));
      },

      /** Closes the create-table window when it is open. */
      closeCreateTable() {
        const dialog = document.getElementById("dlg-result-table");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Creates a table with the columns and rows of the current result. */
      async createTableFromResult() {
        const result = UiQueries.createTableResult || UiQueries.lastResult;
        if (!result) {
          setStatus(I18n.t("resultTable.noResult"));
          return false;
        }
        const input = document.getElementById("result-table-name");
        const name = Utils.slugify(input.value);
        if (!name) {
          await Dialogs.alert(I18n.t("resultTable.nameRequired"));
          input.focus();
          return false;
        }
        if (Model.findTable(Store.project, name)) {
          await Dialogs.alert(I18n.t("resultTable.tableExists", { name: name }));
          input.focus();
          return false;
        }
        await Busy.run(I18n.t("busy.creatingTable"), () => {
          const table = Model.tableFromResult(name, result.columns, result.rows);
          Store.project.tables.push(table);
          UiProject.markDirty();
          UiQueries.closeCreateTable();
          Ui.selectTable(name);
          setStatus(I18n.t("resultTable.done", { name: name, rows: table.rows.length, fields: table.fields.length }));
        });
        return true;
      },

      /** Enables “Create table…” only when the result on screen has rows. */
      updateCreateTableButton() {
        const result = UiQueries.lastResult;
        document.getElementById("btn-create-table-result").disabled = !(result && result.rows.length > 0);
      },

      /** Enables “Remove test” only when the open query checks something. */
      updateTestControls() {
        const query = UiQueries.activeQueryOrNull();
        document.getElementById("btn-quitar-test").disabled = !(query && query.assert);
      },

      /** Removes the asserted result of the open query: it still runs, but it is
       *  no longer checked. The project does not change mode: test mode belongs
       *  to the project. */
      async removeTest() {
        const query = UiQueries.activeQueryOrNull();
        if (!query || !query.assert) {
          return false;
        }
        if (!(await Dialogs.confirm(
          I18n.t("queries.confirmRemoveTest", { name: query.name }),
        ))) {
          setStatus(I18n.t("queries.keptAssert", { name: query.name }));
          return false;
        }
        delete query.assert;
        UiProject.markDirty();
        Ui.renderAll();
        setStatus(Model.isTestProject(Store.project)
          ? I18n.t("queries.testRemovedStillTest", { name: query.name })
          : I18n.t("queries.testRemovedNoTests", { name: query.name }));
        return true;
      },

      /** Turns an engine error into data for the error panel. */
      describeError(error) {
        let title = I18n.t("queries.errorTitle");
        if (error instanceof SqlParseError) {
          title = I18n.t("queries.errorSyntax");
        } else if (error instanceof SqlValidationError) {
          title = I18n.t("queries.errorValidation");
        } else if (error instanceof SqlRuntimeError) {
          title = I18n.t("queries.errorRuntime");
        }
        return {
          title,
          message: error.message,
          hint: error.hint || "",
          line: error.line === undefined ? null : error.line,
          col: error.col === undefined ? null : error.col,
          snippet: error.snippet || "",
        };
      },

      /** Error panel with position, underlined snippet and hint. */
      showError(info) {
        const panel = document.getElementById("query-error");
        panel.textContent = "";
        const title = document.createElement("b");
        title.textContent = info.title;
        panel.appendChild(title);
        const message = document.createElement("div");
        message.textContent = info.message;
        panel.appendChild(message);
        if (info.line !== null && info.col !== null) {
          const position = document.createElement("div");
          position.className = "muted";
          position.textContent = I18n.t("queries.errorPosition", { line: info.line, col: info.col });
          panel.appendChild(position);
        }
        if (info.snippet) {
          const snippet = document.createElement("pre");
          snippet.textContent = info.snippet;
          panel.appendChild(snippet);
        }
        if (info.hint) {
          const hint = document.createElement("div");
          hint.textContent = I18n.t("misc.hint", { hint: info.hint });
          panel.appendChild(hint);
        }
        panel.hidden = false;
      },

      /** Shows the paginated result and the plan with times. */
      showResult(result) {
        UiQueries.lastResult = result;
        UiQueries.page = 0;
        UiQueries.selectedRow = null;
        UiQueries.updateCreateTableButton();
        UiQueries.renderResult();

        const plan = document.getElementById("query-plan");
        const stepsText = result.steps
          .map((step, index) => I18n.t("queries.planStep", { n: index + 1, label: step.label, rows: step.rows }))
          .join("; ");
        const msText = result.ms < 0.01 ? "<0.01" : result.ms.toFixed(2);
        plan.textContent = I18n.t("queries.planLine", { ms: msText, steps: stepsText });
        if (document.getElementById("dlg-csv").open) {
          UiQueries.renderCsv();
        }
      },

      /** Paints the current page of the result and its pagination bar. */
      renderResult() {
        const container = document.getElementById("query-result");
        const paginacion = document.getElementById("query-paginacion");
        container.textContent = "";
        const result = UiQueries.lastResult;
        if (!result) {
          paginacion.hidden = true;
          return;
        }
        paginacion.hidden = false;
        const info = Utils.pageInfo(result.rows.length, UiQueries.page, Settings.current.rowsPerPageQuery);
        UiQueries.page = info.page;
        document.getElementById("res-pag-info").textContent = info.text;
        document.getElementById("btn-res-pag-first").disabled = info.page === 0;
        document.getElementById("btn-res-pag-prev").disabled = info.page === 0;
        document.getElementById("btn-res-pag-next").disabled = info.page >= info.pages - 1;
        document.getElementById("btn-res-pag-last").disabled = info.page >= info.pages - 1;

        const box = document.createElement("div");
        box.className = "box-table";
        const grid = document.createElement("table");
        grid.className = "grid";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        result.columns.forEach((name) => {
          const th = document.createElement("th");
          th.textContent = name;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);

        const body = document.createElement("tbody");
        result.rows.slice(info.startIndex, info.endIndex).forEach((values, offset) => {
          const index = info.startIndex + offset;
          const tr = document.createElement("tr");
          tr.dataset.index = String(index);
          if (UiQueries.selectedRow === index) {
            tr.classList.add("row-selected");
          }
          values.forEach((value) => {
            const td = document.createElement("td");
            if (value === null) {
              td.className = "cell-null";
            } else if (typeof value === "number") {
              td.className = "count";
            }
            td.textContent = Utils.formatValue(value);
            tr.appendChild(td);
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
        box.appendChild(grid);
        container.appendChild(box);
      },

      /** Changes the page of the result (delta ±1). */
      changeResultPage(delta) {
        UiQueries.goToResultPage(UiQueries.page + delta);
      },

      /** Jumps to the first page of the result. */
      goToFirstResultPage() {
        UiQueries.goToResultPage(0);
      },

      /** Jumps to the last page of the result. */
      goToLastResultPage() {
        const result = UiQueries.lastResult;
        if (!result) {
          return;
        }
        const info = Utils.pageInfo(result.rows.length, 0, Settings.current.rowsPerPageQuery);
        UiQueries.goToResultPage(info.pages - 1);
      },

      /** Shows the given page of the result (it is clamped to the range). */
      goToResultPage(page) {
        if (!UiQueries.lastResult) {
          return;
        }
        UiQueries.page = page;
        UiQueries.renderResult();
      },

      /** Marks the given row of the result as selected (grey). */
      selectResultRow(index) {
        if (UiQueries.selectedRow === index) {
          return;
        }
        UiQueries.selectedRow = index;
        document.querySelectorAll("#query-result tbody tr.row-selected").forEach((row) => row.classList.remove("row-selected"));
        const row = document.querySelector(`#query-result tbody tr[data-index="${index}"]`);
        if (row) {
          row.classList.add("row-selected");
        }
      },

      /** Opens the window with the result as CSV (preview, copy or download).
       *  The «Export CSV…» buttons of the query and of the script call here. */
      openCsv(result, name, kind) {
        UiQueries.csvKind = kind || "query";
        UiQueries.csvResult = result || UiQueries.lastResult;
        const activeQuery = UiQueries.activeQueryOrNull();
        UiQueries.csvName = name || (UiQueries.csvKind === "scripts" ? "" : (activeQuery ? activeQuery.name : ""));
        UiQueries.renderCsv();
        const prefix = UiQueries.csvKind === "scripts" ? "scripts" : "queries";
        document.getElementById("dlg-csv-query").textContent = UiQueries.csvResult
          ? I18n.t(`${prefix}.csvDialogTitle`, { name: UiQueries.csvName, rows: UiQueries.csvResult.rows.length })
          : I18n.t(`${prefix}.csvNoResults`);
        document.getElementById("dlg-csv").showModal();
        setStatus(I18n.t("queries.csvStatus"));
      },

      /** Closes the CSV window when it is open. */
      closeCsv() {
        const dialog = document.getElementById("dlg-csv");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Enables the custom delimiter only with the «other» option. */
      syncCsvDelimiter() {
        const select = document.getElementById("csv-separador");
        document.getElementById("csv-separador-otro").disabled = select.value !== "otro";
        UiQueries.renderCsv();
      },

      /** Delimiter, header and decimal comma chosen to build the CSV. */
      readCsvConfig() {
        let delimiter = document.getElementById("csv-separador").value;
        if (delimiter === "tab") {
          delimiter = "\t";
        } else if (delimiter === "space") {
          delimiter = " ";
        } else if (delimiter === "otro") {
          delimiter = document.getElementById("csv-separador-otro").value.slice(0, 1) || ",";
        }
        return {
          delimiter,
          header: document.getElementById("csv-header").checked,
          decimalComma: document.getElementById("csv-decimal-comma").checked,
        };
      },

      /** Paints the CSV text of the last result in the box: every row of the
       *  result, so they can all be copied at once. */
      renderCsv() {
        const text = document.getElementById("query-csv-text");
        const warning = document.getElementById("query-csv-warning");
        const result = UiQueries.csvResult || UiQueries.lastResult;
        if (!result) {
          text.value = "";
          warning.textContent = I18n.t(UiQueries.csvKind === "scripts" ? "scripts.csvRunFirst" : "queries.csvRunFirst");
          return;
        }
        text.value = Utils.resultToCsv(result, UiQueries.readCsvConfig());
        warning.textContent = I18n.t("misc.rowsCountDot", { count: result.rows.length });
      },

      /** Copies the CSV text to the clipboard (or leaves it selected). */
      async copyCsv() {
        const text = document.getElementById("query-csv-text");
        if (text.value === "") {
          setStatus(I18n.t("queries.csvNothingToCopy"));
          return;
        }
        try {
          await navigator.clipboard.writeText(text.value);
          setStatus(I18n.t("queries.csvCopied"));
          return;
        } catch (err) {
          // Without clipboard permission: it is selected so it can be copied with Ctrl+C.
        }
        text.focus();
        text.select();
        setStatus(I18n.t("queries.csvCopyManual"));
      },

      /** Downloads the whole result to a CSV file (the system window when
       *  available; otherwise a download) with the settings of the window:
       *  delimiter, header and decimal comma. It carries a BOM for Excel. */
      async downloadCsv() {
        const result = UiQueries.csvResult || UiQueries.lastResult;
        if (!result) {
          setStatus(I18n.t(UiQueries.csvKind === "scripts" ? "scripts.csvRunBeforeDownload" : "queries.csvRunBeforeDownload"));
          return;
        }
        const buildCsv = () => "\uFEFF" + Utils.resultToCsv(result, UiQueries.readCsvConfig());
        const fileName = `${Utils.slugify(UiQueries.csvName || "") || "query"}.csv`;
        if (typeof window.showSaveFilePicker === "function") {
          try {
            const handle = await window.showSaveFilePicker({
              suggestedName: fileName,
              types: [{ description: I18n.t("queries.csvFileType"), accept: { "text/csv": [".csv"] } }],
            });
            await Busy.run(I18n.t("busy.exportingCsv"), async () => {
              const writable = await handle.createWritable();
              try {
                await writable.write(buildCsv());
                await writable.close();
              } catch (err) {
                try {
                  await writable.abort();
                } catch (ignored) {
                  // The stream may already be closed: the interesting error is the one above.
                }
                throw err;
              }
            });
            setStatus(I18n.t("queries.csvSavedAs", { name: handle.name, rows: result.rows.length }));
            return;
          } catch (err) {
            if (err && err.name === "AbortError") {
              setStatus(I18n.t("misc.downloadCancelled"));
              return;
            }
          }
        }
        await Busy.run(I18n.t("busy.exportingCsv"), () => {
          Utils.downloadText(fileName, buildCsv(), "text/csv");
        });
        setStatus(I18n.t("queries.csvDownloaded", { name: fileName, rows: result.rows.length }));
      },
    };

