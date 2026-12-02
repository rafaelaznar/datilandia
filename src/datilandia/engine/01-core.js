/* datilandia · engine · 01-core (index.html 6526-6717) */
    "use strict";

    /** Public namespace (self-tests and external automation). */
    window.datilandia = window.datilandia || {};

    /* =====================================================================
       1 · UTILITIES
       Pure helper functions: name sanitising, value conversion, formatting,
       files and text utilities.
       ===================================================================== */
    const Utils = {
      /** Turns a text into a safe identifier: no accents, lower case and «_»
       *  instead of non-alphanumeric characters. */
      slugify(value) {
        return String(value)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "");
      },

      /** Converts a cell text to its value: number, boolean, null or text. */
      inferValue(raw) {
        const text = String(raw).trim();
        if (text === "") {
          return null;
        }
        if (/^-?\d+(\.\d+)?$/.test(text)) {
          return Number(text);
        }
        const lower = text.toLowerCase();
        if (lower === "true") {
          return true;
        }
        if (lower === "false") {
          return false;
        }
        return text;
      },

      /** Kind name of a value that is not scalar ("array", "object"…) or null
       *  when it is a valid cell value: text, number, boolean or null. */
      nonScalarKind(value) {
        if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
          return null;
        }
        return Array.isArray(value) ? "array" : typeof value;
      },

      /** Numeric value of a datum: a number, or a text that stands for an
       *  integer/decimal (surrounding spaces do not count). null if not numeric. */
      numericValue(value) {
        if (typeof value === "number") {
          return value;
        }
        if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())) {
          return Number(value.trim());
        }
        return null;
      },

      /** Text representation of a value, for display. */
      formatValue(value) {
        if (value === null || value === undefined) {
          return "null";
        }
        return String(value);
      },

      /** “1 row” or “8 rows”. */
      rowsText(value) {
        return I18n.t("misc.rowCount", { count: value });
      },

      /** Converts a query result ({ columns, rows }) to CSV text. Cells holding
       *  the delimiter, quotes or line breaks are quoted (quotes doubled) and
       *  null is written empty. With options.decimalComma numbers use a comma. */
      resultToCsv(result, options) {
        const delimiter = options.delimiter;
        const encode = (value) => {
          if (value === null || value === undefined) {
            return "";
          }
          let text = String(value);
          if (options.decimalComma && typeof value === "number") {
            text = text.replace(".", ",");
          }
          if (text.includes(delimiter) || text.includes('"') || /[\r\n]/.test(text)) {
            return `"${text.replace(/"/g, '""')}"`;
          }
          return text;
        };
        const lines = [];
        if (options.header) {
          lines.push(result.columns.map(encode).join(delimiter));
        }
        result.rows.forEach((row) => {
          lines.push(row.map(encode).join(delimiter));
        });
        return lines.join("\r\n");
      },

      /** Converts a query result ({ columns, rows }) to an array of objects:
       *  one per row, with the column names as keys. A repeated column name
       *  keeps the value of its last column, since objects cannot repeat keys. */
      resultToJsonObjects(result) {
        return result.rows.map((row) => {
          const item = {};
          result.columns.forEach((column, index) => {
            item[column] = index < row.length ? row[index] : null;
          });
          return item;
        });
      },

      /** Splits a total of rows into pages and describes the current page:
       *  { page, pages, start, end, startIndex, endIndex, text }. */
      pageInfo(total, page, size) {
        const perPage = Math.max(1, Math.floor(size) || 1);
        const pages = Math.max(1, Math.ceil(total / perPage));
        const safePage = Math.min(Math.max(Math.floor(page) || 0, 0), pages - 1);
        const startIndex = safePage * perPage;
        const endIndex = Math.min(startIndex + perPage, total);
        const start = total === 0 ? 0 : startIndex + 1;
        const text = total === 0
          ? I18n.t("utils.zeroRowsPerPage", { perPage: perPage })
          : I18n.t("utils.rowsPageInfo", { start: start, end: endIndex, total: total, page: safePage + 1, pages: pages, perPage: perPage });
        return { page: safePage, pages, start, end: endIndex, startIndex, endIndex, text };
      },

      /** Deep copy of a JSON-serialisable structure. */
      cloneJson(value) {
        return JSON.parse(JSON.stringify(value));
      },

      /** Downloads a text as a file in the browser. */
      downloadText(fileName, text, mime) {
        Utils.downloadChunks(fileName, [text], mime);
      },

      /** Downloads already-prepared chunks. Building the Blob from the chunks
       *  avoids joining them into one string, which fails on very large files
       *  with «Invalid string length». */
      downloadChunks(fileName, chunks, mime) {
        const blob = new Blob(chunks, { type: mime || "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      },

      /** Levenshtein edit distance (for “did you mean…?” suggestions). */
      levenshtein(a, b) {
        const source = String(a);
        const target = String(b);
        const costs = [];
        for (let i = 0; i <= source.length; i += 1) {
          costs[i] = [i];
          for (let j = 1; j <= target.length; j += 1) {
            costs[i][j] = i === 0
              ? j
              : Math.min(
                costs[i - 1][j] + 1,
                costs[i][j - 1] + 1,
                costs[i - 1][j - 1] + (source[i - 1] === target[j - 1] ? 0 : 1),
              );
          }
        }
        return costs[source.length][target.length];
      },

      /** Name ready to be written in SQL: as it is when the lexer reads it as an
       *  identifier (letters, digits and «_», not starting with a digit and not a
       *  reserved word); otherwise between brackets. */
      sqlIdentifier(name) {
        const text = String(name);
        const simple = /^[\p{L}_][\p{L}\p{N}_]*$/u.test(text) && !SQL_KEYWORDS.includes(text.toUpperCase());
        return simple ? text : `[${text}]`;
      },

      /** Escapes the special characters of a regular expression so a text can be
       *  searched literally (used by the «*» wildcard search). */
      escapeRegExp(text) {
        return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      },
    };

