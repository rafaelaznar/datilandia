/* datilandia · ui · 32-header-menus */
"use strict";

    /* =====================================================================
       13 · HEADER MENUS
       The top bar keeps two buttons, «Files» and «Tests», which open a window
       with the actions that used to crowd the bar: open, load or save the
       project and its parts; and run the project tests, the self-tests or the
       Sibyl tests. Choosing an action closes the window, so the file picker,
       the confirmation or the report takes over alone.
       ===================================================================== */

    const UiHeaderMenus = {
      /** The window, the header button and the actions of each menu. */
      menus: {
        files: {
          button: "btn-files-menu",
          dialog: "dlg-files-menu",
          close: "btn-close-files-menu",
          actions: [
            "btn-open", "btn-load-tables", "btn-load-queries", "btn-load-scripts", "btn-load-objects",
            "btn-save", "btn-save-como", "btn-save-tables", "btn-save-queries", "btn-save-scripts", "btn-save-objects",
          ],
        },
        tests: {
          button: "btn-tests-menu",
          dialog: "dlg-tests-menu",
          close: "btn-close-tests-menu",
          actions: [
            "btn-tests", "btn-auto-test", "btn-sibyl-test",
            "btn-sample-education", "btn-sample-enterprise", "btn-sample-health",
          ],
        },
      },

      /** Wires the two header buttons, their windows and the actions inside. */
      bind() {
        Object.keys(UiHeaderMenus.menus).forEach((kind) => {
          const menu = UiHeaderMenus.menus[kind];
          document.getElementById(menu.button).addEventListener("click", () => UiHeaderMenus.open(kind));
          document.getElementById(menu.close).addEventListener("click", () => UiHeaderMenus.close(kind));
          const dialog = document.getElementById(menu.dialog);
          dialog.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
              UiHeaderMenus.close(kind);
            }
          });
          // The window may close on its own (Esc, or another dialog closing
          // it): the header button stops announcing it as open.
          dialog.addEventListener("close", () => {
            document.getElementById(menu.button).setAttribute("aria-expanded", "false");
          });
          // Choosing an action closes the window after the action's own
          // listener has run: the file picker, the confirmation or the report
          // takes over and the menu does not stay on screen behind it.
          dialog.addEventListener("click", (event) => {
            if (event.target instanceof Element
                && event.target.closest(UiHeaderMenus.actionSelector(menu.actions))) {
              UiHeaderMenus.close(kind);
            }
          });
        });
      },

      /** A selector that matches one of the action buttons, or what is inside it. */
      actionSelector(ids) {
        return ids.map((id) => "#" + id).join(", ");
      },

      /** Opens the window of that menu. */
      open(kind) {
        const menu = UiHeaderMenus.menus[kind];
        const dialog = document.getElementById(menu.dialog);
        if (!dialog.open) {
          dialog.showModal();
        }
        // The keyboard starts on the first action that can be used, not on the
        // close button: the window is a menu of actions.
        const action = menu.actions
          .map((id) => document.getElementById(id))
          .find((button) => !button.hidden && !button.disabled);
        if (action) {
          action.focus();
        }
        document.getElementById(menu.button).setAttribute("aria-expanded", "true");
      },

      /** Closes the window of that menu when it is open. */
      close(kind) {
        const menu = UiHeaderMenus.menus[kind];
        const dialog = document.getElementById(menu.dialog);
        if (dialog.open) {
          dialog.close();
        }
        document.getElementById(menu.button).setAttribute("aria-expanded", "false");
      },

      /** Closes both windows (for the self-tests and for external automation). */
      closeAll() {
        Object.keys(UiHeaderMenus.menus).forEach((kind) => UiHeaderMenus.close(kind));
      },
    };
