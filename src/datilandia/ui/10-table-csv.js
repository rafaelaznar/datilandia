/* datilandia · ui · 10-table-csv (index.html 25296-25463) */
"use strict";

    /* =====================================================================
       7c · TABLE DATA AS CSV
       The «Export CSV…» button of a table opens its data as CSV text, to copy
       or download it, just like the result of a query.
       ===================================================================== */

    const UiTableCsv = {
      /** Wires the button of the table view and the window controls. */
      bind() {
        document.getElementById("btn-export-csv-table").addEventListener("click", () => UiTableCsv.open());
        document.getElementById("btn-close-table-csv").addEventListener("click", () => UiTableCsv.close());
        document.getElementById("dlg-table-csv").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiTableCsv.close();
          }
        });
        document.getElementById("btn-copiar-table-csv").addEventListener("click", () => UiTableCsv.copy());
        document.getElementById("btn-descargar-table-csv").addEventListener("click", () => UiTableCsv.download());
        document.getElementById("table-csv-separador").addEventListener("change", () => UiTableCsv.syncDelimiter());
        document.getElementById("table-csv-separador-otro").addEventListener("input", () => UiTableCsv.render());
      },

      /** Data of the active table as { name, columns, rows }. */
      tableResult() {
        const table = Model.findTable(Store.project, Ui.state.activeTable);
        if (!table) {
          return null;
        }
        const columns = table.fields.map((field) => field.name);
        return {
          name: table.name,
          columns,
          rows: table.rows.map((row) => columns.map((column) => row[column])),
        };
      },

      /** Opens the window with the data of the active table as CSV. */
      open() {
        const result = UiTableCsv.tableResult();
        if (!result) {
          return;
        }
        const exp = Settings.current.exportCsv;
        document.getElementById("table-csv-separador").value = exp.delimiter;
        document.getElementById("table-csv-separador-otro").value = exp.customDelimiter;
        document.getElementById("table-csv-header").checked = exp.header;
        document.getElementById("table-csv-decimal-comma").checked = exp.decimalComma;
        UiTableCsv.syncDelimiter();
        document.getElementById("dlg-table-csv-table").textContent = I18n.t("tableCsv.title", { name: result.name, rows: result.rows.length });
        const dialog = document.getElementById("dlg-table-csv");
        if (!dialog.open) {
          dialog.showModal();
        }
        setStatus(I18n.t("tableCsv.status"));
      },

      /** Closes the window when it is open. */
      close() {
        const dialog = document.getElementById("dlg-table-csv");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Enables the custom delimiter only with the «other» option. */
      syncDelimiter() {
        const select = document.getElementById("table-csv-separador");
        document.getElementById("table-csv-separador-otro").disabled = select.value !== "otro";
        UiTableCsv.render();
      },

      /** Delimiter, header and decimal comma chosen to build the CSV. */
      readConfig() {
        let delimiter = document.getElementById("table-csv-separador").value;
        if (delimiter === "tab") {
          delimiter = "\t";
        } else if (delimiter === "space") {
          delimiter = " ";
        } else if (delimiter === "otro") {
          delimiter = document.getElementById("table-csv-separador-otro").value.slice(0, 1) || ",";
        }
        return {
          delimiter,
          header: document.getElementById("table-csv-header").checked,
          decimalComma: document.getElementById("table-csv-decimal-comma").checked,
        };
      },

      /** Paints the CSV text of the table in the box: every row of the table,
       *  so they can all be copied at once. */
      render() {
        const text = document.getElementById("table-csv-text");
        const warning = document.getElementById("table-csv-warning");
        const result = UiTableCsv.tableResult();
        if (!result) {
          text.value = "";
          warning.textContent = I18n.t("tableCsv.tableGone");
          return;
        }
        text.value = Utils.resultToCsv(result, UiTableCsv.readConfig());
        warning.textContent = I18n.t("misc.rowsCountDot", { count: result.rows.length });
      },

      /** Copies the CSV text to the clipboard (or leaves it selected). */
      async copy() {
        const text = document.getElementById("table-csv-text");
        if (text.value === "") {
          setStatus(I18n.t("tableCsv.nothingToCopy"));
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

      /** Downloads the whole table to a CSV file (the system window when
       *  available; otherwise a download) with the settings of the window. */
      async download() {
        const result = UiTableCsv.tableResult();
        if (!result) {
          setStatus(I18n.t("tableCsv.tableGone"));
          return;
        }
        const buildCsv = () => "\uFEFF" + Utils.resultToCsv(result, UiTableCsv.readConfig());
        const fileName = `${Utils.slugify(result.name) || "tabla"}.csv`;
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
            setStatus(I18n.t("tableCsv.savedAs", { name: handle.name, rows: result.rows.length }));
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
        setStatus(I18n.t("tableCsv.downloaded", { name: fileName, rows: result.rows.length }));
      },
    };

