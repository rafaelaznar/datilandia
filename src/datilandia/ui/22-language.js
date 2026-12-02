/* datilandia · ui · 22-language (index.html 29051-29090) */
"use strict";

    /* =====================================================================
       9b2 · INTERFACE LANGUAGE
       The selector at the top right; the choice lives in the project settings.
       ===================================================================== */

    const UiLanguage = {
      /** Fills the selector with the supported languages and listens to it. */
      bind() {
        const select = document.getElementById("language-select");
        Object.entries(I18n.LANGUAGES).forEach(([code, name]) => {
          const option = document.createElement("option");
          option.value = code;
          option.textContent = name;
          select.appendChild(option);
        });
        select.addEventListener("change", () => UiLanguage.change(select.value));
      },

      /** Shows the language in use in the selector. */
      sync() {
        document.getElementById("language-select").value = I18n.current;
      },

      /** Switches the interface language and saves the choice in the project settings. */
      change(code) {
        if (code === Settings.current.language) {
          return;
        }
        Settings.current.language = code;
        UiProject.markDirty();
        Settings.apply();
        // The static markup is re-translated by applyDom, but the sidebar, the
        // summaries and the dashboard are built by the JS: they need a repaint.
        Ui.renderAll();
        UiQueries.refreshParams();
        UiScripts.refreshParams();
        setStatus(I18n.t("language.changed", { language: I18n.LANGUAGES[I18n.current] }));
      },
    };

