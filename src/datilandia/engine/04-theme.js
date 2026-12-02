/* datilandia · engine · 04-theme (index.html 6905-6984) */
"use strict";

    /* =====================================================================
       1d · COLOUR THEMES
       The theme is a preference of the browser, not a datum of the project:
       it is kept in memory for the session and applied to the root element,
       where the stylesheet reads the colour tokens. Nothing is stored.
       ===================================================================== */
    const Theme = {
      /** Themes offered in Settings (the ids are also used by the CSS). */
      LIST: [
        { id: "claro", label: "theme.light" },
        { id: "oscuro", label: "theme.dark" },
        { id: "sepia", label: "theme.sepia" },
        { id: "oceano", label: "theme.ocean" },
        { id: "bosque", label: "theme.forest" },
      ],

      current: "claro",

      isValid(id) {
        return Theme.LIST.some((theme) => theme.id === id);
      },

      /** Paints the light theme: nothing is read from the browser. */
      load() {
        Theme.apply("claro", { quiet: true });
      },

      /** Wires the selector of the Settings window. */
      bind() {
        const select = document.getElementById("aj-theme");
        if (!select) {
          return;
        }
        Theme.sync();
        select.addEventListener("change", () => Theme.apply(select.value));
      },

      /** Fills the selector with the themes, in the current language. */
      sync() {
        const select = document.getElementById("aj-theme");
        if (!select) {
          return;
        }
        const current = Theme.current;
        select.textContent = "";
        Theme.LIST.forEach((theme) => {
          const option = document.createElement("option");
          option.value = theme.id;
          option.textContent = I18n.t(theme.label);
          select.appendChild(option);
        });
        select.value = current;
      },

      /** Applies a theme for this session (it is not stored anywhere). */
      apply(id, options) {
        Theme.current = Theme.isValid(id) ? id : "claro";
        if (Theme.current === "claro") {
          delete document.documentElement.dataset.theme;
        } else {
          document.documentElement.dataset.theme = Theme.current;
        }
        const select = document.getElementById("aj-theme");
        if (select) {
          select.value = Theme.current;
        }
        if (options && options.quiet) {
          return;
        }
        const theme = Theme.LIST.find((item) => item.id === Theme.current);
        setStatus(I18n.t("theme.changed", { name: I18n.t(theme.label) }));
      },

      /** Name of the current theme, in the interface language. */
      label() {
        const theme = Theme.LIST.find((item) => item.id === Theme.current);
        return theme ? I18n.t(theme.label) : Theme.current;
      },
    };

