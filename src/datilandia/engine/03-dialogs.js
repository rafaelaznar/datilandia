/* datilandia · engine · 03-dialogs (index.html 6787-6904) */
"use strict";

    /* =====================================================================
       1c · DATILANDIA'S OWN WINDOWS
       Confirmations, notices and prompts are windows of the program, with the
       same type, border and backdrop as the rest, instead of the browser's
       alert/confirm/prompt. They are asynchronous: the call is awaited.
       ===================================================================== */
    const Dialogs = {
      /** Answer used by the self-tests (null: ask the user). */
      answer: null,

      /** Messages asked, in order: the self-tests check them. */
      log: [],

      /** Question on screen, if any: { kind, resolve }. */
      pending: null,

      /** Wires the buttons and the keyboard of the window. */
      bind() {
        document.getElementById("dlg-ask-accept").addEventListener("click", () => Dialogs.finish(true));
        document.getElementById("dlg-ask-cancel").addEventListener("click", () => Dialogs.finish(false));
        const dialog = document.getElementById("dlg-ask");
        dialog.addEventListener("cancel", (event) => {
          // Esc answers no and closes, as the browser's confirm did.
          event.preventDefault();
          Dialogs.finish(false);
        });
        document.getElementById("dlg-ask-input").addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            Dialogs.finish(true);
          }
        });
      },

      /** Asks for confirmation; true when the user accepts. */
      confirm(message, options) {
        return Dialogs.ask("confirm", message, options).then((value) => value === true);
      },

      /** Shows a notice; it resolves when the window is closed. */
      alert(message, options) {
        return Dialogs.ask("alert", message, options).then(() => undefined);
      },

      /** Asks for a text; null when cancelled. */
      prompt(message, options) {
        return Dialogs.ask("prompt", message, options).then((value) => (value === false ? null : value));
      },

      /** Opens the window and returns a promise with the answer: true/false
       *  for a confirmation or a notice, the text (or false) for a prompt.
       *  With `Dialogs.answer` set (self-tests) it answers at once. */
      ask(kind, message, options) {
        const config = options || {};
        if (Dialogs.answer !== null) {
          Dialogs.log.push(String(message));
          const answer = Dialogs.answer;
          return Promise.resolve(kind === "prompt"
            ? (answer === false || answer === null ? false : String(answer))
            : Boolean(answer));
        }
        const dialog = document.getElementById("dlg-ask");
        // Only one question at a time: an open one is answered no.
        if (dialog.open) {
          Dialogs.finish(false);
        }
        const promise = new Promise((resolve) => {
          Dialogs.pending = { kind, resolve };
        });
        document.getElementById("dlg-ask-titulo").textContent = I18n.t(
          kind === "alert" ? "dialogs.alertTitle" : kind === "prompt" ? "dialogs.promptTitle" : "dialogs.confirmTitle",
        );
        document.getElementById("dlg-ask-message").textContent = String(message);
        const input = document.getElementById("dlg-ask-input");
        const isPrompt = kind === "prompt";
        input.hidden = !isPrompt;
        input.value = isPrompt ? String(config.value || "") : "";
        input.placeholder = config.placeholder || "";
        document.getElementById("dlg-ask-cancel").hidden = kind === "alert";
        document.getElementById("dlg-ask-accept").textContent = config.acceptLabel
          || I18n.t(kind === "alert" ? "dialogs.close" : "dialogs.accept");
        document.getElementById("dlg-ask-cancel").textContent = config.cancelLabel || I18n.t("dialogs.cancel");
        dialog.returnValue = "";
        dialog.showModal();
        if (isPrompt) {
          input.focus();
          input.select();
        } else {
          document.getElementById("dlg-ask-accept").focus();
        }
        return promise;
      },

      /** Closes the open window and answers its promise. */
      finish(accepted) {
        const dialog = document.getElementById("dlg-ask");
        const pending = Dialogs.pending;
        Dialogs.pending = null;
        if (dialog.open) {
          dialog.close();
        }
        if (!pending) {
          return;
        }
        let value = accepted;
        if (pending.kind === "prompt") {
          value = accepted ? document.getElementById("dlg-ask-input").value : false;
        }
        pending.resolve(value);
      },

      /** Forgets the answers and messages of the self-tests. */
      reset() {
        Dialogs.answer = null;
        Dialogs.log = [];
      },
    };

