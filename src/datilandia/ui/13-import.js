/* datilandia · ui · 13-import (index.html 26481-26664) */
"use strict";

    /* =====================================================================
       8 · IMPORT UI
       Importer settings, file selection and report log.
       ===================================================================== */

    const UiImport = {
      /** Wires the import panel. */
      bind() {
        document.getElementById("btn-import-files").addEventListener("click", () => {
          document.getElementById("import-files").click();
        });
        document.getElementById("import-files").addEventListener("change", (event) => {
          UiImport.handleFiles(event.target.files);
        });
        document.getElementById("import-separador").addEventListener("change", () => UiImport.syncCustomDelimiter());
        document.getElementById("btn-import-pegar").addEventListener("click", () => UiImport.importPasted());
        document.getElementById("import-pasted").addEventListener("keydown", (event) => {
          if (event.ctrlKey && event.key === "Enter") {
            event.preventDefault();
            UiImport.importPasted();
          }
        });
      },

      /** Enables the custom delimiter field only with the «other» option. */
      syncCustomDelimiter() {
        const select = document.getElementById("import-separador");
        document.getElementById("import-separador-otro").disabled = select.value !== "otro";
      },

      /** Reads the settings chosen in the panel. */
      readConfig() {
        return {
          delimiter: document.getElementById("import-separador").value,
          customDelimiter: document.getElementById("import-separador-otro").value,
          header: document.getElementById("import-header").checked,
          skipInvalid: document.getElementById("import-omitir").checked,
        };
      },

      /** Asks for the type of every column and creates the table with them.
       *  Returns the report, or null when the window is cancelled. */
      askTypes(parsed, options) {
        return new Promise((resolve) => {
          UiImportTypes.open({
            fileName: options.fileName,
            parsed,
            types: Importer.detectTypes(parsed),
            current: null,
            note: null,
            onApply: (types) => resolve(Importer.importParsed(Store.project, parsed, { ...options, fieldTypes: types })),
            onCancel: () => resolve(null),
          });
        });
      },

      /** Imports the chosen files, asking for the types of each one. */
      async handleFiles(files) {
        const input = document.getElementById("import-files");
        if (!files || files.length === 0) {
          return;
        }
        const chosen = Array.from(files);
        input.value = "";
        const reports = [];
        for (const file of chosen) {
          const config = Object.assign({}, UiImport.readConfig(), { infer: false });
          const parsed = await Busy.run(I18n.t("importPanel.importingFiles", { count: 1 }), () => Importer.readFile(file, config));
          if (!parsed.ok) {
            reports.push({
              fileName: file.name,
              table: null,
              rows: 0,
              ok: false,
              errors: parsed.errors,
              skipped: parsed.skipped,
              format: parsed.format,
            });
            continue;
          }
          const report = await UiImport.askTypes(parsed, {
            fileName: file.name,
            baseName: Importer.tableNameFromFile(file.name),
            format: parsed.format,
          });
          if (report) {
            reports.push(report);
          }
        }
        UiImport.afterImport(reports);
      },

      /** Imports the text pasted in the box (CSV or JSON, self-detected),
       *  asking first for the type of each column. */
      async importPasted() {
        const textarea = document.getElementById("import-pasted");
        const text = textarea.value.trim();
        if (text === "") {
          await Dialogs.alert(I18n.t("importPanel.emptyPaste"));
          textarea.focus();
          return;
        }
        const nameInput = document.getElementById("import-name");
        const config = Object.assign({}, UiImport.readConfig(), { infer: false });
        const fileName = I18n.t("importPanel.pastedData");
        const parsed = Importer.parseText(text, { config, format: "auto" });
        if (!parsed.ok) {
          UiImport.afterImport([{
            fileName,
            table: null,
            rows: 0,
            ok: false,
            errors: parsed.errors,
            skipped: parsed.skipped,
            format: parsed.format,
          }]);
          return;
        }
        UiImportTypes.open({
          fileName,
          parsed,
          types: Importer.detectTypes(parsed),
          current: null,
          note: null,
          onApply: (types) => {
            const report = Importer.importParsed(Store.project, parsed, {
              fileName,
              baseName: nameInput.value,
              config,
              format: parsed.format,
              fieldTypes: types,
            });
            UiImport.afterImport([report]);
            if (report.ok) {
              textarea.value = "";
              nameInput.value = "";
            }
          },
        });
      },

      /** Updates the table list, the report and the status after an import. */
      afterImport(reports) {
        Ui.renderSidebarTables();
        UiImport.renderReport(reports);
        const ok = reports.filter((report) => report.ok);
        if (ok.length > 0) {
          UiProject.markDirty();
        }
        const failed = reports.length - ok.length;
        const rows = ok.reduce((total, report) => total + report.rows, 0);
        setStatus(I18n.t("importPanel.finished", { tables: ok.length, rows: rows, issues: failed }));
      },

      /** Paints the report per file with its detailed errors. */
      renderReport(reports) {
        const log = document.getElementById("import-log");
        log.textContent = "";
        const MAX_DETAILS = 25;
        reports.forEach((report) => {
          const line = document.createElement("div");
          line.className = `row-log ${report.ok ? "log-ok" : "log-err"}`;
          const formato = report.format ? I18n.t("importPanel.formatSuffix", { format: report.format }) : "";
          line.textContent = report.ok
            ? I18n.t("importPanel.reportOk", { file: report.fileName, table: report.table, rows: report.rows, format: formato })
            : I18n.t("importPanel.reportFail", { file: report.fileName, count: report.errors.length });
          log.appendChild(line);
          const details = [...report.errors, ...report.skipped.map((message) => I18n.t("importPanel.skippedRow", { message: message }))];
          details.slice(0, MAX_DETAILS).forEach((message) => {
            const detail = document.createElement("div");
            detail.className = "detail-err";
            detail.textContent = `• ${message}`;
            log.appendChild(detail);
          });
          if (details.length > MAX_DETAILS) {
            const more = document.createElement("div");
            more.className = "detail-err";
            more.textContent = I18n.t("misc.moreIssues", { count: details.length - MAX_DETAILS });
            log.appendChild(more);
          }
        });
      },
    };

