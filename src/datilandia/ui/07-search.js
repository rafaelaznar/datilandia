/* datilandia · ui · 07-search (index.html 23110-23330) */
"use strict";

    /* =====================================================================
       6e · SEARCH AND REPLACE WINDOW
       Searches the active table (the whole table or one column) and replaces
       every occurrence, with a confirmation first.
       ===================================================================== */
    const UiSearch = {
      /** Cap of matches that are listed (the rest are still counted). */
      MAX_Rows: 500,

      /** Wires the buttons of the table view and the controls of the dialogue. */
      bind() {
        document.getElementById("btn-search").addEventListener("click", () => UiSearch.open("search"));
        document.getElementById("btn-replace").addEventListener("click", () => UiSearch.open("replace"));
        document.getElementById("btn-close-search").addEventListener("click", () => UiSearch.close());
        document.getElementById("btn-replace-all").addEventListener("click", () => UiSearch.replaceAll());
        ["search-patron", "search-mayusculas"].forEach((id) => {
          document.getElementById(id).addEventListener("input", () => UiSearch.refresh());
        });
        document.getElementById("search-column").addEventListener("change", () => UiSearch.refresh());
        document.getElementById("search-results").addEventListener("click", (event) => {
          const row = event.target.closest("tr[data-row]");
          if (row) {
            UiSearch.goToMatch(Number(row.dataset.row), row.dataset.field);
          }
        });
      },

      /** Opens the window in search or replace mode on the active table. */
      open(mode) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          setStatus(I18n.t("find.noTable"));
          return;
        }
        UiSearch.fillColumns(table);
        document.getElementById("dlg-search-titulo").textContent = mode === "replace"
          ? I18n.t("find.replaceTitle")
          : I18n.t("find.searchTitle");
        document.getElementById("dlg-search-table").textContent =
          I18n.t("find.tableSummary", { table: table.name, rows: table.rows.length, fields: table.fields.length });
        document.getElementById("search-replacement-row").hidden = mode !== "replace";
        const dialog = document.getElementById("dlg-search");
        if (!dialog.open) {
          dialog.showModal();
        }
        UiSearch.refresh();
        const patron = document.getElementById("search-patron");
        patron.focus();
        patron.select();
        setStatus(mode === "replace"
          ? I18n.t("find.replaceStatus")
          : I18n.t("find.searchStatus"));
      },

      /** Closes the search window when it is open. */
      close() {
        const dialog = document.getElementById("dlg-search");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Search options chosen in the window. */
      options() {
        return { matchCase: document.getElementById("search-mayusculas").checked };
      },

      /** Fills the column selector with every field of the table. */
      fillColumns(table) {
        const select = document.getElementById("search-column");
        const previous = select.value;
        select.textContent = "";
        [{ name: "", label: I18n.t("find.allColumns") }]
          .concat(table.fields.map((field) => ({ name: field.name, label: field.name })))
          .forEach((option) => {
            const item = document.createElement("option");
            item.value = option.name;
            item.textContent = option.label;
            select.appendChild(item);
          });
        select.value = table.fields.some((field) => field.name === previous) ? previous : "";
      },

      /** Recomputes the matches and repaints the list and the summary. */
      refresh() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const pattern = document.getElementById("search-patron").value;
        const column = document.getElementById("search-column").value;
        const cells = Search.find(table, pattern, column, UiSearch.options());
        document.getElementById("search-summary").textContent = UiSearch.summary(cells);
        UiSearch.render(cells, pattern);
      },

      /** Summary sentence of the matches found. */
      summary(cells) {
        if (cells.length === 0) {
          return I18n.t("find.noMatches");
        }
        const matches = cells.reduce((total, cell) => total + cell.count, 0);
        const rows = new Set(cells.map((cell) => cell.index)).size;
        const fields = new Set(cells.map((cell) => cell.field)).size;
        const recorte = cells.length > UiSearch.MAX_Rows
          ? I18n.t("find.firstShown", { max: UiSearch.MAX_Rows })
          : "";
        return I18n.t("find.summary", { matches: matches, cells: cells.length, rows: rows, fields: fields, cut: recorte });
      },

      /** Paints the list of matches (one row per cell). */
      render(cells, pattern) {
        const grid = document.getElementById("search-results");
        grid.textContent = "";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        [I18n.t("misc.row"), I18n.t("misc.field"), I18n.t("misc.value"), I18n.t("find.matchesColumn")].forEach((label) => {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);

        const body = document.createElement("tbody");
        if (cells.length === 0) {
          const row = document.createElement("tr");
          const cell = document.createElement("td");
          cell.colSpan = 4;
          cell.className = "muted";
          cell.textContent = pattern === ""
            ? I18n.t("find.emptySearch")
            : I18n.t("find.noMatches");
          row.appendChild(cell);
          body.appendChild(row);
        }
        cells.slice(0, UiSearch.MAX_Rows).forEach((match) => {
          const row = document.createElement("tr");
          row.dataset.row = String(match.index);
          row.dataset.field = match.field;
          row.title = I18n.t("find.goToCell", { row: match.index + 1, field: match.field });
          row.appendChild(UiSearch.textCell(String(match.index + 1)));
          row.appendChild(UiSearch.textCell(match.field, "mono"));
          row.appendChild(UiSearch.valueCell(match.value, pattern));
          row.appendChild(UiSearch.textCell(String(match.count)));
          body.appendChild(row);
        });
        grid.appendChild(body);
      },

      /** Plain text cell, with its class when given. */
      textCell(text, className) {
        const cell = document.createElement("td");
        cell.textContent = text;
        if (className) {
          cell.className = className;
        }
        return cell;
      },

      /** Cell of the value with the matches highlighted and the whole value in
       *  the title. */
      valueCell(value, pattern) {
        const cell = UiSearch.textCell("", "value");
        cell.title = String(value);
        Search.segments(value, pattern, UiSearch.options()).forEach((segment) => {
          if (!segment.match) {
            cell.appendChild(document.createTextNode(segment.text));
            return;
          }
          const mark = document.createElement("mark");
          mark.textContent = segment.text;
          cell.appendChild(mark);
        });
        return cell;
      },

      /** Replaces every match, with a confirmation first. */
      async replaceAll() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const pattern = document.getElementById("search-patron").value;
        const column = document.getElementById("search-column").value;
        const options = UiSearch.options();
        if (Search.compile(pattern, options) === null) {
          setStatus(I18n.t("find.emptyReplace"));
          return;
        }
        // The auto-increment ID field is searched but not replaced: its cells
        // are left out of the count and of the confirmation.
        const found = Search.find(table, pattern, column, options);
        const writable = new Set(Search.writableFields(table, column).map((field) => field.name));
        const cells = found.filter((cell) => writable.has(cell.field));
        if (cells.length === 0) {
          setStatus(found.length > 0
            ? I18n.t("find.idFieldSkipped", { field: table.idField })
            : I18n.t("find.nothingToReplace"));
          return;
        }
        const matches = cells.reduce((total, cell) => total + cell.count, 0);
        const alcance = column ? I18n.t("find.scopeColumn", { column: column }) : I18n.t("find.scopeTable");
        if (!(await Dialogs.confirm(I18n.t("find.confirmReplace", { matches: matches, cells: cells.length, scope: alcance, table: table.name })))) {
          return;
        }
        const replacement = document.getElementById("search-replacement").value;
        const result = Search.replace(table, pattern, replacement, column, options);
        UiProject.markDirty();
        Ui.renderAll();
        UiSearch.refresh();
        setStatus(I18n.t("find.replaced", { matches: result.count, cells: result.cells.length, rows: result.rows.length, fields: result.fields.length }));
      },

      /** Closes the window and puts the focus on the cell of that match. */
      goToMatch(index, field) {
        UiSearch.close();
        Ui.goToCell(index, field);
      },
    };

