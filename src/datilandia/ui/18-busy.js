/* datilandia · ui · 18-busy (index.html 27248-27305) */
"use strict";

    /* =====================================================================
       9b · WAITING WINDOW
       A modal spinner shown while an import, export or save is running. It
       waits for the browser to paint it before the heavy work starts.
       ===================================================================== */

    const Busy = {
      bind() {
        // Escape must not close the window while the work is still running.
        document.getElementById("busy-overlay").addEventListener("cancel", (event) => {
          event.preventDefault();
        });
      },

      /** Shows the waiting window with a message and waits until it is painted.
       *  `options.modal` false opens it without blocking the page: the self-tests
       *  look at the page while they run, so they cannot have it inert. */
      async show(message, options) {
        const dialog = document.getElementById("busy-overlay");
        const modal = !options || options.modal !== false;
        document.getElementById("busy-message").textContent = message || I18n.t("busy.working");
        if (!dialog.open) {
          if (modal) {
            dialog.showModal();
          } else {
            dialog.show();
          }
        }
        // Two frames (and a task) let the browser paint the spinner before a
        // synchronous import or export takes over the main thread.
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              window.setTimeout(resolve, 0);
            });
          });
        });
      },

      /** Closes the waiting window. */
      hide() {
        const dialog = document.getElementById("busy-overlay");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Shows the waiting window while the task runs and closes it afterwards. */
      async run(message, task, options) {
        await Busy.show(message, options);
        try {
          return await task();
        } finally {
          Busy.hide();
        }
      },
    };

