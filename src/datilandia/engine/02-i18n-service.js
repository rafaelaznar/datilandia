/* datilandia · engine · 02-i18n-service (index.html 6718-6786) */
"use strict";

    /* =====================================================================
       1b · INTERNATIONALISATION
       Messages live in the <script id="i18n-messages"> block: one flat
       dictionary per language, keyed by symbolic keys ("area.message").
       ===================================================================== */
    const I18n = {
      DEFAULT_LANGUAGE: "en",

      /** Supported languages: code → name shown in the language selector. */
      LANGUAGES: { en: "English", es: "Español" },

      current: "en",

      messages: window.datilandia.messages,

      /** Keys asked for that are in no dictionary (a bug; see the self-tests). */
      missing: new Set(),

      isSupported(code) {
        return Object.hasOwn(I18n.LANGUAGES, code);
      },

      /** Message for a key in the current language, falling back to English and
       *  then to the key itself. «{name}» placeholders are filled from params; a
       *  message written as { one, other } is a plural chosen by params.count. */
      t(key, params) {
        let message = I18n.messages[I18n.current][key];
        if (message === undefined) {
          message = I18n.messages[I18n.DEFAULT_LANGUAGE][key];
        }
        if (message === undefined) {
          I18n.missing.add(key);
          return key;
        }
        if (typeof message === "object") {
          message = params && params.count === 1 ? message.one : message.other;
        }
        if (!params) {
          return message;
        }
        return message.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(params, name) ? String(params[name]) : whole));
      },

      /** Switches the language and re-translates the static markup. */
      setLanguage(code) {
        I18n.current = I18n.isSupported(code) ? code : I18n.DEFAULT_LANGUAGE;
        document.documentElement.lang = I18n.current;
        I18n.applyDom(document);
      },

      /** Fills every element marked with data-i18n (text), data-i18n-html
       *  (trusted markup from the dictionary) or data-i18n-title /
       *  -placeholder / -aria-label (attributes). */
      applyDom(root) {
        root.querySelectorAll("[data-i18n]").forEach((element) => {
          element.textContent = I18n.t(element.dataset.i18n);
        });
        root.querySelectorAll("[data-i18n-html]").forEach((element) => {
          element.innerHTML = I18n.t(element.dataset.i18nHtml);
        });
        ["title", "placeholder", "aria-label"].forEach((attribute) => {
          const marker = `data-i18n-${attribute}`;
          root.querySelectorAll(`[${marker}]`).forEach((element) => {
            element.setAttribute(attribute, I18n.t(element.getAttribute(marker)));
          });
        });
      },
    };

