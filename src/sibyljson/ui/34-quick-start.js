/* sibyljson · ui · 34-quick-start */
"use strict";

    /* =====================================================================
       15 · QUICK START NOTICE
       Instead of the usual first message, the status bar shows how to open
       the example projects: centred and in red, in the language in use. The
       first action of the user removes it and leaves the bar free for the
       messages of the application, except using the language selector: the
       notice stays and is written in the new language.
       ===================================================================== */

    const QuickStart = {
      /** Events that count as an action of the user. */
      ACTION_EVENTS: ["pointerdown", "keydown", "touchstart", "wheel", "click"],

      /** The text on screen; null while the notice is not shown. */
      text: null,

      /** Is the target of an event the language selector (or inside it)?
       *  Using it is not a reason to remove the notice. */
      isLanguageControl(target) {
        return target instanceof Element && target.closest("#language-select") !== null;
      },

      /** Puts the notice in the status bar, in the language in use. */
      show() {
        const status = document.getElementById("status");
        if (!status) {
          return;
        }
        QuickStart.text = I18n.t("quickStart");
        status.textContent = QuickStart.text;
        status.classList.add("quick-start");
      },

      /** Removes the notice; the status bar is free for the next message. */
      hide() {
        const status = document.getElementById("status");
        if (!status || QuickStart.text === null) {
          return;
        }
        status.classList.remove("quick-start");
        // Only the notice is cleared: a message written by the application in
        // the meantime is kept.
        if (status.textContent === QuickStart.text) {
          status.textContent = "";
        }
        QuickStart.text = null;
      },

      /** The first user action hides the notice, except using the language
       *  selector: the notice stays and changes its language. */
      bind() {
        QuickStart.ACTION_EVENTS.forEach((type) => {
          document.addEventListener(type, (event) => {
            if (QuickStart.isLanguageControl(event.target)) {
              return;
            }
            QuickStart.hide();
          }, { capture: true, passive: true });
        });
        const select = document.getElementById("language-select");
        if (select) {
          select.addEventListener("change", () => {
            if (QuickStart.text !== null) {
              QuickStart.show();
            }
          });
        }
      },

      /** Shows it after the interface has applied the language of the session. */
      start() {
        QuickStart.show();
        QuickStart.bind();
      },
    };

    document.addEventListener("DOMContentLoaded", () => QuickStart.start());
