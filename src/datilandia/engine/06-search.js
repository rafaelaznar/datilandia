/* datilandia · engine · 06-search (index.html 8553-8700) */
"use strict";

    /* =====================================================================
       2b · SEARCH AND REPLACE IN TABLES
       Matches of a text — with «*» as a wildcard — in a whole table or in one
       column, and replacement of every occurrence.
       ===================================================================== */
    const Search = {
      /** Compiles the pattern into a global regular expression: «*» stands for any
       *  sequence of characters and «?» for a single one; the rest is searched
       *  literally. It is case-insensitive unless options.matchCase is true.
       *  Returns null for an empty pattern (an empty search does not search). */
      compile(pattern, options) {
        const text = String(pattern);
        if (text === "") {
          return null;
        }
        const parts = text.split("*").map((part) => Search.chunk(part));
        // A bare «*» stands for the whole value; chained with text, every
        // wildcard takes as little as possible, so «a*z» stands for each stretch
        // (and not for everything between the first «a» and the last «z»).
        const source = parts.every((part) => part === "") ? ".*" : parts.join(".*?");
        // Flag «s»: the wildcard also crosses the line breaks of a cell.
        return new RegExp(source, options && options.matchCase ? "gs" : "gis");
      },

      /** Piece of pattern without wildcards: the text is searched literally and
       *  every «?» stands for a single character. */
      chunk(text) {
        return String(text).split("?").map((part) => Utils.escapeRegExp(part)).join(".");
      },

      /** Fields where the search looks: all of the table, or only the given
       *  column (null or "" = all). A column that does not exist gives none. */
      targetFields(table, column) {
        if (!column) {
          return table.fields.slice();
        }
        return table.fields.filter((field) => field.name === column);
      },

      /** Fields where the replacement writes: those of the search except the
       *  auto-increment ID field, which the application owns and never touches. */
      writableFields(table, column) {
        return Search.targetFields(table, column).filter((field) => field.name !== table.idField);
      },

      /** Number of matches of a regular expression in a value (the empty matches
       *  of a wildcard do not count). */
      count(value, regex) {
        const found = String(value).match(regex);
        return found ? found.filter((match) => match !== "").length : 0;
      },

      /** Matches of the pattern in the table: one card per cell
       *  { index, field, value, count }, by fields and by rows. Null cells are
       *  not searched. */
      find(table, pattern, column, options) {
        const regex = Search.compile(pattern, options);
        const cells = [];
        if (!regex) {
          return cells;
        }
        Search.targetFields(table, column).forEach((field) => {
          table.rows.forEach((row, index) => {
            const value = row[field.name];
            if (value === null || value === undefined) {
              return;
            }
            const count = Search.count(value, regex);
            if (count > 0) {
              cells.push({ index, field: field.name, value, count });
            }
          });
        });
        return cells;
      },

      /** Splits a value into { text, match } stretches to highlight the matches
       *  on screen (empty stretches are left out). */
      segments(value, pattern, options) {
        const text = String(value);
        const regex = Search.compile(pattern, options);
        if (!regex) {
          return [{ text, match: false }];
        }
        const segments = [];
        let last = 0;
        for (const found of text.matchAll(regex)) {
          if (found[0] === "") {
            continue;
          }
          if (found.index > last) {
            segments.push({ text: text.slice(last, found.index), match: false });
          }
          segments.push({ text: found[0], match: true });
          last = found.index + found[0].length;
        }
        if (last < text.length) {
          segments.push({ text: text.slice(last), match: false });
        }
        return segments;
      },

      /** Replaces the pattern in every target cell of the table (never in the ID
       *  field). The resulting value is read as when editing a cell (number,
       *  boolean, null or text). Returns { cells, count, rows, fields }: the
       *  changed cells — with their value before and after —, the total number
       *  of replacements and the rows and fields affected. */
      replace(table, pattern, replacement, column, options) {
        const regex = Search.compile(pattern, options);
        const text = String(replacement);
        const cells = [];
        const rows = new Set();
        const fields = new Set();
        if (!regex) {
          return { cells, count: 0, rows: [], fields: [] };
        }
        Search.writableFields(table, column).forEach((field) => {
          table.rows.forEach((row, index) => {
            const value = row[field.name];
            if (value === null || value === undefined) {
              return;
            }
            let count = 0;
            const updated = String(value).replace(regex, (found) => {
              if (found === "") {
                return found;
              }
              count += 1;
              return text;
            });
            if (count === 0) {
              return;
            }
            row[field.name] = Utils.inferValue(updated);
            cells.push({ index, field: field.name, before: value, after: row[field.name], count });
            rows.add(index);
            fields.add(field.name);
          });
        });
        return {
          cells,
          count: cells.reduce((total, cell) => total + cell.count, 0),
          rows: [...rows],
          fields: [...fields],
        };
      },
    };

