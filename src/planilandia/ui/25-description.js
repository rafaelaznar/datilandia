/* planilandia · ui · 25-description (planilandia.html 27998-28093) */
"use strict";

    /* =====================================================================
       9e·2 · DESCRIPTION OF THE OPEN QUERY OR SCRIPT
       The viewer shows the whole description in a read-only box, keeping its
       paragraphs and line breaks. The file is never modified; the text can be
       selected and copied.
       ===================================================================== */

    const UiDescriptionPreview = {
      /** Text on screen, which is the one «Copy» takes. */
      text: "",

      /** Open query or script object; null when there is none. */
      activeItem(kind) {
        if (kind === "script") {
          return (Store.project.scripts || []).find((script) => script.name === Ui.state.activeScript) || null;
        }
        return (Store.project.queries || []).find((query) => query.name === Ui.state.activeQuery) || null;
      },

      dialog() {
        return document.getElementById("dlg-description");
      },

      field() {
        return document.getElementById("dlg-description-text");
      },

      /** Opens the window with the description of the open query or script. */
      show(kind) {
        const item = UiDescriptionPreview.activeItem(kind);
        if (!item) {
          return;
        }
        const dialog = UiDescriptionPreview.dialog();
        const text = String(item.description == null ? "" : item.description)
          .replace(/\r\n?/g, "\n")
          .trim();
        const field = UiDescriptionPreview.field();
        field.value = text;
        field.placeholder = I18n.t(
          kind === "script" ? "descriptionPreview.placeholderScript" : "descriptionPreview.placeholderQuery",
        );
        UiDescriptionPreview.text = text;
        document.getElementById("dlg-description-name").textContent = `· ${I18n.t(
          kind === "script" ? "ui.refScript" : "ui.refQuery",
          { name: item.name },
        )}`;
        document.getElementById("btn-copy-description").disabled = text === "";
        if (!dialog.open) {
          dialog.showModal();
        }
        field.focus();
        field.setSelectionRange(0, 0);
      },

      close() {
        const dialog = UiDescriptionPreview.dialog();
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Copies the text on screen. Without clipboard permission it is left
       *  selected, so it can be copied with Ctrl+C. */
      async copy() {
        const text = UiDescriptionPreview.field().value.trim();
        if (text === "") {
          return;
        }
        try {
          await navigator.clipboard.writeText(text);
          setStatus(I18n.t("descriptionPreview.copied"));
          return;
        } catch (err) {
          // Without clipboard permission: the text is left selected.
        }
        const field = UiDescriptionPreview.field();
        field.focus();
        field.select();
        setStatus(I18n.t("descriptionPreview.copyManual"));
      },

      bind() {
        document.getElementById("btn-query-description-view").addEventListener("click", () => UiDescriptionPreview.show("query"));
        document.getElementById("btn-script-description-view").addEventListener("click", () => UiDescriptionPreview.show("script"));
        document.getElementById("btn-close-description").addEventListener("click", () => UiDescriptionPreview.close());
        document.getElementById("btn-copy-description").addEventListener("click", () => UiDescriptionPreview.copy());
        UiDescriptionPreview.dialog().addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            UiDescriptionPreview.close();
          }
        });
      },
    };

