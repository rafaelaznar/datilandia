/* datilandia · ui · 20-partial-files (index.html 28700-28893) */
"use strict";

    /* =====================================================================
       9ab · PARTIAL FILES: TABLES AND QUERIES/SCRIPTS
       Two buttons load and two save JSON files with only one of the two parts
       of the project. Loading merges: same names replace, the rest is added.
       ===================================================================== */

    const UiPartialFiles = {
      /** Wires the load and save buttons and the hidden file pickers. */
      bind() {
        [
          [PartialProject.TABLES, "btn-load-tables", "file-load-tables"],
          [PartialProject.QUERIES, "btn-load-queries", "file-load-queries"],
          [PartialProject.SCRIPTS, "btn-load-scripts", "file-load-scripts"],
          [PartialProject.OBJECTS, "btn-load-objects", "file-load-objects"],
        ].forEach(([kind, loadId, inputId]) => {
          document.getElementById(loadId).addEventListener("click", () => UiPartialFiles.choose(kind));
          document.getElementById(inputId).addEventListener("change", (event) => {
            UiPartialFiles.openFile(event.target.files[0], kind, inputId);
          });
        });
        [
          [PartialProject.TABLES, "btn-save-tables"],
          [PartialProject.QUERIES, "btn-save-queries"],
          [PartialProject.SCRIPTS, "btn-save-scripts"],
          [PartialProject.OBJECTS, "btn-save-objects"],
        ].forEach(([kind, buttonId]) => {
          document.getElementById(buttonId).addEventListener("click", () => UiPartialFiles.save(kind));
        });
      },

      /** Opens the system picker of the files of that kind. */
      choose(kind) {
        const inputs = {
          [PartialProject.TABLES]: "file-load-tables",
          [PartialProject.QUERIES]: "file-load-queries",
          [PartialProject.SCRIPTS]: "file-load-scripts",
          [PartialProject.OBJECTS]: "file-load-objects",
        };
        document.getElementById(inputs[kind] || inputs[PartialProject.OBJECTS]).click();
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
          : kind === PartialProject.QUERIES
            ? parsed.queries.length
            : kind === PartialProject.SCRIPTS
              ? parsed.scripts.length
              : parsed.queries.length + parsed.scripts.length;
        // The combined loader also reads files with only one of the two lists:
        // the question names exactly what is going to be loaded.
        const effective = kind === PartialProject.OBJECTS
          ? (parsed.scripts.length === 0 && parsed.queries.length > 0
            ? PartialProject.QUERIES
            : parsed.queries.length === 0 && parsed.scripts.length > 0
              ? PartialProject.SCRIPTS
              : PartialProject.OBJECTS)
          : kind;
        const key = effective === PartialProject.TABLES ? "partial.confirmTables"
          : effective === PartialProject.QUERIES ? "partial.confirmQueries"
            : effective === PartialProject.SCRIPTS ? "partial.confirmScripts"
              : "partial.confirmObjects";
        const lines = [
          I18n.t(key, {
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
        } else if (kind === PartialProject.QUERIES
            || (kind === PartialProject.OBJECTS && parsed.queries.length > 0 && parsed.scripts.length === 0)) {
          setStatus(I18n.t("partial.queriesLoaded", {
            file: fileName,
            queries: I18n.t("partial.queryCount", { count: parsed.queries.length }),
            added: result.added.length,
            replaced: result.replaced.length,
          }));
        } else if (kind === PartialProject.SCRIPTS
            || (kind === PartialProject.OBJECTS && parsed.scripts.length > 0 && parsed.queries.length === 0)) {
          setStatus(I18n.t("partial.scriptsLoaded", {
            file: fileName,
            scripts: I18n.t("partial.scriptCount", { count: parsed.scripts.length }),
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

      /** Saves the tables, the queries, the scripts or both objects halves in
       *  their own JSON file. */
      async save(kind) {
        const queries = Store.project.queries || [];
        const scripts = Array.isArray(Store.project.scripts) ? Store.project.scripts : [];
        const counts = {
          [PartialProject.TABLES]: (Store.project.tables || []).length,
          [PartialProject.QUERIES]: queries.length,
          [PartialProject.SCRIPTS]: scripts.length,
          [PartialProject.OBJECTS]: queries.length + scripts.length,
        };
        if (counts[kind] === 0) {
          setStatus(I18n.t(kind === PartialProject.TABLES ? "partial.nothingToSave"
            : kind === PartialProject.QUERIES ? "partial.nothingQueriesToSave"
            : kind === PartialProject.SCRIPTS ? "partial.nothingScriptsToSave"
            : "partial.nothingObjectsToSave"));
          return false;
        }
        const fileName = PartialProject.fileName(Store.project, kind);
        if (typeof window.showSaveFilePicker === "function") {
          try {
            const handle = await window.showSaveFilePicker({
              suggestedName: fileName,
              types: [{
                description: I18n.t(UiPartialFiles.fileTypeKey(kind)),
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

      /** Message key of the file type offered by the save window. */
      fileTypeKey(kind) {
        if (kind === PartialProject.TABLES) {
          return "partial.fileTypeTables";
        }
        if (kind === PartialProject.QUERIES) {
          return "partial.fileTypeQueries";
        }
        if (kind === PartialProject.SCRIPTS) {
          return "partial.fileTypeScripts";
        }
        return "partial.fileTypeObjects";
      },

      /** Status line after saving a partial file. */
      savedStatus(kind, name) {
        if (kind === PartialProject.TABLES) {
          return I18n.t("partial.tablesSaved", {
            name: name,
            tables: I18n.t("partial.tableCount", { count: (Store.project.tables || []).length }),
          });
        }
        if (kind === PartialProject.QUERIES) {
          return I18n.t("partial.queriesSaved", {
            name: name,
            queries: I18n.t("partial.queryCount", { count: (Store.project.queries || []).length }),
          });
        }
        if (kind === PartialProject.SCRIPTS) {
          return I18n.t("partial.scriptsSaved", {
            name: name,
            scripts: I18n.t("partial.scriptCount", { count: (Store.project.scripts || []).length }),
          });
        }
        return I18n.t("partial.objectsSaved", {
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

