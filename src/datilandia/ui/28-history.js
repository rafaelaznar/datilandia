/* datilandia · ui · 28-history (index.html 30637-30791) */
"use strict";

    /* =====================================================================
       9d · HISTORY OF VISITED PLACES
       The URL never changes, so the place on screen is saved internally:
       a bar under the main one keeps a link to every place visited.
       ===================================================================== */

    const UiHistory = {
      /** Visited places, oldest first; each one is
       *  { key, view, table, query, script }. */
      entries: [],

      /** How many places the bar keeps at most (the 10 last visits). */
      MAX: 10,

      /** True while going back from the bar, so the visit is not recorded. */
      navigating: false,

      /** Place matching the state on screen, or null if it has none. */
      place() {
        const view = Ui.state.view;
        if (view === "table") {
          const table = Ui.state.activeTable;
          return table ? { key: `table|${table}`, view, table, query: null, script: null } : null;
        }
        if (view === "query") {
          const query = Ui.state.activeQuery;
          return query ? { key: `query|${query}`, view, table: null, query, script: null } : null;
        }
        if (view === "script") {
          const script = Ui.state.activeScript;
          return script ? { key: `script|${script}`, view, table: null, query: null, script } : null;
        }
        return { key: `view|${view}`, view, table: null, query: null, script: null };
      },

      /** Records the place on screen (called from Ui.showView). */
      record() {
        if (UiHistory.navigating) {
          return;
        }
        const place = UiHistory.place();
        if (!place) {
          return;
        }
        const last = UiHistory.entries[UiHistory.entries.length - 1];
        if (last && last.key === place.key) {
          return;
        }
        UiHistory.remember(place);
        UiHistory.render();
      },

      /** Puts a place at the end of the list (the most recent one). */
      remember(place) {
        const position = UiHistory.entries.findIndex((entry) => entry.key === place.key);
        if (position >= 0) {
          UiHistory.entries.splice(position, 1);
        }
        UiHistory.entries.push(place);
        if (UiHistory.entries.length > UiHistory.MAX) {
          UiHistory.entries.shift();
        }
      },

      /** Does the place still point at something that exists? */
      exists(place) {
        if (place.view === "table") {
          return Boolean(Model.findTable(Store.project, place.table));
        }
        if (place.view === "query") {
          return Store.project.queries.some((query) => query.name === place.query);
        }
        if (place.view === "script") {
          return Store.project.scripts.some((script) => script.name === place.script);
        }
        return true;
      },

      /** Brief name of a place for the bar. */
      describe(place) {
        if (place.view === "table") {
          return I18n.t("history.table", { name: place.table });
        }
        if (place.view === "query") {
          return I18n.t("history.query", { name: place.query });
        }
        if (place.view === "script") {
          return I18n.t("history.script", { name: place.script });
        }
        return I18n.t(`history.view.${place.view}`);
      },

      /** Repaints the bar with the visited places (dropping the dead links). */
      render() {
        const list = document.getElementById("history-list");
        if (!list) {
          return;
        }
        UiHistory.entries = UiHistory.entries.filter((place) => UiHistory.exists(place));
        const current = UiHistory.place();
        const currentKey = current ? current.key : null;
        list.textContent = "";
        UiHistory.entries.forEach((place) => {
          const item = document.createElement("li");
          if (place.key === currentKey) {
            item.className = "current";
          }
          const link = document.createElement("button");
          link.type = "button";
          link.textContent = UiHistory.describe(place);
          link.title = I18n.t("history.tip", { name: UiHistory.describe(place) });
          link.addEventListener("click", () => UiHistory.go(place));
          item.appendChild(link);
          list.appendChild(item);
        });
        const bar = document.getElementById("history-bar");
        if (bar) {
          bar.scrollLeft = bar.scrollWidth;
        }
      },

      /** Goes back to a visited place without recording it again. */
      go(place) {
        if (!UiHistory.exists(place)) {
          return;
        }
        UiHistory.remember(place);
        UiHistory.navigating = true;
        try {
          if (place.view === "table") {
            Ui.selectTable(place.table);
          } else if (place.view === "query") {
            UiQueries.select(place.query);
          } else if (place.view === "script") {
            UiScripts.select(place.script);
          } else if (place.view === "tables" || place.view === "queries") {
            UiSummary.show(place.view);
          } else if (place.view === "relations") {
            UiRelations.show();
          } else if (place.view === "import") {
            Ui.showView("import");
            setStatus(I18n.t("global.importStatus"));
          } else {
            Ui.state.activeTable = null;
            Ui.state.activeQuery = null;
            Ui.showView("vacio");
            setStatus(I18n.t("global.homeStatus"));
          }
        } finally {
          UiHistory.navigating = false;
        }
        UiHistory.render();
      },
    };

