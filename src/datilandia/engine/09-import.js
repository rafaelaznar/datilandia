/* datilandia · engine · 09-import (index.html 10543-11346) */
"use strict";

    /* =====================================================================
       4 · IMPORT
       Reading CSV (configurable) and JSON, in batch and with a detailed report.
       ===================================================================== */

    /** Is it a plain JSON object (not null, not an array)? */
    function isPlainObject(value) {
      return value !== null && typeof value === "object" && !Array.isArray(value);
    }

    /** List of names in quotes, for error messages. */
    function quoteList(names) {
      return names.map((name) => `"${name}"`).join(", ");
    }

    /** Splits a CSV text into rows of cells (RFC 4180: double quotes,
     *  escaped "" quotes and line breaks inside quotes). Each row keeps the
     *  file line where it starts, for the error messages. */
    function splitCsvRows(text, delimiter) {
      const source = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
      const rows = [];
      const errors = [];
      let cells = [];
      let cell = "";
      let inQuotes = false;
      let line = 1;
      let rowStartLine = 1;
      for (let index = 0; index < source.length; index += 1) {
        const char = source[index];
        if (inQuotes) {
          if (char === '"') {
            if (source[index + 1] === '"') {
              cell += '"';
              index += 1;
            } else {
              inQuotes = false;
            }
          } else {
            if (char === "\n") {
              line += 1;
            }
            cell += char;
          }
          continue;
        }
        if (char === '"') {
          inQuotes = true;
        } else if (char === delimiter) {
          cells.push(cell);
          cell = "";
        } else if (char === "\n" || char === "\r") {
          if (char === "\r" && source[index + 1] === "\n") {
            index += 1;
          }
          cells.push(cell);
          rows.push({ cells, line: rowStartLine });
          cells = [];
          cell = "";
          line += 1;
          rowStartLine = line;
        } else {
          cell += char;
        }
      }
      if (inQuotes) {
        errors.push(I18n.t("importer.unclosedQuotes", { line: rowStartLine }));
      }
      if (cell !== "" || cells.length > 0) {
        cells.push(cell);
        rows.push({ cells, line: rowStartLine });
      }
      if (rows.length > 0) {
        // Trailing blank lines (sometimes several) are not rows.
        const isBlank = (row) => row.cells.length === 1 && row.cells[0] === "";
        while (rows.length > 0 && isBlank(rows[rows.length - 1])) {
          rows.pop();
        }
      }
      return { rows, errors };
    }

    /** Internal error used to stop a CSV stream as soon as the header is
     *  invalid, instead of reading a huge file to the end. */
    class CsvStreamAbort extends Error {
      constructor(result) {
        super("csv import aborted");
        this.result = result;
      }
    }

    /** Incremental CSV splitter with the same rules as splitCsvRows: RFC 4180
     *  quotes, escaped "" quotes and line breaks inside quotes. write() emits
     *  each complete row as { cells, line }; finish() closes the last row and
     *  returns the errors. Trailing blank lines are dropped. */
    function createCsvStreamParser(delimiter) {
      const errors = [];
      const blankRows = [];
      let cells = [];
      let cell = "";
      let inQuotes = false;
      let pendingQuote = false;
      let skipLF = false;
      let line = 1;
      let rowStartLine = 1;
      let first = true;

      function emit(row, onRow) {
        const blank = row.cells.length === 1 && row.cells[0] === "";
        if (blank) {
          blankRows.push(row);
          return;
        }
        if (blankRows.length > 0) {
          blankRows.forEach((pending) => onRow(pending));
          blankRows.length = 0;
        }
        onRow(row);
      }

      function endRow(onRow) {
        cells.push(cell);
        emit({ cells, line: rowStartLine }, onRow);
        cells = [];
        cell = "";
        line += 1;
        rowStartLine = line;
      }

      function write(text, onRow) {
        let index = 0;
        if (first && text.length > 0) {
          first = false;
          if (text.charCodeAt(0) === 0xFEFF) {
            index = 1;
          }
        }
        while (index < text.length) {
          const char = text[index];
          if (skipLF) {
            skipLF = false;
            if (char === "\n") {
              index += 1;
              continue;
            }
          }
          if (pendingQuote) {
            pendingQuote = false;
            if (char === '"') {
              cell += '"';
              index += 1;
              continue;
            }
            inQuotes = false;
            continue;
          }
          if (inQuotes) {
            if (char === '"') {
              // The next character decides between an escaped quote and the
              // closing quote; it may arrive in the next chunk.
              pendingQuote = true;
              index += 1;
              continue;
            }
            if (char === "\n") {
              line += 1;
            }
            cell += char;
            index += 1;
            continue;
          }
          if (char === '"') {
            inQuotes = true;
            index += 1;
            continue;
          }
          if (char === delimiter) {
            cells.push(cell);
            cell = "";
            index += 1;
            continue;
          }
          if (char === "\n" || char === "\r") {
            if (char === "\r") {
              skipLF = true;
            }
            endRow(onRow);
            index += 1;
            continue;
          }
          cell += char;
          index += 1;
        }
      }

      function finish(onRow) {
        if (pendingQuote) {
          pendingQuote = false;
          inQuotes = false;
        }
        if (inQuotes) {
          errors.push(I18n.t("importer.unclosedQuotes", { line: rowStartLine }));
        }
        if (cell !== "" || cells.length > 0) {
          cells.push(cell);
          emit({ cells, line: rowStartLine }, onRow);
          cells = [];
          cell = "";
        }
        blankRows.length = 0;
        return { errors };
      }

      return { write, finish };
    }

    const Importer = {
      /** Works out the CSV delimiter: the character that splits every one of the
       *  first lines into the same number of columns wins (with several, the one
       *  with more columns; on a tie → priority , ; tab | space). If none is
       *  constant, the one that appears in every line is chosen — to point at
       *  ragged rows — and, as a last resort, the comma. */
      detectDelimiter(text) {
        const candidates = [",", ";", "\t", "|", " "];
        const source = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
        const lines = source.split(/\r?\n/).filter((line) => line.trim() !== "").slice(0, 5);
        const countOutside = (line, candidate) => {
          let count = 0;
          let inQuotes = false;
          for (let index = 0; index < line.length; index += 1) {
            const char = line[index];
            if (char === '"') {
              inQuotes = !inQuotes;
            } else if (!inQuotes && char === candidate) {
              count += 1;
            }
          }
          return count;
        };
        const medidas = candidates.map((candidate) => {
          const counts = lines.map((line) => countOutside(line, candidate));
          return {
            candidate,
            counts,
            total: counts.reduce((sum, n) => sum + n, 0),
            constante: counts.every((n) => n === counts[0]),
            enAll: counts.length > 0 && counts.every((n) => n > 0),
          };
        });
        const constantes = medidas.filter((m) => m.constante && m.counts[0] + 1 >= 2);
        if (constantes.length > 0) {
          let mejor = constantes[0];
          constantes.forEach((m) => {
            if (m.counts[0] > mejor.counts[0]) {
              mejor = m;
            }
          });
          return mejor.candidate;
        }
        const enAll = medidas.filter((m) => m.enAll);
        if (enAll.length > 0) {
          let mejor = enAll[0];
          enAll.forEach((m) => {
            if (m.total > mejor.total) {
              mejor = m;
            }
          });
          return mejor.candidate;
        }
        return ",";
      },

      /** Turns the delimiter option of the interface into a real character. */
      resolveDelimiter(text, config) {
        if (config.delimiter === "auto") {
          return Importer.detectDelimiter(text);
        }
        if (config.delimiter === "tab") {
          return "\t";
        }
        if (config.delimiter === "space") {
          return " ";
        }
        if (config.delimiter === "otro") {
          const custom = String(config.customDelimiter || "").slice(0, 1);
          return custom || Importer.detectDelimiter(text);
        }
        return config.delimiter;
      },

      /** Value stored in a cell of the type chosen for its column. `rawText`
       *  marks the cells that are still the raw text of a CSV, so a code such
       *  as «00123» keeps its zeros when the type is text. Returns { ok, value }. */
      cellValue(raw, type, rawText) {
        if (raw === null || raw === undefined) {
          return { ok: true, value: null };
        }
        if (type === "string") {
          if (!rawText) {
            return { ok: true, value: typeof raw === "string" ? raw : String(raw) };
          }
          const text = String(raw).trim();
          return { ok: true, value: text === "" ? null : text };
        }
        if (type === "number") {
          if (typeof raw === "number") {
            return { ok: true, value: raw };
          }
          if (typeof raw !== "string") {
            return { ok: false, value: null };
          }
          if (rawText && raw.trim() === "") {
            return { ok: true, value: null };
          }
          const number = Utils.numericValue(raw);
          return number === null ? { ok: false, value: null } : { ok: true, value: number };
        }
        return Importer.booleanValue(raw);
      },

      /** Value of a cell of a boolean column: null and the text «null» become
       *  null; false, zero and the empty cell become false; any other number
       *  or text becomes true. */
      booleanValue(raw) {
        if (typeof raw === "string") {
          const text = raw.trim();
          const lower = text.toLowerCase();
          if (lower === "null") {
            return { ok: true, value: null };
          }
          if (lower === "false" || text === "") {
            return { ok: true, value: false };
          }
          return { ok: true, value: Utils.numericValue(text) !== 0 };
        }
        if (raw === false || raw === 0) {
          return { ok: true, value: false };
        }
        return { ok: true, value: true };
      },

      /** Type that each column of the read data suggests: the most general of
       *  its values (boolean < number < text); a column without values is text. */
      detectTypes(parsed) {
        const rawText = parsed.format !== "JSON";
        return parsed.fields.map((field, index) => {
          let best = null;
          let bestRank = 0;
          parsed.rows.forEach((values) => {
            const raw = Array.isArray(values) ? values[index] : values[field.name];
            const value = rawText ? Utils.inferValue(raw) : raw;
            if (value === null || value === undefined) {
              return;
            }
            const rank = Model.TYPE_RANK[typeof value] || 0;
            if (rank > bestRank) {
              best = typeof value;
              bestRank = rank;
            }
          });
          return best === null ? "string" : best;
        });
      },

      /** Read data with every cell stored in the type chosen for its column.
       *  Returns { ok, rows, errors }: rows keeps the shape of the parsed rows
       *  (arrays for CSV, objects for JSON) and errors lists the cells that do
       *  not fit, saying which row, column and value. */
      withTypes(parsed, types) {
        const rawText = parsed.format !== "JSON";
        const errors = [];
        const store = (rowIndex, fieldIndex, raw) => {
          const type = types[fieldIndex] || "string";
          const cell = Importer.cellValue(raw, type, rawText);
          if (!cell.ok) {
            errors.push(I18n.t("importer.cannotConvert", {
              row: rowIndex + 1,
              field: parsed.fields[fieldIndex].name,
              value: Utils.formatValue(raw),
              type: type,
            }));
          }
          return cell.value;
        };
        const rows = parsed.rows.map((values, rowIndex) => {
          if (Array.isArray(values)) {
            return values.map((raw, index) => store(rowIndex, index, raw));
          }
          const row = {};
          parsed.fields.forEach((field, index) => {
            row[field.name] = store(rowIndex, index, values[field.name]);
          });
          return row;
        });
        return { ok: errors.length === 0, rows: errors.length === 0 ? rows : [], errors };
      },

      /** Reads a file and returns its data parsed, without creating anything.
       *  Returns { ok, fields, rows, errors, skipped, format }. */
      async readFile(file, config) {
        const json = /\.json$/i.test(file.name);
        if (typeof file.stream === "function") {
          return json
            ? await Importer.parseJsonStream(file.stream())
            : await Importer.parseCsvStream(file.stream(), config);
        }
        let text;
        try {
          text = await file.text();
        } catch (err) {
          return {
            ok: false,
            fields: [],
            rows: [],
            errors: [I18n.t("importer.readFailed", { message: err.message })],
            skipped: [],
            format: json ? "JSON" : "CSV",
          };
        }
        return Importer.parseText(text, { config, format: json ? "json" : "csv" });
      },

      /** Table name from a file name, without the extension. */
      tableNameFromFile(fileName) {
        const base = String(fileName).replace(/\.[^.]+$/, "");
        return Utils.slugify(base) || I18n.t("importPanel.defaultTableName");
      },

      /** Turns a CSV text into fields and rows.
       *  Options: { delimiter, header, infer, skipInvalid }.
       *  Returns { ok, fields, rows, errors, skipped }. */
      parseCsv(text, options) {
        const config = Object.assign({ delimiter: ",", header: true, infer: true, skipInvalid: false }, options);
        const split = splitCsvRows(text, config.delimiter);
        const errors = split.errors.slice();
        const skipped = [];
        let rows = split.rows;
        if (rows.length === 0) {
          return { ok: false, fields: [], rows: [], errors: [I18n.t("importer.csvEmpty")], skipped };
        }
        let fields;
        if (config.header) {
          const headerErrors = [];
          const names = new Set();
          rows[0].cells.forEach((rawName, index) => {
            const name = rawName.trim();
            if (name === "") {
              headerErrors.push(I18n.t("importer.headerUnnamedColumn", { column: index + 1 }));
            } else if (names.has(name)) {
              headerErrors.push(I18n.t("importer.headerDuplicateField", { column: index + 1, fieldName: name }));
            }
            names.add(name);
          });
          if (headerErrors.length > 0) {
            return { ok: false, fields: [], rows: [], errors: headerErrors, skipped };
          }
          fields = rows[0].cells.map((rawName) => ({ name: rawName.trim(), description: null }));
          rows = rows.slice(1);
        } else {
          fields = rows[0].cells.map((cell, index) => ({ name: `c${index + 1}`, description: null }));
        }
        const width = fields.length;
        const data = [];
        rows.forEach((row) => {
          if (row.cells.length !== width) {
            const message = I18n.t("importer.rowWidthMismatch", { line: row.line, expected: width, found: row.cells.length });
            if (config.skipInvalid) {
              skipped.push(message);
            } else {
              errors.push(message);
            }
            return;
          }
          data.push(row.cells.map((cell) => (config.infer ? Utils.inferValue(cell) : cell)));
        });
        if (errors.length > 0) {
          return { ok: false, fields, rows: [], errors, skipped };
        }
        return { ok: true, fields, rows: data, errors: [], skipped };
      },

      /** Reads a CSV file as a stream and turns it into fields and rows,
       *  without joining the whole file into one string.
       *  Options: { delimiter, customDelimiter, header, infer, skipInvalid }.
       *  Returns { ok, fields, rows, errors, skipped, format }. */
      async parseCsvStream(stream, options) {
        const config = Object.assign({ delimiter: ",", header: true, infer: true, skipInvalid: false }, options);
        const reader = stream.getReader();
        const decoder = new TextDecoder();
        try {
          let prefix = "";
          if (config.delimiter === "auto" || config.delimiter === "otro") {
            // Read just enough to detect the delimiter without loading the file.
            let newlines = 0;
            while (prefix.length < 128 * 1024 && newlines < 5) {
              const { value, done } = await reader.read();
              if (done) {
                break;
              }
              const chunk = decoder.decode(value, { stream: true });
              prefix += chunk;
              for (let index = 0; index < chunk.length; index += 1) {
                if (chunk[index] === "\n") {
                  newlines += 1;
                }
              }
            }
          }
          const delimiter = Importer.resolveDelimiter(prefix, config);
          const parser = createCsvStreamParser(delimiter);
          const errors = [];
          const skipped = [];
          const data = [];
          let fields = [];
          let width = 0;
          let sawRow = false;

          const addRow = (row) => {
            if (row.cells.length !== width) {
              const message = I18n.t("importer.rowWidthMismatch", { line: row.line, expected: width, found: row.cells.length });
              if (config.skipInvalid) {
                skipped.push(message);
              } else {
                errors.push(message);
              }
              return;
            }
            data.push(row.cells.map((cell) => (config.infer ? Utils.inferValue(cell) : cell)));
          };

          const onRow = (row) => {
            if (!sawRow) {
              sawRow = true;
              if (config.header) {
                const headerErrors = [];
                const names = new Set();
                row.cells.forEach((rawName, index) => {
                  const name = rawName.trim();
                  if (name === "") {
                    headerErrors.push(I18n.t("importer.headerUnnamedColumn", { column: index + 1 }));
                  } else if (names.has(name)) {
                    headerErrors.push(I18n.t("importer.headerDuplicateField", { column: index + 1, fieldName: name }));
                  }
                  names.add(name);
                });
                if (headerErrors.length > 0) {
                  throw new CsvStreamAbort({ ok: false, fields: [], rows: [], errors: headerErrors, skipped: [], format: "CSV" });
                }
                fields = row.cells.map((rawName) => ({ name: rawName.trim(), description: null }));
                width = fields.length;
                return;
              }
              fields = row.cells.map((cell, index) => ({ name: `c${index + 1}`, description: null }));
              width = fields.length;
            }
            addRow(row);
          };

          if (prefix !== "") {
            parser.write(prefix, onRow);
          }
          for (;;) {
            const { value, done } = await reader.read();
            if (done) {
              break;
            }
            parser.write(decoder.decode(value, { stream: true }), onRow);
          }
          parser.write(decoder.decode(), onRow);
          const split = parser.finish(onRow);
          errors.push(...split.errors);
          if (!sawRow) {
            return { ok: false, fields: [], rows: [], errors: [I18n.t("importer.csvEmpty")], skipped, format: "CSV" };
          }
          if (errors.length > 0) {
            return { ok: false, fields, rows: [], errors, skipped, format: "CSV" };
          }
          return { ok: true, fields, rows: data, errors: [], skipped, format: "CSV" };
        } catch (err) {
          if (err instanceof CsvStreamAbort) {
            return err.result;
          }
          return {
            ok: false,
            fields: [],
            rows: [],
            errors: [I18n.t("importer.readFailed", { message: err.message })],
            skipped: [],
            format: "CSV",
          };
        } finally {
          try {
            await reader.cancel();
          } catch (ignored) {
            // The stream was already closed.
          }
        }
      },

      /** Turns a JSON text (array of objects) into fields and rows.
       *  Returns { ok, fields, rows, errors, skipped }. */
      parseJsonTable(text) {
        let root;
        try {
          root = JSON.parse(text);
        } catch (err) {
          return { ok: false, fields: [], rows: [], errors: [I18n.t("persistence.invalidJson", { message: err.message })], skipped: [] };
        }
        return Importer.jsonTableFromValue(root);
      },

      /** Reads a JSON file as a stream and turns it into fields and rows. The
       *  file never has to fit in one string, so it can be of any size. */
      async parseJsonStream(stream) {
        let root;
        try {
          root = await parseJsonStreamValue(stream);
        } catch (err) {
          return {
            ok: false,
            fields: [],
            rows: [],
            errors: [I18n.t("persistence.invalidJson", { message: err.message })],
            skipped: [],
            format: "JSON",
          };
        }
        return { ...Importer.jsonTableFromValue(root), format: "JSON" };
      },

      /** Turns the value already read from a JSON file into fields and rows.
       *  The value must be an array of objects.
       *  Returns { ok, fields, rows, errors, skipped }. */
      jsonTableFromValue(root) {
        if (!Array.isArray(root)) {
          return { ok: false, fields: [], rows: [], errors: [I18n.t("importer.jsonMustBeArrayOfObjects")], skipped: [] };
        }
        if (root.length === 0) {
          return { ok: false, fields: [], rows: [], errors: [I18n.t("importer.arrayEmpty")], skipped: [] };
        }
        if (!isPlainObject(root[0])) {
          return { ok: false, fields: [], rows: [], errors: [I18n.t("importer.firstElementNotObject")], skipped: [] };
        }
        const fieldNames = Object.keys(root[0]);
        if (fieldNames.length === 0) {
          return { ok: false, fields: [], rows: [], errors: [I18n.t("importer.firstObjectEmpty")], skipped: [] };
        }
        const fields = fieldNames.map((name) => ({ name, description: null }));
        const nameSet = new Set(fieldNames);
        const errors = [];
        const rows = [];
        root.forEach((item, index) => {
          const label = I18n.t("importer.objectLabel", { number: index + 1 });
          if (!isPlainObject(item)) {
            errors.push(I18n.t("importer.elementNotObject", { label: label }));
            return;
          }
          const extra = Object.keys(item).filter((key) => !nameSet.has(key));
          const missing = fieldNames.filter((key) => !Object.hasOwn(item, key));
          if (extra.length > 0) {
            errors.push(I18n.t("persistence.undeclaredFields", { label: label, fields: quoteList(extra) }));
          }
          if (missing.length > 0) {
            errors.push(I18n.t("persistence.missingFields", { label: label, fields: quoteList(missing) }));
          }
          if (extra.length > 0 || missing.length > 0) {
            return;
          }
          fieldNames.forEach((name) => {
            const value = item[name];
            const kind = Utils.nonScalarKind(value);
            if (kind !== null) {
              errors.push(I18n.t("importer.valueTypeNested", { label: label, fieldName: name, kind: kind }));
            }
          });
          // The object already carries exactly the declared fields: keeping it
          // avoids copying every row of a very large JSON file.
          rows.push(item);
        });
        if (errors.length > 0) {
          return { ok: false, fields, rows: [], errors, skipped: [] };
        }
        return { ok: true, fields, rows, errors: [], skipped: [] };
      },

      /** Reads a text at hand (pasted or from a file) into fields and rows,
       *  without touching the project. Options: { config, format }, where format
       *  is "csv", "json" or "auto" (JSON when the text starts with «[» or «{»).
       *  Returns { ok, fields, rows, errors, skipped, format }. */
      parseText(text, options) {
        const isJson = options.format === "json"
          || (options.format === "auto" && /^\s*[\[{]/.test(text));
        const result = isJson
          ? Importer.parseJsonTable(text)
          : Importer.parseCsv(text, {
            delimiter: Importer.resolveDelimiter(text, options.config),
            header: options.config.header,
            infer: options.config.infer !== false,
            skipInvalid: options.config.skipInvalid,
          });
        return {
          ok: result.ok,
          fields: result.fields,
          rows: result.rows,
          errors: result.errors,
          skipped: result.skipped,
          format: isJson ? "JSON" : "CSV",
        };
      },

      /** Imports a text at hand (pasted or from a file) and creates its table.
       *  Options: { fileName, baseName, config, format }, where format is
       *  "csv", "json" or "auto" (JSON when the text starts with «[» or «{»).
       *  Returns a report { fileName, table, rows, ok, errors, skipped, format }. */
      importText(project, text, options) {
        return Importer.importParsed(project, Importer.parseText(text, options), options);
      },

      /** Imports data that has already been read and parsed and creates its
       *  table. Options: { fileName, baseName, config, format }.
       *  Returns a report { fileName, table, rows, ok, errors, skipped, format }. */
      importParsed(project, parsed, options) {
        if (!parsed.ok) {
          return {
            fileName: options.fileName,
            table: null,
            rows: 0,
            ok: false,
            errors: parsed.errors,
            skipped: parsed.skipped,
            format: parsed.format,
          };
        }
        const types = options.fieldTypes || null;
        let data = parsed;
        if (types) {
          const converted = Importer.withTypes(parsed, types);
          if (!converted.ok) {
            return {
              fileName: options.fileName,
              table: null,
              rows: 0,
              ok: false,
              errors: converted.errors,
              skipped: parsed.skipped,
              format: parsed.format,
            };
          }
          data = { ...parsed, rows: converted.rows };
        }
        const baseName = Utils.slugify(options.baseName) || "pasted";
        const tableName = Model.uniqueTableName(project, baseName);
        const fields = data.fields.map((field, index) => (types ? { ...field, type: types[index] } : field));
        const table = Model.createTable(tableName, fields);
        if (data.format === "JSON") {
          // The parsed objects already have the declared fields: they become
          // the rows directly, without a second copy of a very large file.
          table.rows = data.rows;
        } else {
          data.rows.forEach((values) => {
            const row = {};
            table.fields.forEach((field, index) => {
              row[field.name] = values[index];
            });
            table.rows.push(row);
          });
        }
        if (!types) {
          Model.refreshFieldTypes(table);
        }
        project.tables.push(table);
        return {
          fileName: options.fileName,
          table: tableName,
          rows: table.rows.length,
          ok: true,
          errors: [],
          skipped: parsed.skipped,
          format: parsed.format,
        };
      },

      /** Imports a user file and creates its table in the project.
       *  Returns a report { fileName, table, rows, ok, errors, skipped }. */
      async importFile(project, file, config) {
        const options = {
          fileName: file.name,
          baseName: Importer.tableNameFromFile(file.name),
          config,
          format: /\.json$/i.test(file.name) ? "json" : "csv",
        };
        return Importer.importParsed(project, await Importer.readFile(file, config), options);
      },

      /** Imports several files (CSV and JSON mixed) and returns their reports. */
      async importFiles(project, files, config) {
        const reports = [];
        for (const file of files) {
          const report = await Importer.importFile(project, file, config);
          reports.push(report);
        }
        return reports;
      },
    };

