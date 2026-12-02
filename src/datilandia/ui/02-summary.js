/* datilandia · ui · 02-summary (index.html 21907-22153) */
"use strict";

    /* =====================================================================
       6b · PROJECT SUMMARY
       Pressing the sidebar «Tables» or «Queries» title opens on the right the
       full list with the properties of each item.
       ===================================================================== */

    const UiSummary = {
      /** Repaints the summary only when it is the view on screen. */
      renderIfVisible() {
        if (Ui.state.view === "tables" || Ui.state.view === "queries") {
          UiSummary.render();
        }
      },

      /** Repaints both summaries. */
      render() {
        UiSummary.renderTables();
        UiSummary.renderQueries();
      },

      /** Opens one of the summary views ("tables" or "queries"). */
      show(view) {
        Ui.showView(view);
        if (view === "tables") {
          setStatus(I18n.t("summary.tablesStatus", { count: Store.project.tables.length }));
          return;
        }
        setStatus(I18n.t("summary.queriesStatus", { count: Store.project.queries.length }));
      },

      /** Wires the sidebar titles and the rows of the summaries. */
      bind() {
        document.getElementById("btn-summary-tables").addEventListener("click", () => UiSummary.show("tables"));
        document.getElementById("btn-summary-queries").addEventListener("click", () => UiSummary.show("queries"));
        document.getElementById("btn-show-tables-structure").addEventListener("click", () => UiSummary.openTablesStructure());
        document.getElementById("btn-close-tables-structure").addEventListener("click", () => UiSummary.closeTablesStructure());
        document.getElementById("dlg-tables-structure").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiSummary.closeTablesStructure();
          }
        });
        document.getElementById("btn-download-tables-structure").addEventListener("click", () => UiSummary.downloadTablesStructure());
        document.getElementById("table-summary-tables").addEventListener("click", (event) => {
          const row = event.target.closest("tr[data-table]");
          if (row) {
            Ui.selectTable(row.dataset.table);
          }
        });
        document.getElementById("table-summary-queries").addEventListener("click", (event) => {
          const row = event.target.closest("tr[data-query]");
          if (row) {
            UiQueries.select(row.dataset.query);
          }
        });
      },

      /** Structure of every table of the project, in project order. */
      tablesStructure() {
        return Store.project.tables.map((table) => Ui.structure(table));
      },

      /** Opens the window with the structure of every table as JSON. */
      openTablesStructure() {
        const tables = Store.project.tables;
        if (tables.length === 0) {
          setStatus(I18n.t("summary.noTables"));
          return;
        }
        document.getElementById("tables-structure-json-text").value = JSON.stringify(UiSummary.tablesStructure(), null, 2);
        const dialog = document.getElementById("dlg-tables-structure");
        if (!dialog.open) {
          dialog.showModal();
        }
        setStatus(I18n.t("summary.tablesStructureHint", { count: tables.length }));
      },

      /** Closes the tables-structure window when it is open. */
      closeTablesStructure() {
        const dialog = document.getElementById("dlg-tables-structure");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Downloads the structure of every table of the project as one JSON file. */
      downloadTablesStructure() {
        const tables = Store.project.tables;
        if (tables.length === 0) {
          setStatus(I18n.t("summary.noTables"));
          return;
        }
        const base = Utils.slugify(Store.project.name) || I18n.t("project.defaultFileName");
        const fileName = `${base}_${I18n.t("summary.tablesStructureFileName")}.json`;
        Utils.downloadText(fileName, JSON.stringify(UiSummary.tablesStructure(), null, 2));
        setStatus(I18n.t("summary.tablesStructureDownloaded", { count: tables.length, name: fileName }));
      },

      /** Fields of the table with their type, one per line ("name: type"). */
      fieldList(table) {
        if (table.fields.length === 0) {
          return "—";
        }
        return table.fields.map((field) => `${field.name}: ${field.type}`).join("\n");
      },

      /** Auto-increment ID field of the table and the number up next. */
      idFieldText(table) {
        return table.idField ? I18n.t("summary.idFieldText", { field: table.idField, next: table.nextId }) : "—";
      },

      /** What test mode checks for that query. */
      assertText(query) {
        const expected = query.assert;
        if (!expected) {
          return "no";
        }
        const partes = [];
        if (expected.columns) {
          partes.push(I18n.t("misc.columnsCount", { count: expected.columns.length }));
        }
        if (expected.rows) {
          partes.push(I18n.t("misc.rowsCount", { count: expected.rows.length }));
        }
        if (expected.rowCount !== null && expected.rowCount !== undefined) {
          partes.push(`rowCount ${expected.rowCount}`);
        }
        if (expected.ignoreOrder) {
          partes.push(I18n.t("summary.ignoreOrder"));
        }
        return partes.length === 0 ? I18n.t("misc.yes") : partes.join(" · ");
      },

      /** Result of the last test battery, when it has been run. */
      testText(query) {
        const report = UiTests.lastReport;
        const item = report
          ? report.results.find((result) => result.name === query.name && (result.kind || "query") === "query")
          : null;
        if (!item) {
          return "—";
        }
        const rows = item.rows === null ? I18n.t("misc.noResult") : I18n.t("misc.rowsCount", { count: item.rows });
        return `${ProjectTests.statusLabel(item.status)} · ${rows}`;
      },

      /** Paints a summary table (header + clickable rows). */
      fillGrid(grid, headers, rows) {
        grid.textContent = "";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        headers.forEach((label) => {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);
        const body = document.createElement("tbody");
        rows.forEach((row) => {
          const tr = document.createElement("tr");
          tr.setAttribute(row.attribute, row.key);
          tr.title = I18n.t("summary.openItem", { name: row.key });
          row.cells.forEach((cell) => {
            const td = document.createElement("td");
            td.textContent = cell.text;
            if (cell.className) {
              td.className = cell.className;
            }
            tr.appendChild(td);
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
      },

      /** Every table of the project with its properties. */
      renderTables() {
        const tables = Store.project.tables;
        const rows = tables.map((table) => ({
          key: table.name,
          attribute: "data-table",
          cells: [
            { text: table.name },
            { text: table.description || "—", className: "long" },
            { text: table.folder || "—" },
            { text: I18n.t("misc.rowsCount", { count: table.rows.length }) },
            { text: UiSummary.idFieldText(table) },
            { text: UiSummary.fieldList(table), className: "long fields" },
          ],
        }));
        UiSummary.fillGrid(
          document.getElementById("table-summary-tables"),
          [I18n.t("summary.columnTable"), I18n.t("misc.description"), I18n.t("summary.folder"),
            I18n.t("summary.columnRecords"), I18n.t("summary.columnIdField"), I18n.t("misc.fields")],
          rows,
        );
        document.getElementById("btn-show-tables-structure").disabled = tables.length === 0;
        document.getElementById("btn-download-tables-structure").disabled = tables.length === 0;
        document.getElementById("summary-tables-info").textContent = tables.length === 0
          ? I18n.t("summary.noTables")
          : I18n.t("summary.tablesInfo", { count: tables.length });
      },

      /** Which queries this one reads as a table and which ones read it (one
       *  line per direction; «—» when there are none). */
      viewsText(query) {
        const partes = [];
        const sources = ProjectGraph.sourcesOf(Store.project, "query", query.name);
        if (sources.length > 0) {
          partes.push(I18n.t("summary.reads", { names: Ui.refList(sources) }));
        }
        const dependents = ProjectGraph.dependentsOf(Store.project, "query", query.name);
        if (dependents.length > 0) {
          partes.push(I18n.t("summary.readBy", { names: Ui.refList(dependents) }));
        }
        return partes.length === 0 ? "—" : partes.join("\n");
      },

      /** Every query of the project with its properties. */
      renderQueries() {
        const queries = Store.project.queries;
        const usage = SqlViews.usage(Store.project);
        const rows = queries.map((query) => ({
          key: query.name,
          attribute: "data-query",
          cells: [
            { text: query.name },
            { text: query.description || "—", className: "long" },
            { text: query.folder ? Model.folderPath(Store.project, query.folder, "queries") : "—" },
            { text: UiSummary.viewsText(query, usage), className: "long views" },
            { text: UiSummary.assertText(query) },
            { text: UiSummary.testText(query) },
            { text: query.sql.trim().replace(/\s+/g, " "), className: "long" },
          ],
        }));
        UiSummary.fillGrid(
          document.getElementById("table-summary-queries"),
          [I18n.t("summary.columnQuery"), I18n.t("misc.description"), I18n.t("summary.folder"),
            I18n.t("summary.columnViews"), "Assert", I18n.t("summary.columnTests"), "SQL"],
          rows,
        );
        document.getElementById("summary-queries-info").textContent = queries.length === 0
          ? I18n.t("summary.noQueries")
          : I18n.t("summary.queriesInfo", { count: queries.length });
      },
    };

