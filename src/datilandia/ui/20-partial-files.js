/* datilandia · ui · 20-partial-files (index.html 28700-28893) */
"use strict";

    /* =====================================================================
       9ab · PARTIAL FILES: TABLES AND QUERIES/SCRIPTS
       Two buttons load and two save JSON files with only one of the two parts
       of the project. Loading merges: same names replace, the rest is added.
       ===================================================================== */

    const UiPartialFiles = {
      /** Wires the four buttons and the two hidden file pickers. */
      bind() {
        [
          ["tables", "btn-load-tables", "btn-save-tables", "file-load-tables"],
          ["objects", "btn-load-objects", "btn-save-objects", "file-load-objects"],
        ].forEach(([kind, loadId, saveId, inputId]) => {
          document.getElementById(loadId).addEventListener("click", () => UiPartialFiles.choose(kind));
          document.getElementById(saveId).addEventListener("click", () => UiPartialFiles.save(kind));
          document.getElementById(inputId).addEventListener("change", (event) => {
            UiPartialFiles.openFile(event.target.files[0], kind, inputId);
          });
        });
      },

      /** Opens the system picker of the files of that kind. */
      choose(kind) {
        document.getElementById(kind === PartialProject.TABLES ? "file-load-tables" : "file-load-objects").click();
      },

      /** Reads the chosen file and merges it into the project. */
      async openFile(file, kind, inputId) {
        if (!file) {
          return;
        }
        const displayName = UiProject.pathOf(file, file.name) || file.name;
        try {
          const parsed = await Busy.run(I18n.t("busy.loadingPartial"), () => (typeof file.stream === "function"
            ? PartialProject.parseStream(file.stream(), kind)
            : file.text().then((text) => PartialProject.parse(text, kind))));
          if (!parsed.ok) {
            await UiPartialFiles.showLoadErrors(displayName, parsed.errors);
            return;
          }
          await UiPartialFiles.apply(parsed, kind, displayName);
        } catch (err) {
          await Dialogs.alert(I18n.t("project.readError", { name: displayName, message: err.message }));
        } finally {
          const input = document.getElementById(inputId);
          if (input) {
            input.value = "";
          }
        }
      },

      /** Confirmation text: it always warns that same-name items are replaced. */
      confirmMessage(parsed, kind, fileName) {
        const total = kind === PartialProject.TABLES
          ? parsed.tables.length
          : parsed.queries.length + parsed.scripts.length;
        const lines = [
          I18n.t(kind === PartialProject.TABLES ? "partial.confirmTables" : "partial.confirmObjects", {
            count: total,
            file: fileName,
          }),
        ];
        const names = PartialProject.conflictNames(Store.project, parsed, kind);
        if (names.length > 0) {
          lines.push(I18n.t("partial.overwriteList", { names: UiPartialFiles.nameList(names) }));
        } else {
          lines.push(I18n.t("partial.noOverwrite"));
        }
        lines.push(I18n.t("partial.continue"));
        return lines.join("\n");
      },

      /** A short, quoted list of names for the confirmation. */
      nameList(names) {
        const MAX = 12;
        const shown = names.slice(0, MAX).map((name) => `«${name}»`);
        if (names.length > MAX) {
          shown.push(`… (+${names.length - MAX})`);
        }
        return shown.join(", ");
      },

      /** Asks and, if accepted, merges the parsed file into the open project.
       *  Returns the merge result (added and replaced items) or null. */
      async apply(parsed, kind, fileName) {
        if (!(await Dialogs.confirm(UiPartialFiles.confirmMessage(parsed, kind, fileName)))) {
          setStatus(I18n.t("partial.cancelled"));
          return null;
        }
        const result = PartialProject.merge(Store.project, parsed, kind);
        UiProject.markDirty();
        App.refresh();
        // A query or script that replaced the one on screen has to be painted
        // again: otherwise the editor would keep the old SQL or code and the
        // next run would write it over the loaded one.
        const replaced = new Set(result.replaced.map((item) => `${item.kind}:${item.name}`));
        if (Ui.state.view === "query" && Ui.state.activeQuery && replaced.has(`query:${Ui.state.activeQuery}`)) {
          UiQueries.select(Ui.state.activeQuery);
        } else if (Ui.state.view === "script" && Ui.state.activeScript && replaced.has(`script:${Ui.state.activeScript}`)) {
          UiScripts.select(Ui.state.activeScript);
        }
        if (kind === PartialProject.TABLES) {
          setStatus(I18n.t("partial.tablesLoaded", {
            file: fileName,
            added: result.added.length,
            replaced: result.replaced.length,
          }));
        } else {
          setStatus(I18n.t("partial.objectsLoaded", {
            file: fileName,
            queries: I18n.t("partial.queryCount", { count: parsed.queries.length }),
            scripts: I18n.t("partial.scriptCount", { count: parsed.scripts.length }),
            added: result.added.length,
            replaced: result.replaced.length,
          }));
        }
        return result;
      },

      /** Saves the tables or the queries and scripts in their own JSON file. */
      async save(kind) {
        const isEmpty = kind === PartialProject.TABLES
          ? (Store.project.tables || []).length === 0
          : (Store.project.queries || []).length === 0
            && (Array.isArray(Store.project.scripts) ? Store.project.scripts.length === 0 : true);
        if (isEmpty) {
          setStatus(I18n.t(kind === PartialProject.TABLES ? "partial.nothingToSave" : "partial.nothingObjectsToSave"));
          return false;
        }
        const fileName = PartialProject.fileName(Store.project, kind);
        if (typeof window.showSaveFilePicker === "function") {
          try {
            const handle = await window.showSaveFilePicker({
              suggestedName: fileName,
              types: [{
                description: I18n.t(kind === PartialProject.TABLES ? "partial.fileTypeTables" : "partial.fileTypeObjects"),
                accept: { "application/json": [".json"] },
              }],
            });
            await Busy.run(I18n.t("busy.savingPartial"), async () => {
              const writable = await handle.createWritable();
              try {
                for (const chunk of PartialProject.serializeChunks(Store.project, kind)) {
                  await writable.write(chunk);
                }
                await writable.close();
              } catch (err) {
                try {
                  await writable.abort();
                } catch (ignored) {
                  // The stream may already be closed: the interesting error is above.
                }
                throw err;
              }
            });
            setStatus(UiPartialFiles.savedStatus(kind, handle.name || fileName));
            return true;
          } catch (err) {
            if (err && err.name === "AbortError") {
              setStatus(I18n.t("partial.saveCancelled"));
              return false;
            }
            // Without file access, the file is downloaded below.
          }
        }
        Utils.downloadChunks(fileName, [...PartialProject.serializeChunks(Store.project, kind)]);
        setStatus(UiPartialFiles.savedStatus(kind, fileName));
        return true;
      },

      /** Status line after saving a partial file. */
      savedStatus(kind, name) {
        return kind === PartialProject.TABLES
          ? I18n.t("partial.tablesSaved", {
            name: name,
            tables: I18n.t("partial.tableCount", { count: (Store.project.tables || []).length }),
          })
          : I18n.t("partial.objectsSaved", {
            name: name,
            queries: I18n.t("partial.queryCount", { count: (Store.project.queries || []).length }),
            scripts: I18n.t("partial.scriptCount", { count: (Store.project.scripts || []).length }),
          });
      },

      /** Shows the validation errors of a partial file. */
      async showLoadErrors(fileName, errors) {
        setStatus(I18n.t("partial.loadFailed", { file: fileName, count: errors.length }));
        const MAX = 20;
        const detail = errors.slice(0, MAX).join("\n• ");
        const rest = errors.length > MAX ? I18n.t("misc.moreIssuesNewline", { count: errors.length - MAX }) : "";
        await Dialogs.alert(I18n.t("partial.loadFailedDetail", { file: fileName, detail: detail, rest: rest }));
      },
    };

