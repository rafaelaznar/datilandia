/* datilandia · ui · 29-global (index.html 30792-30821) */
"use strict";

    /* =====================================================================
       10 · GLOBAL EVENTS AND SHORTCUTS
       View navigation, Ctrl+S to save and Ctrl+Enter to run.
       ===================================================================== */

    const UiGlobal = {
      /** Wires the global navigation and the keyboard shortcuts. */
      bind() {
        document.getElementById("mark").addEventListener("click", () => {
          Ui.showView("vacio");
          setStatus(I18n.t("global.homeStatus"));
        });
        document.getElementById("btn-import").addEventListener("click", () => {
          Ui.showView("import");
          setStatus(I18n.t("global.importStatus"));
        });
        document.getElementById("btn-help").addEventListener("click", () => {
          window.open(`../help.html?lang=${encodeURIComponent(I18n.current)}`, "_blank", "noopener");
        });
        document.addEventListener("keydown", (event) => {
          const save = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey
            && (event.key === "s" || event.key === "S");
          if (save) {
            event.preventDefault();
            UiProject.save(false);
          }
        });
      },
    };

