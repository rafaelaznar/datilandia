/* datilandia · ui · 26-keyword-search (index.html 30313-30470) */
"use strict";

    /* =====================================================================
       9e · KEYWORD SEARCH
       A window with a text field and the tables, queries and scripts whose
       name, description or keywords contain every term written. Picking a
       result closes the window and opens that table, query or script.
       ===================================================================== */
    const UiKeywordSearch = {
      dialog() {
        return document.getElementById("dlg-keyword-search");
      },

      input() {
        return document.getElementById("keyword-search-input");
      },

      results() {
        return document.getElementById("keyword-search-results");
      },

      /** Terms of the search: lower-case words separated by spaces or commas. */
      terms() {
        return String(UiKeywordSearch.input().value)
          .toLowerCase()
          .split(/[\s,]+/)
          .filter((term) => term !== "");
      },

      /** Tables, queries and scripts whose name, description or keywords
       *  contain every term (all of them when the box is empty), ordered by
       *  name and then by kind. */
      matches() {
        const terms = UiKeywordSearch.terms();
        const found = [];
        const consider = (kind, item) => {
          const keywords = (item.keywords || []).map((keyword) => String(keyword).toLowerCase());
          const haystack = [item.name, item.description || "", ...keywords].join("\n").toLowerCase();
          if (!terms.every((term) => haystack.includes(term))) {
            return;
          }
          found.push({
            kind: kind,
            name: item.name,
            description: item.description || "",
            keywords: item.keywords || [],
          });
        };
        (Store.project.tables || []).forEach((table) => consider("table", table));
        (Store.project.queries || []).forEach((query) => consider("query", query));
        (Store.project.scripts || []).forEach((script) => consider("script", script));
        found.sort((left, right) => left.name.localeCompare(right.name) || left.kind.localeCompare(right.kind));
        return found;
      },

      /** Repaints the result list for the text in the box. */
      render() {
        const results = UiKeywordSearch.results();
        const count = document.getElementById("keyword-search-count");
        results.textContent = "";
        const matches = UiKeywordSearch.matches();
        const terms = UiKeywordSearch.terms();
        count.textContent = matches.length > 0
          ? I18n.t("keywordSearch.resultsCount", { count: matches.length })
          : "";
        if (matches.length === 0) {
          const empty = document.createElement("p");
          empty.className = "muted";
          empty.textContent = I18n.t(
            terms.length === 0 ? "keywordSearch.empty" : "keywordSearch.noResults",
          );
          results.appendChild(empty);
          return;
        }
        matches.forEach((match) => {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.kind = match.kind;
          button.dataset.name = match.name;
          const refKey = match.kind === "table"
            ? "ui.refTable"
            : (match.kind === "query" ? "ui.refQuery" : "ui.refScript");
          button.title = I18n.t(refKey, { name: match.name });
          const badge = document.createElement("span");
          badge.className = "kind-icon";
          badge.dataset.kind = match.kind;
          badge.appendChild(Ui.icon(match.kind === "table" ? "table" : (match.kind === "query" ? "query" : "script")));
          badge.setAttribute("aria-hidden", "true");
          const name = document.createElement("span");
          name.className = "result-name";
          name.textContent = match.name;
          const detail = document.createElement("span");
          detail.className = "result-keywords";
          const description = String(match.description || "").trim();
          detail.textContent = description !== "" ? description : Ui.keywordsText(match.keywords);
          button.appendChild(badge);
          button.appendChild(name);
          button.appendChild(detail);
          results.appendChild(button);
        });
      },

      /** Opens the window with the box empty and the keyboard on it. */
      show() {
        const dialog = UiKeywordSearch.dialog();
        UiKeywordSearch.input().value = "";
        UiKeywordSearch.render();
        if (!dialog.open) {
          dialog.showModal();
        }
        UiKeywordSearch.input().focus();
      },

      close() {
        const dialog = UiKeywordSearch.dialog();
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Closes the window and opens the chosen table, query or script. */
      open(kind, name) {
        UiKeywordSearch.close();
        if (kind === "script") {
          UiScripts.select(name);
        } else if (kind === "table") {
          Ui.selectTable(name);
        } else {
          UiQueries.select(name);
        }
      },

      bind() {
        document.getElementById("btn-keyword-search").addEventListener("click", () => UiKeywordSearch.show());
        document.getElementById("btn-close-keyword-search").addEventListener("click", () => UiKeywordSearch.close());
        UiKeywordSearch.input().addEventListener("input", () => UiKeywordSearch.render());
        UiKeywordSearch.input().addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            const first = UiKeywordSearch.results().querySelector("button[data-name]");
            if (first) {
              event.preventDefault();
              first.click();
            }
          }
        });
        UiKeywordSearch.results().addEventListener("click", (event) => {
          const button = event.target.closest("button[data-name]");
          if (button) {
            UiKeywordSearch.open(button.dataset.kind, button.dataset.name);
          }
        });
        UiKeywordSearch.dialog().addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            UiKeywordSearch.close();
          }
        });
      },
    };

