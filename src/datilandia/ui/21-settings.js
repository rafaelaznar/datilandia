/* datilandia · ui · 21-settings (index.html 28894-29050) */
"use strict";

    /* =====================================================================
       9b · DEFAULT SETTINGS
       Settings window: theme, rows per page and CSV on import/export.
       ===================================================================== */

    const Settings = {
      /** Current settings: they live in the project and are saved with it. */
      get current() {
        return Store.project.settings;
      },

      set current(value) {
        Store.project.settings = value;
      },

      /** Wires the header button and the controls of the window. */
      bind() {
        document.getElementById("btn-settings").addEventListener("click", () => Settings.open());
        document.getElementById("btn-close-settings").addEventListener("click", () => Settings.close());
        document.getElementById("dlg-settings").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            Settings.close();
          }
        });
        document.getElementById("btn-aplicar-settings").addEventListener("click", () => Settings.applyFromDialog());
        document.getElementById("btn-restablecer-settings").addEventListener("click", () => {
          const antes = JSON.stringify(Settings.current);
          Settings.reset();
          Settings.fillDialog();
          Settings.apply();
          if (JSON.stringify(Settings.current) !== antes) {
            UiProject.markDirty();
          }
          document.getElementById("aj-warning").textContent = I18n.t("settings.restored");
        });
        document.getElementById("aj-import-separador").addEventListener("change", () => Settings.syncCustom("import"));
        document.getElementById("aj-export-separador").addEventListener("change", () => Settings.syncCustom("export"));
      },

      /** Opens the window with the current settings (name ready to edit). */
      open() {
        const dialog = document.getElementById("dlg-settings");
        Theme.sync();
        Settings.fillDialog();
        document.getElementById("aj-warning").textContent = "";
        if (!dialog.open) {
          dialog.showModal();
        }
        const field = document.getElementById("aj-name-project");
        field.focus();
        field.select();
        setStatus(I18n.t("settings.status"));
      },

      /** Closes the settings window when it is open. */
      close() {
        const dialog = document.getElementById("dlg-settings");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Dumps the current settings into the controls of the window. */
      fillDialog() {
        const actual = Settings.current;
        document.getElementById("aj-name-project").value = Store.project.name;
        document.getElementById("aj-rows-tables").value = String(actual.rowsPerPageTable);
        document.getElementById("aj-rows-queries").value = String(actual.rowsPerPageQuery);
        document.getElementById("aj-pivot-max").value = String(actual.pivotMaxMembers === undefined ? 200 : actual.pivotMaxMembers);
        document.getElementById("aj-import-separador").value = actual.importCsv.delimiter;
        document.getElementById("aj-import-otro").value = actual.importCsv.customDelimiter;
        document.getElementById("aj-import-header").checked = actual.importCsv.header;
        document.getElementById("aj-import-omitir").checked = actual.importCsv.skipInvalid;
        document.getElementById("aj-export-separador").value = actual.exportCsv.delimiter;
        document.getElementById("aj-export-otro").value = actual.exportCsv.customDelimiter;
        document.getElementById("aj-export-header").checked = actual.exportCsv.header;
        document.getElementById("aj-export-comma").checked = actual.exportCsv.decimalComma;
        Settings.syncCustom("import");
        Settings.syncCustom("export");
      },

      /** Enables the custom character only with the «other» option. */
      syncCustom(kind) {
        const select = document.getElementById(`aj-${kind}-separador`);
        document.getElementById(`aj-${kind}-otro`).disabled = select.value !== "otro";
      },

      /** Reads the window and applies the settings (validating rows per page). */
      applyFromDialog() {
        const fieldName = document.getElementById("aj-name-project");
        const name = fieldName.value.trim() || I18n.t("misc.untitled");
        const table = Math.floor(Number(document.getElementById("aj-rows-tables").value));
        const query = Math.floor(Number(document.getElementById("aj-rows-queries").value));
        const pivotMax = Math.floor(Number(document.getElementById("aj-pivot-max").value));
        const warning = document.getElementById("aj-warning");
        if (!Number.isFinite(table) || table < 1 || !Number.isFinite(query) || query < 1) {
          warning.textContent = I18n.t("settings.rowsPerPageInvalid");
          return;
        }
        if (!Number.isFinite(pivotMax) || pivotMax < 1) {
          warning.textContent = I18n.t("settings.pivotMaxMembersInvalid");
          return;
        }
        const antes = JSON.stringify(Settings.current);
        Settings.current = {
          language: Settings.current.language,
          rowsPerPageTable: table,
          rowsPerPageQuery: query,
          pivotMaxMembers: pivotMax,
          importCsv: {
            delimiter: document.getElementById("aj-import-separador").value,
            customDelimiter: document.getElementById("aj-import-otro").value.slice(0, 1),
            header: document.getElementById("aj-import-header").checked,
            skipInvalid: document.getElementById("aj-import-omitir").checked,
          },
          exportCsv: {
            delimiter: document.getElementById("aj-export-separador").value,
            customDelimiter: document.getElementById("aj-export-otro").value.slice(0, 1),
            header: document.getElementById("aj-export-header").checked,
            decimalComma: document.getElementById("aj-export-comma").checked,
          },
        };
        Settings.apply();
        UiProject.setName(name);
        fieldName.value = name;
        if (JSON.stringify(Settings.current) !== antes) {
          UiProject.markDirty();
        }
        warning.textContent = I18n.t("settings.applied");
        setStatus(I18n.t("settings.appliedStatus", { name: Store.project.name }));
      },

      /** Puts the settings back to the factory values (the language is kept:
       *  it is not a datum of the project but of whoever uses it). */
      reset() {
        const language = Settings.current.language;
        Settings.current = Utils.cloneJson(DEFAULT_SETTINGS);
        Settings.current.language = language;
      },

      /** Dumps the settings into the views: language, pagination and CSV panels. */
      apply() {
        I18n.setLanguage(Settings.current.language);
        UiLanguage.sync();
        Theme.sync();
        UiProject.relabelUntitled();
        Ui.state.pageSize = Settings.current.rowsPerPageTable;
        const imp = Settings.current.importCsv;
        document.getElementById("import-separador").value = imp.delimiter;
        document.getElementById("import-separador-otro").value = imp.customDelimiter;
        document.getElementById("import-header").checked = imp.header;
        document.getElementById("import-omitir").checked = imp.skipInvalid;
        UiImport.syncCustomDelimiter();
        const exp = Settings.current.exportCsv;
        document.getElementById("csv-separador").value = exp.delimiter;
        document.getElementById("csv-separador-otro").value = exp.customDelimiter;
        document.getElementById("csv-header").checked = exp.header;
        document.getElementById("csv-decimal-comma").checked = exp.decimalComma;
        UiQueries.syncCsvDelimiter();
        Ui.renderAll();
        UiQueries.renderResult();
      },
    };

