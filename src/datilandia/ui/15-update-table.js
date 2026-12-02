/* datilandia · ui · 15-update-table (index.html 26831-27111) */
"use strict";

    /* =====================================================================
       8c · UPDATE TABLE (replace its data from an import)
       Like importing data, but the rows read replace every row of the active
       table. The table, its fields, its foreign keys and the queries that use
       it are kept; the number of fields, their names (with a header) and the
       types must match. The existing data is warned about before deleting it.
       ===================================================================== */

    const UiUpdateTable = {
      /** Name of the table being updated (null when the window is closed). */
      tableName: null,

      /** Wires the window controls. */
      bind() {
        document.getElementById("btn-update-table").addEventListener("click", () => UiUpdateTable.open());
        document.getElementById("btn-close-update").addEventListener("click", () => UiUpdateTable.close());
        document.getElementById("dlg-update-table").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiUpdateTable.close();
          }
        });
        document.getElementById("btn-update-files").addEventListener("click", () => {
          document.getElementById("update-files").click();
        });
        document.getElementById("update-files").addEventListener("change", (event) => {
          UiUpdateTable.handleFiles(event.target.files);
        });
        document.getElementById("update-separador").addEventListener("change", () => UiUpdateTable.syncCustomDelimiter());
        document.getElementById("btn-update-apply").addEventListener("click", () => UiUpdateTable.applyPastedWithWait());
        document.getElementById("update-pasted").addEventListener("keydown", (event) => {
          if (event.ctrlKey && event.key === "Enter") {
            event.preventDefault();
            UiUpdateTable.applyPastedWithWait();
          }
        });
      },

      /** Opens the window for the active table. */
      open() {
        const table = Model.findTable(Store.project, Ui.state.activeTable);
        if (!table) {
          return;
        }
        UiUpdateTable.tableName = table.name;
        document.getElementById("update-table-name").textContent = table.name;
        const imp = Settings.current.importCsv;
        document.getElementById("update-separador").value = imp.delimiter;
        document.getElementById("update-separador-otro").value = imp.customDelimiter;
        document.getElementById("update-header").checked = imp.header;
        document.getElementById("update-omitir").checked = imp.skipInvalid;
        UiUpdateTable.syncCustomDelimiter();
        document.getElementById("update-pasted").value = "";
        document.getElementById("update-log").textContent = "";
        const dialog = document.getElementById("dlg-update-table");
        if (!dialog.open) {
          dialog.showModal();
        }
        document.getElementById("update-pasted").focus();
        setStatus(I18n.t("updateTable.status", { name: table.name }));
      },

      /** Closes the window. */
      close() {
        const dialog = document.getElementById("dlg-update-table");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Enables the custom delimiter field only with the «other» option. */
      syncCustomDelimiter() {
        const select = document.getElementById("update-separador");
        document.getElementById("update-separador-otro").disabled = select.value !== "otro";
      },

      /** Reads the import settings chosen in the window. */
      readConfig() {
        return {
          delimiter: document.getElementById("update-separador").value,
          customDelimiter: document.getElementById("update-separador-otro").value,
          header: document.getElementById("update-header").checked,
          skipInvalid: document.getElementById("update-omitir").checked,
        };
      },

      /** Reads the chosen file and updates the table from it. */
      async handleFiles(files) {
        const input = document.getElementById("update-files");
        if (!files || files.length === 0) {
          return;
        }
        const file = files[0];
        input.value = "";
        const config = Object.assign({}, UiUpdateTable.readConfig(), { infer: false });
        const parsed = await Busy.run(I18n.t("busy.updatingTable"), () => Importer.readFile(file, config));
        UiUpdateTable.applyParsed(parsed, file.name, config);
      },

      /** Updates the table from the text pasted in the box. */
      async applyPasted() {
        const textarea = document.getElementById("update-pasted");
        const text = textarea.value.trim();
        if (text === "") {
          await Dialogs.alert(I18n.t("importPanel.emptyPaste"));
          textarea.focus();
          return;
        }
        UiUpdateTable.applyText(text, I18n.t("importPanel.pastedData"), "auto", () => {
          textarea.value = "";
        });
      },

      /** Same as applyPasted, behind the waiting window. Kept apart so the
       *  self-tests can still drive the synchronous method directly. */
      async applyPastedWithWait() {
        const textarea = document.getElementById("update-pasted");
        if (textarea.value.trim() === "") {
          await UiUpdateTable.applyPasted();
          return;
        }
        await Busy.run(I18n.t("busy.updatingTable"), () => UiUpdateTable.applyPasted());
      },

      /** Parses the text and opens the window with the types of its columns. */
      applyText(text, fileName, format, onDone) {
        const config = UiUpdateTable.readConfig();
        const parsed = Importer.parseText(text, { config: Object.assign({}, config, { infer: false }), format });
        return UiUpdateTable.applyParsed(parsed, fileName, config, onDone);
      },

      /** Checks the read data and opens the window with the types of the
       *  columns; applying it replaces every row. Returns false only when the
       *  data cannot be applied at all (then nothing is opened). */
      applyParsed(parsed, fileName, config = UiUpdateTable.readConfig(), onDone) {
        const table = Model.findTable(Store.project, UiUpdateTable.tableName);
        if (!table) {
          UiUpdateTable.close();
          return false;
        }
        if (!parsed.ok) {
          UiUpdateTable.showLog(parsed.errors, parsed.skipped, fileName);
          setStatus(I18n.t("updateTable.failed", { name: table.name }));
          return false;
        }
        const layout = UiUpdateTable.layout(table, parsed, config);
        if (!layout.ok) {
          UiUpdateTable.showLog(layout.errors, parsed.skipped, fileName);
          setStatus(I18n.t("updateTable.failed", { name: table.name }));
          return false;
        }
        UiUpdateTable.askTypes(table, parsed, layout, fileName, onDone);
        return true;
      },

      /** Fields of the table that the read data fills, in the order of its
       *  columns, and whether the auto-numbered ID comes in the data.
       *  Returns { ok, errors, expected, idIncluded }. */
      layout(table, parsed, config) {
        const idField = table.idField;
        let idIncluded = true;
        if (idField) {
          if (parsed.format === "JSON" || config.header) {
            idIncluded = parsed.fields.some((item) => item.name === idField);
          } else {
            idIncluded = parsed.fields.length !== table.fields.length - 1;
          }
        }
        const expected = idIncluded ? table.fields.slice() : table.fields.filter((field) => field.name !== idField);
        const errors = [];
        if (parsed.fields.length !== expected.length) {
          errors.push(I18n.t(idField ? "updateTable.fieldCountMismatchId" : "updateTable.fieldCountMismatch", {
            expected: table.fields.length,
            optional: expected.length,
            id: idField,
            found: parsed.fields.length,
          }));
          return { ok: false, errors, expected, idIncluded };
        }
        if (parsed.format === "JSON") {
          const missing = expected.filter((field) => !parsed.fields.some((item) => item.name === field.name));
          const extra = parsed.fields.filter((item) => !table.fields.some((field) => field.name === item.name));
          if (missing.length > 0) {
            errors.push(I18n.t("updateTable.fieldsMissing", { fields: missing.map((field) => field.name).join(", ") }));
          }
          if (extra.length > 0) {
            errors.push(I18n.t("updateTable.fieldsExtra", { fields: extra.map((item) => item.name).join(", ") }));
          }
        } else if (config.header) {
          const pairs = [];
          parsed.fields.forEach((item, index) => {
            const field = expected[index];
            if (field && item.name !== field.name) {
              pairs.push(I18n.t("updateTable.namePair", { position: index + 1, expected: field.name, found: item.name }));
            }
          });
          if (pairs.length > 0) {
            errors.push(I18n.t("updateTable.headerMismatch", { fields: pairs.join(", ") }));
          }
        }
        return { ok: errors.length === 0, errors, expected, idIncluded };
      },

      /** Opens the window with the type of every column: the one of its field
       *  by default, the detected one to change it. */
      askTypes(table, parsed, layout, fileName, onDone) {
        const detected = Importer.detectTypes(parsed);
        const current = detected.map((type, index) => layout.expected[index].type);
        UiUpdateTable.close();
        UiImportTypes.open({
          fileName,
          parsed,
          types: detected,
          current,
          note: layout.idIncluded ? null : I18n.t("importTypes.autoId", { field: table.idField, rows: parsed.rows.length }),
          onApply: (types) => UiUpdateTable.replace(table, parsed, layout, types, fileName, onDone),
        });
      },

      /** Replaces every row of the table with the read data stored in the
       *  types chosen, after confirming the loss of the current data. */
      async replace(table, parsed, layout, types, fileName, onDone) {
        const converted = Importer.withTypes(parsed, types);
        if (!converted.ok) {
          UiUpdateTable.showLog(converted.errors, parsed.skipped, fileName);
          setStatus(I18n.t("updateTable.failed", { name: table.name }));
          return;
        }
        const rows = converted.rows.map((values, index) => {
          const row = {};
          if (!layout.idIncluded) {
            row[table.idField] = index + 1;
          }
          layout.expected.forEach((field, position) => {
            row[field.name] = Array.isArray(values) ? values[position] : values[field.name];
          });
          return row;
        });
        // Warning before removing the data that is already there.
        if (!(await Dialogs.confirm(I18n.t("updateTable.confirm", { name: table.name, rows: table.rows.length, newRows: rows.length })))) {
          setStatus(I18n.t("updateTable.cancelled"));
          return;
        }
        table.rows = rows;
        layout.expected.forEach((field, position) => {
          field.type = types[position];
        });
        if (table.idField) {
          table.nextId = computeNextId(table.rows, table.idField);
        }
        UiProject.markDirty();
        UiUpdateTable.close();
        Ui.renderAll();
        setStatus(I18n.t("updateTable.done", { name: table.name, rows: table.rows.length }));
        if (onDone) {
          onDone();
        }
      },

      /** Paints the report of a failed update (or a read error). */
      showLog(errors, skipped, fileName) {
        const log = document.getElementById("update-log");
        log.textContent = "";
        const head = document.createElement("div");
        head.className = "row-log log-err";
        head.textContent = I18n.t("updateTable.reportFail", { file: fileName, count: errors.length });
        log.appendChild(head);
        errors.forEach((message) => {
          const detail = document.createElement("div");
          detail.className = "detail-err";
          detail.textContent = `• ${message}`;
          log.appendChild(detail);
        });
        (skipped || []).forEach((message) => {
          const detail = document.createElement("div");
          detail.className = "detail-err";
          detail.textContent = `• ${message}`;
          log.appendChild(detail);
        });
      },
    };

