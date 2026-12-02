/* planilandia · ui · 10-json-export (planilandia.html 23608-23665) */
"use strict";

    /* =====================================================================
       7d · DATA AS JSON
       The «Export JSON…» buttons of a table and of a query download every row
       as an array of objects: the column names are the keys.
       ===================================================================== */

    const UiJsonExport = {
      /** Wires the buttons of the table and of the query. */
      bind() {
        document.getElementById("btn-export-json-table").addEventListener("click", () => UiJsonExport.exportTable());
        document.getElementById("btn-export-json-query").addEventListener("click", () => UiJsonExport.exportQuery());
        document.getElementById("btn-script-export-json").addEventListener("click", () => UiJsonExport.exportScript());
      },

      /** Downloads the whole data of the active table as JSON. */
      exportTable() {
        const result = UiTableCsv.tableResult();
        if (!result) {
          setStatus(I18n.t("tableCsv.tableGone"));
          return;
        }
        UiJsonExport.download(result, Utils.slugify(result.name) || "tabla");
      },

      /** Downloads the whole result of the open query as JSON. */
      exportQuery() {
        const result = UiQueries.lastResult;
        if (!result) {
          setStatus(I18n.t("queries.jsonRunBeforeExport"));
          return;
        }
        const query = UiQueries.activeQueryOrNull();
        UiJsonExport.download(result, Utils.slugify(query ? query.name : "") || "query");
      },

      /** Downloads the whole result of the open script as JSON. */
      exportScript() {
        const result = UiScripts.lastResult;
        if (!result) {
          setStatus(I18n.t("scripts.jsonRunBeforeExport"));
          return;
        }
        const script = UiScripts.activeScriptOrNull();
        UiJsonExport.download(result, Utils.slugify(script ? script.name : "") || "script");
      },

      /** Downloads every row of `result` as a JSON array of objects. The chunks
       *  are not joined, so a very large result never has to fit in one string. */
      async download(result, baseName) {
        const fileName = `${baseName}.json`;
        const objects = Utils.resultToJsonObjects(result);
        await Busy.run(I18n.t("busy.exportingJson"), () => {
          Utils.downloadChunks(fileName, [...jsonBatches(objects)]);
        });
        setStatus(I18n.t("jsonExport.downloaded", { name: fileName, rows: result.rows.length }));
      },
    };

