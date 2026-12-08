/* datilandia · ui · 19-format */
"use strict";

    /* =====================================================================
       9d · FORMAT BUTTON
       The button before «Insert…» rewrites the SQL of the open query or the
       JavaScript of the open script with one vertical structure. The work is
       done by SqlFormatter and JsFormatter (engine/14-format.js); this module
       only reads the editor, asks for the formatted text and saves it.
       ===================================================================== */

    const UiFormat = {
      /** Wires the two buttons. */
      bind() {
        const query = document.getElementById("btn-format-query");
        if (query) {
          query.addEventListener("click", () => UiFormat.formatQuery());
        }
        const script = document.getElementById("btn-format-script");
        if (script) {
          script.addEventListener("click", () => UiFormat.formatScript());
        }
      },

      /** Formats the SQL of the open query. */
      formatQuery() {
        const query = UiQueries.activeQueryOrNull();
        if (!query) {
          setStatus(I18n.t("format.noQuery"));
          return;
        }
        const editor = document.getElementById("query-sql");
        UiFormat.apply(editor, query, {
          format: SqlFormatter.format.bind(SqlFormatter),
          empty: "format.emptyQuery",
          done: "format.queryDone",
          unchanged: "format.queryUnchanged",
          save: () => UiQueries.saveSql(),
        });
      },

      /** Formats the code of the open script. */
      formatScript() {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          setStatus(I18n.t("format.noScript"));
          return;
        }
        const editor = document.getElementById("script-code");
        UiFormat.apply(editor, script, {
          format: JsFormatter.format.bind(JsFormatter),
          empty: "format.emptyScript",
          done: "format.scriptDone",
          unchanged: "format.scriptUnchanged",
          save: () => UiScripts.saveCode(),
        });
      },

      /** Common path: format, write the editor, save the project and tell it. */
      apply(editor, item, options) {
        const code = editor.value;
        if (code.trim() === "") {
          setStatus(I18n.t(options.empty));
          return;
        }
        let formatted;
        try {
          formatted = options.format(code);
        } catch (err) {
          setStatus(I18n.t("format.error", { message: (err && err.message) || String(err) }));
          return;
        }
        if (formatted === code) {
          setStatus(I18n.t(options.unchanged, { name: item.name }));
          return;
        }
        editor.value = formatted;
        options.save();
        editor.focus();
        // Leave the caret at the beginning and scroll to the top so the whole
        // vertical structure is seen.
        editor.setSelectionRange(0, 0);
        editor.scrollTop = 0;
        editor.scrollLeft = 0;
        setStatus(I18n.t(options.done, { name: item.name }));
      },
    };
