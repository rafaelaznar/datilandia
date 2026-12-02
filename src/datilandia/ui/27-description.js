/* datilandia · ui · 27-description (index.html 30471-30636) */
"use strict";

    /* =====================================================================
       9e·2 · DESCRIPTION OF THE OPEN QUERY OR SCRIPT
       The description box of the toolbar shows one line, so a long
       description is cut there. This window shows the whole text in an
       editable box, keeping its paragraphs and line breaks, and it can be
       saved to the project or copied to the clipboard.
       ===================================================================== */

    const UiDescriptionPreview = {
      /** Kind and stored text of the item the window is showing. */
      kind: "query",
      original: "",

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

      /** Text written in the box, without the outer whitespace that the
       *  editor of the query or script also trims when saving. */
      current() {
        return UiDescriptionPreview.field().value.trim();
      },

      /** Does the box differ from the description stored in the project? */
      changed() {
        return UiDescriptionPreview.current() !== UiDescriptionPreview.original;
      },

      /** Enables or disables «Save» and «Copy» for the text in the box. */
      syncButtons() {
        const text = UiDescriptionPreview.current();
        UiDescriptionPreview.text = text;
        document.getElementById("btn-copy-description").disabled = text === "";
        document.getElementById("btn-save-description").disabled = !UiDescriptionPreview.changed();
      },

      /** Opens the window with the description of the open query or script. */
      show(kind) {
        const item = UiDescriptionPreview.activeItem(kind);
        if (!item) {
          return;
        }
        const dialog = UiDescriptionPreview.dialog();
        UiDescriptionPreview.kind = kind;
        UiDescriptionPreview.original = String(item.description == null ? "" : item.description)
          .replace(/\r\n?/g, "\n")
          .trim();
        const field = UiDescriptionPreview.field();
        field.value = UiDescriptionPreview.original;
        field.placeholder = I18n.t(
          kind === "script" ? "descriptionPreview.placeholderScript" : "descriptionPreview.placeholderQuery",
        );
        document.getElementById("dlg-description-name").textContent = `· ${I18n.t(
          kind === "script" ? "ui.refScript" : "ui.refQuery",
          { name: item.name },
        )}`;
        UiDescriptionPreview.syncButtons();
        if (!dialog.open) {
          dialog.showModal();
        }
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
      },

      /** Saves the text of the box in the query or script and refreshes the
       *  pieces of the interface that show the description. */
      save() {
        const item = UiDescriptionPreview.activeItem(UiDescriptionPreview.kind);
        if (!item) {
          return false;
        }
        const value = UiDescriptionPreview.current();
        if (value === UiDescriptionPreview.original && item.description === value) {
          UiDescriptionPreview.syncButtons();
          return false;
        }
        const kind = UiDescriptionPreview.kind;
        item.description = value;
        UiDescriptionPreview.original = value;
        UiDescriptionPreview.field().value = value;
        UiDescriptionPreview.syncButtons();
        UiProject.markDirty();
        // The box of the toolbar is single-line: it shows the text joined in
        // one line, while the project and this window keep the paragraphs.
        document.getElementById(kind === "script" ? "script-description" : "query-description").value =
          value.replace(/\s*\n\s*/g, " ").trim();
        if (kind === "script") {
          Ui.renderSidebarScripts();
        } else {
          Ui.renderSidebarQueries();
        }
        setStatus(I18n.t(
          kind === "script" ? "scripts.descriptionUpdated" : "queries.descriptionUpdated",
          { name: item.name },
        ));
        return true;
      },

      async close() {
        if (UiDescriptionPreview.changed() && !(await Dialogs.confirm(I18n.t("descriptionPreview.discardChanges")))) {
          return;
        }
        const dialog = UiDescriptionPreview.dialog();
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Copies the text on screen. Without clipboard permission it is left
       *  selected, so it can be copied with Ctrl+C. */
      async copy() {
        const text = UiDescriptionPreview.current();
        if (text === "") {
          return;
        }
        UiDescriptionPreview.syncButtons();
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
        document.getElementById("btn-save-description").addEventListener("click", () => UiDescriptionPreview.save());
        UiDescriptionPreview.field().addEventListener("input", () => UiDescriptionPreview.syncButtons());
        UiDescriptionPreview.field().addEventListener("keydown", (event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            UiDescriptionPreview.save();
          }
        });
        UiDescriptionPreview.dialog().addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            UiDescriptionPreview.close();
          }
        });
      },
    };

