/* datilandia · ui · 17-project (index.html 27238-27247) */
"use strict";

    /* =====================================================================
       9 · PROJECT UI
       New, open, save and project name. Status messages and the position of
       the cursor of the query and script editors.
       ===================================================================== */

    /** Shows a message in the bottom status bar. */
    function setStatus(message) {
      document.getElementById("status").textContent = message;
      updateCursorPosition();
    }

    /** Editor whose cursor is shown in the status bar, according to the open
     *  view: the query or the script; null in any other view. */
    function cursorEditor() {
      if (Ui.state.view === "query") {
        return document.getElementById("query-sql");
      }
      if (Ui.state.view === "script") {
        return document.getElementById("script-code");
      }
      return null;
    }

    /** Shows the line and the column (both counted from 1) of the cursor of
     *  the open query or script in the bottom status bar; in any other view it
     *  is hidden. */
    function updateCursorPosition() {
      const label = document.getElementById("cursor-position");
      if (!label) {
        return;
      }
      const editor = cursorEditor();
      if (!editor) {
        label.textContent = "";
        label.hidden = true;
        return;
      }
      const before = editor.value.slice(0, editor.selectionStart);
      const line = before.split("\n").length;
      const column = before.length - before.lastIndexOf("\n");
      label.textContent = I18n.t("status.position", { line: line, column: column });
      label.hidden = false;
    }

    /** Makes the position follow the caret of the query and script editors. */
    function bindCursorPosition() {
      ["query-sql", "script-code"].forEach((id) => {
        const editor = document.getElementById(id);
        ["input", "keyup", "click", "select"].forEach((type) => {
          editor.addEventListener(type, () => updateCursorPosition());
        });
      });
      // The caret also moves with the mouse, the arrow keys and a selection:
      // selectionchange covers every one of them inside a text box.
      document.addEventListener("selectionchange", () => {
        const active = document.activeElement;
        if (active && (active.id === "query-sql" || active.id === "script-code")) {
          updateCursorPosition();
        }
      });
    }

    bindCursorPosition();
