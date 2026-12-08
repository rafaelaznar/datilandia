/* datilandia · engine · 07-persistence (index.html 8701-10095) */
"use strict";

    /* =====================================================================
       3 · PERSISTENCE
       Serialisation, validation, saving and loading of the project in JSON.
       ===================================================================== */

    /** Yields the same text as JSON.stringify(value, null, 2), piece by piece,
     *  so a very large project never has to fit in one single string. */
    function* jsonTextChunks(value, indent = "") {
      if (value === null) {
        yield "null";
        return;
      }
      const type = typeof value;
      if (type === "string" || type === "number" || type === "boolean") {
        yield JSON.stringify(value);
        return;
      }
      if (type !== "object") {
        return;
      }
      const childIndent = indent + "  ";
      if (Array.isArray(value)) {
        if (value.length === 0) {
          yield "[]";
          return;
        }
        yield "[\n";
        for (let index = 0; index < value.length; index += 1) {
          if (index > 0) {
            yield ",\n";
          }
          yield childIndent;
          const item = value[index];
          const itemType = typeof item;
          if (item === undefined || itemType === "function" || itemType === "symbol") {
            yield "null";
          } else {
            yield* jsonTextChunks(item, childIndent);
          }
        }
        yield `\n${indent}]`;
        return;
      }
      const keys = Object.keys(value).filter((key) => {
        const child = value[key];
        return child !== undefined && typeof child !== "function" && typeof child !== "symbol";
      });
      if (keys.length === 0) {
        yield "{}";
        return;
      }
      yield "{\n";
      for (let index = 0; index < keys.length; index += 1) {
        if (index > 0) {
          yield ",\n";
        }
        yield childIndent;
        yield JSON.stringify(keys[index]);
        yield ": ";
        yield* jsonTextChunks(value[keys[index]], childIndent);
      }
      yield `\n${indent}}`;
    }

    /** Groups the pieces of jsonTextChunks into batches of about `size`
     *  characters, ready to be written one by one. */
    function* jsonBatches(value, size = 1024 * 1024) {
      let buffer = "";
      for (const piece of jsonTextChunks(value)) {
        buffer += piece;
        if (buffer.length >= size) {
          yield buffer;
          buffer = "";
        }
      }
      if (buffer.length > 0) {
        yield buffer;
      }
    }

    /** Incremental JSON parser. Feed it text chunks with write() and call
     *  finish() to obtain the value. It keeps the value being built and the
     *  token in progress, never the whole text, so a project file of several
     *  gigabytes can be read without hitting the maximum string length. */
    function createJsonStreamParser() {
      const stack = [];
      let root;
      let hasRoot = false;
      let mode = "default";
      let token = "";
      let escaped = false;
      let stringAs = "value";
      let needsParse = false;

      function fail(message) {
        throw new Error(message);
      }

      function assign(value) {
        const frame = stack[stack.length - 1];
        if (frame) {
          if (frame.kind === "array") {
            frame.value.push(value);
            frame.state = "comma";
          } else {
            if (frame.key === "__proto__") {
              // JSON.parse creates an own property, never touches the prototype.
              Object.defineProperty(frame.value, frame.key, {
                value,
                enumerable: true,
                writable: true,
                configurable: true,
              });
            } else {
              frame.value[frame.key] = value;
            }
            frame.key = null;
            frame.state = "comma";
          }
          return;
        }
        if (hasRoot) {
          fail("Unexpected data after the end of the JSON value");
        }
        root = value;
        hasRoot = true;
      }

      function closeContainer() {
        const frame = stack.pop();
        assign(frame.value);
      }

      function startValue(ch) {
        if (ch === "{") {
          stack.push({ kind: "object", value: {}, key: null, state: "keyOrEnd" });
          return;
        }
        if (ch === "[") {
          stack.push({ kind: "array", value: [], state: "valueOrEnd" });
          return;
        }
        if (ch === '"') {
          mode = "string";
          stringAs = "value";
          token = "";
          escaped = false;
          needsParse = false;
          return;
        }
        if (ch === "-" || (ch >= "0" && ch <= "9")) {
          mode = "number";
          token = ch;
          return;
        }
        if (ch === "t" || ch === "f" || ch === "n") {
          mode = "literal";
          token = ch;
          return;
        }
        fail(`Unexpected character ${JSON.stringify(ch)}`);
      }

      /** Ends a number or literal that is complete because a delimiter came. */
      function finishToken() {
        if (mode === "number") {
          let value;
          try {
            value = JSON.parse(token);
          } catch (err) {
            fail("Invalid number");
          }
          token = "";
          mode = "default";
          assign(value);
          return;
        }
        if (mode === "literal") {
          let value;
          if (token === "true") {
            value = true;
          } else if (token === "false") {
            value = false;
          } else if (token === "null") {
            value = null;
          } else {
            fail("Invalid literal");
          }
          token = "";
          mode = "default";
          assign(value);
        }
      }

      function write(text) {
        let index = 0;
        while (index < text.length) {
          const ch = text[index];

          if (mode === "string") {
            if (escaped) {
              token += ch;
              escaped = false;
              index += 1;
              continue;
            }
            if (ch === "\\") {
              token += ch;
              escaped = true;
              needsParse = true;
              index += 1;
              continue;
            }
            if (ch === '"') {
              // Most strings carry no escape: they need no JSON.parse at all.
              const value = needsParse ? JSON.parse(`"${token}"`) : token;
              token = "";
              mode = "default";
              if (stringAs === "key") {
                const frame = stack[stack.length - 1];
                frame.key = value;
                frame.state = "colon";
              } else {
                assign(value);
              }
              index += 1;
              continue;
            }
            if (ch < " ") {
              // A raw control character is not valid JSON: let JSON.parse
              // produce the same error as the non-streaming path.
              needsParse = true;
            }
            token += ch;
            index += 1;
            continue;
          }

          if (mode === "number") {
            if ((ch >= "0" && ch <= "9") || ch === "-" || ch === "+" || ch === "."
              || ch === "e" || ch === "E") {
              token += ch;
              index += 1;
              continue;
            }
            finishToken();
            continue;
          }

          if (mode === "literal") {
            if (ch >= "a" && ch <= "z") {
              token += ch;
              index += 1;
              continue;
            }
            finishToken();
            continue;
          }

          if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
            index += 1;
            continue;
          }

          if (hasRoot && stack.length === 0) {
            fail("Unexpected data after the end of the JSON value");
          }

          const frame = stack[stack.length - 1];
          if (!frame) {
            startValue(ch);
            index += 1;
            continue;
          }

          if (frame.kind === "object") {
            if (frame.state === "keyOrEnd") {
              if (ch === "}") {
                closeContainer();
                index += 1;
                continue;
              }
              if (ch !== '"') {
                fail("Expected a property name in double quotes");
              }
              mode = "string";
              stringAs = "key";
              token = "";
              escaped = false;
              needsParse = false;
              index += 1;
              continue;
            }
            if (frame.state === "key") {
              if (ch !== '"') {
                fail("Expected a property name in double quotes");
              }
              mode = "string";
              stringAs = "key";
              token = "";
              escaped = false;
              needsParse = false;
              index += 1;
              continue;
            }
            if (frame.state === "colon") {
              if (ch !== ":") {
                fail("Expected ':' after the property name");
              }
              frame.state = "value";
              index += 1;
              continue;
            }
            if (frame.state === "value") {
              startValue(ch);
              index += 1;
              continue;
            }
            // frame.state === "comma"
            if (ch === ",") {
              frame.state = "key";
              index += 1;
              continue;
            }
            if (ch === "}") {
              closeContainer();
              index += 1;
              continue;
            }
            fail("Expected ',' or '}'");
          }

          if (frame.state === "valueOrEnd") {
            if (ch === "]") {
              closeContainer();
              index += 1;
              continue;
            }
            startValue(ch);
            index += 1;
            continue;
          }
          if (frame.state === "value") {
            startValue(ch);
            index += 1;
            continue;
          }
          // frame.state === "comma"
          if (ch === ",") {
            frame.state = "value";
            index += 1;
            continue;
          }
          if (ch === "]") {
            closeContainer();
            index += 1;
            continue;
          }
          fail("Expected ',' or ']'");
        }
      }

      function finish() {
        if (mode === "string") {
          fail("Unterminated string");
        }
        finishToken();
        if (stack.length > 0 || !hasRoot) {
          fail("Unexpected end of JSON input");
        }
        return root;
      }

      return { write, finish };
    }

    /** Reads a binary JSON stream with the incremental parser. Throws when the
     *  JSON is invalid or incomplete. */
    async function parseJsonStreamValue(stream) {
      const reader = stream.getReader();
      try {
        const decoder = new TextDecoder();
        const parser = createJsonStreamParser();
        for (;;) {
          const { value, done } = await reader.read();
          if (done) {
            break;
          }
          parser.write(decoder.decode(value, { stream: true }));
        }
        parser.write(decoder.decode());
        return parser.finish();
      } finally {
        try {
          await reader.cancel();
        } catch (ignored) {
          // The stream was already closed.
        }
      }
    }

    const Persistence = {
      /** Identifier and version of the project file format. A project without
       *  nested folders keeps using version 1, so an older datilandia can still
       *  read it; version 2 is written as soon as `folderParents` appears, at
       *  any depth. */
      FORMAT: "datilandia",
      VERSION: 1,
      NESTED_VERSION: 2,

      /** Is that file version one this program can read? */
      isSupportedVersion(version) {
        return version === Persistence.VERSION || version === Persistence.NESTED_VERSION;
      },

      /** Version to write for a file content: 2 when it carries nested folders
       *  of any depth, the flat 1 otherwise. */
      versionFor(content) {
        return content && content.folderParents && Object.keys(content.folderParents).length > 0
          ? Persistence.NESTED_VERSION
          : Persistence.VERSION;
      },

      /** Serialises the project to a readable JSON text. It fills in the type of
       *  the fields that have none; the types already chosen are respected. */
      serializeProject(project) {
        return JSON.stringify(Persistence.projectToJson(project), null, 2);
      },

      /** Yields the serialised project in chunks, so it can be written to disk
       *  without ever building the whole text in one string: with millions of
       *  rows that one string exceeds the maximum length the browser allows. */
      *serializeProjectChunks(project) {
        yield* jsonBatches(Persistence.projectToJson(project));
      },

      /** Writes the serialised project through `write`, one chunk at a time. */
      async writeProject(project, write) {
        for (const chunk of Persistence.serializeProjectChunks(project)) {
          await write(chunk);
        }
      },

      /** Plain object that is written to the file. It fills in the type of the
       *  fields that have none; the types already chosen are respected. */
      projectToJson(project) {
        project.tables.forEach((table) => {
          table.fields.forEach((field) => {
            if (!Model.FIELD_TYPES.includes(field.type)) {
              field.type = Model.fieldTypeFromRows(table.rows, field.name);
            }
          });
        });
        const folders = Model.normalizeFolderOrder(
          Model.foldersOf(project, "queries").filter((name) => name),
          Model.folderParentsOf(project, "queries"),
        );
        const folderParents = Model.normalizeFolderParents(folders, Model.folderParentsOf(project, "queries"));
        const orderedParents = {};
        folders.forEach((folder) => {
          if (folderParents[folder]) {
            orderedParents[folder] = folderParents[folder];
          }
        });
        const tableFolders = Model.foldersOf(project, "tables").filter((name) => name);
        const scriptFolders = Model.foldersOf(project, "scripts").filter((name) => name);
        const content = {
          format: Persistence.FORMAT,
          version: Persistence.VERSION,
          name: project.name,
        };
        if (folders.length > 0) {
          content.folders = folders;
        }
        if (Object.keys(orderedParents).length > 0) {
          content.folderParents = orderedParents;
        }
        // The open or folded state of the folders of the queries and scripts is
        // not written: the file only carries the folders, and opening it shows
        // every one of them closed.
        // Folders of the tables, with which ones are folded, the same way.
        if (tableFolders.length > 0) {
          content.tableFolders = tableFolders;
          const foldedTables = Model.foldedOf(project, "tables")
            .filter((name) => name === "" || tableFolders.includes(name));
          if (foldedTables.length > 0) {
            content.foldedTableFolders = foldedTables;
          }
        }
        // Queries and scripts share their folders now. The old «scriptFolders»
        // key is only written when the project still carries a different list,
        // so a file written by this version stays clean and an old one keeps
        // opening without losing its folders.
        const sameFolders = scriptFolders.length === folders.length
          && scriptFolders.every((name, index) => name === folders[index]);
        if (scriptFolders.length > 0 && !sameFolders) {
          content.scriptFolders = scriptFolders;
        }
        // The whole list of tables is one group: it is folded or it is not.
        // With folders of tables that group steps aside, so it is not written.
        if (project.tablesFolded === true && project.tables.length > 0 && tableFolders.length === 0) {
          content.tablesFolded = true;
        }
        content.tables = project.tables.map((table) => Persistence.tableToJson(table));
        content.queries = project.queries.map((query) => Persistence.queryToJson(query));
        const scripts = Array.isArray(project.scripts) ? project.scripts : [];
        if (scripts.length > 0) {
          content.scripts = scripts.map((script) => Persistence.scriptToJson(script));
        }
        // The mixed order of the queries and scripts is written only when it
        // differs from the natural one: files that never mixed the two kinds
        // keep exactly the keys they had.
        const naturalOrder = (project.queries || [])
          .map((query) => Model.objectKey("query", query.name))
          .concat(scripts.map((script) => Model.objectKey("script", script.name)));
        const objectOrder = Array.isArray(project.objectOrder) ? project.objectOrder : [];
        const mixed = objectOrder.length > 0
          && (objectOrder.length !== naturalOrder.length
            || objectOrder.some((key, index) => key !== naturalOrder[index]));
        if (mixed) {
          content.objectOrder = objectOrder.slice();
        }
        content.settings = project.settings || Utils.cloneJson(DEFAULT_SETTINGS);
        content.version = Persistence.versionFor(content);
        return content;
      },

      /** Compact form of the asserted result for the file: only what is checked,
       *  without the default values (rowCount null and ignoreOrder false), as in
       *  hand-written projects. */
      assertToJson(asserted) {
        const output = {};
        if (asserted.columns) {
          output.columns = asserted.columns;
        }
        if (asserted.rows) {
          output.rows = asserted.rows;
        }
        if (asserted.rowCount !== null && asserted.rowCount !== undefined) {
          output.rowCount = asserted.rowCount;
        }
        if (asserted.ignoreOrder) {
          output.ignoreOrder = true;
        }
        return output;
      },

      /** Builds the asserted result from a query result: its columns and all its
       *  rows, value by value. With no rows it also stores rowCount 0. */
      assertFromResult(result) {
        return {
          columns: result.columns.slice(),
          rows: result.rows.map((row) => row.slice()),
          rowCount: result.rows.length === 0 ? 0 : null,
          ignoreOrder: false,
        };
      },

      /** Validates and turns a JSON text into a project.
       *  Returns { ok: true, project } or { ok: false, errors: [...] }. */
      parseProject(text) {
        let root;
        try {
          root = JSON.parse(text);
        } catch (err) {
          return { ok: false, errors: [I18n.t("persistence.invalidJson", { message: err.message })] };
        }
        return Persistence.parseProjectRoot(root);
      },

      /** Parses a project from a binary stream, reading it in chunks: a project
       *  of several gigabytes never has to fit in one string. Returns the same
       *  shape as parseProject. */
      async parseProjectStream(stream) {
        let root;
        try {
          root = await parseJsonStreamValue(stream);
        } catch (err) {
          return { ok: false, errors: [I18n.t("persistence.invalidJson", { message: err.message })] };
        }
        return Persistence.parseProjectRoot(root);
      },

      /** Validates a plain JSON object and turns it into a project.
       *  Returns { ok: true, project } or { ok: false, errors: [...] }. */
      parseProjectRoot(root) {
        const errors = [];
        if (root === null || typeof root !== "object" || Array.isArray(root)) {
          return { ok: false, errors: [I18n.t("persistence.rootNotObject")] };
        }
        if (root.format !== Persistence.FORMAT) {
          errors.push(I18n.t("persistence.notProject", { format: Persistence.FORMAT }));
        }
        if (!Persistence.isSupportedVersion(root.version)) {
          errors.push(I18n.t("persistence.unsupportedVersion", {
            version: JSON.stringify(root.version),
            supported: `${Persistence.VERSION} ${I18n.t("misc.and")} ${Persistence.NESTED_VERSION}`,
          }));
        }

        const tables = [];
        if (!Array.isArray(root.tables)) {
          errors.push(I18n.t("persistence.tablesNotList"));
        } else {
          root.tables.forEach((rawTable, index) => {
            const table = Persistence.parseTable(rawTable, index, errors);
            if (table) {
              tables.push(table);
            }
          });
        }
        const seen = new Set();
        tables.forEach((table) => {
          if (seen.has(table.name)) {
            errors.push(I18n.t("persistence.duplicateTableName", { tableName: table.name }));
          }
          seen.add(table.name);
        });
        const folders = Persistence.parseFolders(root.folders, "folders", errors);
        const folderParents = Persistence.parseFolderParents(root.folderParents, folders, "folderParents", errors);
        const foldedFolders = Persistence.parseFoldedFolders(root.foldedFolders, folders, "foldedFolders", errors);
        const tableFolders = Persistence.parseFolders(root.tableFolders, "tableFolders", errors);
        const foldedTableFolders = Persistence.parseFoldedFolders(root.foldedTableFolders, tableFolders, "foldedTableFolders", errors);
        const scriptFolders = Persistence.parseFolders(root.scriptFolders, "scriptFolders", errors);
        const foldedScriptFolders = Persistence.parseFoldedFolders(root.foldedScriptFolders, scriptFolders, "foldedScriptFolders", errors);
        const tablesFolded = Persistence.parseTablesFolded(root.tablesFolded, errors);
        const queries = Persistence.parseQueries(root.queries, errors);
        const seenQueries = new Set();
        queries.forEach((query) => {
          if (seenQueries.has(query.name)) {
            errors.push(I18n.t("persistence.duplicateQueryName", { queryName: query.name }));
          }
          seenQueries.add(query.name);
        });
        const scripts = Persistence.parseScripts(root.scripts, errors);
        const seenScripts = new Set();
        scripts.forEach((script) => {
          if (seenScripts.has(script.name)) {
            errors.push(I18n.t("persistence.duplicateScriptName", { scriptName: script.name }));
          }
          seenScripts.add(script.name);
        });
        // Mixed order of the queries and scripts. Unknown and repeated keys are
        // left out, so a hand-edited file still loads.
        const objectOrder = [];
        const knownObjects = new Set(
          queries.map((query) => Model.objectKey("query", query.name))
            .concat(scripts.map((script) => Model.objectKey("script", script.name))),
        );
        (Array.isArray(root.objectOrder) ? root.objectOrder : []).forEach((key) => {
          if (typeof key === "string" && knownObjects.has(key) && !objectOrder.includes(key)) {
            objectOrder.push(key);
          }
        });
        const settings = Persistence.parseSettings(root.settings, errors);
        if (errors.length > 0) {
          return { ok: false, errors };
        }
        // A query that names a folder that was not declared adopts it: a
        // hand-written file keeps working without editing the list.
        queries.forEach((query) => {
          if (query.folder && !folders.includes(query.folder)) {
            folders.push(query.folder);
          }
        });
        // The same with the tables and their folders.
        tables.forEach((table) => {
          if (table.folder && !tableFolders.includes(table.folder)) {
            tableFolders.push(table.folder);
          }
        });
        // And with the scripts and their folders.
        scripts.forEach((script) => {
          if (script.folder && !scriptFolders.includes(script.folder)) {
            scriptFolders.push(script.folder);
          }
        });
        // Queries and scripts share one folder list from now on: the folders
        // of both are merged in order, without repetitions.
        scriptFolders.forEach((name) => {
          if (!folders.includes(name)) {
            folders.push(name);
          }
        });
        foldedScriptFolders.forEach((name) => {
          if ((name === "" || folders.includes(name)) && !foldedFolders.includes(name)) {
            foldedFolders.push(name);
          }
        });
        const name = typeof root.name === "string" && root.name.trim() !== "" ? root.name : I18n.t("misc.untitled");
        const orderedFolders = Model.normalizeFolderOrder(folders, folderParents);
        const project = { name, tables, queries, settings };
        if (scripts.length > 0) {
          project.scripts = scripts;
        }
        if (orderedFolders.length > 0) {
          project.folders = orderedFolders;
        }
        if (Object.keys(folderParents).length > 0) {
          project.folderParents = folderParents;
        }
        if (foldedFolders.length > 0) {
          project.foldedFolders = foldedFolders;
        }
        if (tableFolders.length > 0) {
          project.tableFolders = tableFolders;
        }
        if (foldedTableFolders.length > 0) {
          project.foldedTableFolders = foldedTableFolders;
        }
        if (scriptFolders.length > 0) {
          project.scriptFolders = scriptFolders;
        }
        if (foldedScriptFolders.length > 0) {
          project.foldedScriptFolders = foldedScriptFolders;
        }
        if (objectOrder.length > 0) {
          project.objectOrder = objectOrder;
        }
        // With folders of tables the whole list is painted by its folders, so
        // the flag of the folded list of tables is left out.
        if (tablesFolded && tables.length > 0 && tableFolders.length === 0) {
          project.tablesFolded = true;
        }
        return { ok: true, project };
      },

      /** Validates the foreign key reference of a field: {table, field}. */
      parseFieldReferences(raw, fieldLabel, fieldName, errors) {
        if (raw === undefined || raw === null) {
          return null;
        }
        if (typeof raw !== "object" || Array.isArray(raw)
          || typeof raw.table !== "string" || raw.table.trim() === ""
          || typeof raw.field !== "string" || raw.field.trim() === "") {
          errors.push(I18n.t("persistence.referencesInvalid", { fieldLabel, fieldName }));
          return null;
        }
        return { table: raw.table, field: raw.field };
      },

      /** Validates and normalises a table of the file. */
      parseTable(raw, index, errors) {
        const label = `tables[${index}]`;
        if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
          errors.push(I18n.t("persistence.mustBeObject", { label: label }));
          return null;
        }
        if (typeof raw.name !== "string" || raw.name.trim() === "") {
          errors.push(I18n.t("persistence.tableNameMissing", { label: label }));
          return null;
        }
        const nameLabel = `tables[${index}] ("${raw.name}")`;
        if (!Array.isArray(raw.fields)) {
          errors.push(I18n.t("persistence.fieldListMissing", { tableLabel: nameLabel }));
          return null;
        }
        const fields = [];
        const fieldNames = new Set();
        raw.fields.forEach((rawField, fieldIndex) => {
          const fieldLabel = I18n.t("persistence.fieldLabel", { tableLabel: nameLabel, number: fieldIndex + 1 });
          if (rawField === null || typeof rawField !== "object" || typeof rawField.name !== "string" || rawField.name.trim() === "") {
            errors.push(I18n.t("persistence.fieldNeedsName", { fieldLabel: fieldLabel }));
            return;
          }
          if (fieldNames.has(rawField.name)) {
            errors.push(I18n.t("persistence.duplicateField", { fieldLabel: fieldLabel, fieldName: rawField.name }));
            return;
          }
          fieldNames.add(rawField.name);
          let description = rawField.description === undefined ? null : rawField.description;
          if (description !== null && typeof description !== "string") {
            errors.push(I18n.t("persistence.fieldDescriptionInvalid", { fieldLabel: fieldLabel, fieldName: rawField.name }));
            description = null;
          }
          let type = rawField.type === "null" ? undefined : rawField.type;
          if (type !== undefined && !["string", "number", "boolean"].includes(type)) {
            errors.push(I18n.t("persistence.fieldTypeInvalid", { fieldLabel: fieldLabel, fieldName: rawField.name }));
          }
          const field = { name: rawField.name, description, type };
          const references = Persistence.parseFieldReferences(rawField.references, fieldLabel, rawField.name, errors);
          if (references) {
            field.references = references;
          }
          fields.push(field);
        });

        const rows = [];
        const rawRows = raw.rows === undefined ? [] : raw.rows;
        if (!Array.isArray(rawRows)) {
          errors.push(I18n.t("persistence.rowsNotList", { tableLabel: nameLabel }));
        } else {
          rawRows.forEach((rawRow, rowIndex) => {
            Persistence.parseRow(rawRow, rowIndex, nameLabel, fields, fieldNames, rows, errors);
          });
        }

        let idField = raw.idField === undefined ? null : raw.idField;
        if (idField !== null && (typeof idField !== "string" || !fieldNames.has(idField))) {
          errors.push(I18n.t("persistence.idFieldInvalid", { tableLabel: nameLabel }));
          idField = null;
        }
        let nextId = raw.nextId;
        // The counter never goes below the highest ID in use: reusing a number
        // would duplicate the key.
        if (typeof nextId !== "number" || !Number.isInteger(nextId) || nextId < 1) {
          nextId = computeNextId(rows, idField);
        } else if (idField) {
          const maxId = maxIdValue(rows, idField);
          if (nextId <= maxId) {
            nextId = maxId + 1;
          }
        }
        let description = raw.description === undefined ? "" : raw.description;
        if (description !== null && typeof description !== "string") {
          errors.push(I18n.t("persistence.tableDescriptionInvalid", { tableLabel: nameLabel }));
          description = "";
        }
        let folder = raw.folder === undefined || raw.folder === null ? null : raw.folder;
        if (folder !== null && (typeof folder !== "string" || folder.trim() === "")) {
          errors.push(I18n.t("persistence.tableFolderInvalid", { tableLabel: nameLabel }));
          folder = null;
        }
        fields.forEach((field) => {
          if (!Model.FIELD_TYPES.includes(field.type)) {
            field.type = Model.fieldTypeFromRows(rows, field.name);
          }
        });
        const table = { name: raw.name, description, idField, nextId, fields, rows };
        if (folder !== null) {
          table.folder = folder.trim();
        }
        return table;
      },

      /** Validates and normalises a row: the same fields as the table and scalar
       *  values (text, number, boolean or null). */
      parseRow(rawRow, rowIndex, nameLabel, fields, fieldNames, rows, errors) {
        const rowLabel = I18n.t("persistence.rowLabel", { tableLabel: nameLabel, number: rowIndex + 1 });
        if (rawRow === null || typeof rawRow !== "object" || Array.isArray(rawRow)) {
          errors.push(I18n.t("persistence.rowMustBeObject", { rowLabel: rowLabel }));
          return;
        }
        const extra = Object.keys(rawRow).filter((key) => !fieldNames.has(key));
        const missing = fields.map((field) => field.name).filter((key) => !Object.hasOwn(rawRow, key));
        if (extra.length > 0) {
          errors.push(I18n.t("persistence.undeclaredFields", { label: rowLabel, fields: extra.map((key) => `"${key}"`).join(", ") }));
        }
        if (missing.length > 0) {
          errors.push(I18n.t("persistence.missingFields", { label: rowLabel, fields: missing.map((key) => `"${key}"`).join(", ") }));
        }
        if (extra.length > 0 || missing.length > 0) {
          return;
        }
        fields.forEach((field) => {
          const value = rawRow[field.name];
          const kind = Utils.nonScalarKind(value);
          if (kind !== null) {
            errors.push(I18n.t("persistence.valueTypeInvalid", { rowLabel: rowLabel, fieldName: field.name, kind: kind }));
          }
        });
        // The row is already a plain object with exactly the declared fields:
        // keeping it avoids copying every row of a very large project.
        rows.push(rawRow);
      },

      /** Table as it is written to the file: the folder key only when the table
       *  has one. */
      tableToJson(table) {
        const copy = { ...table };
        if (!copy.folder) {
          delete copy.folder;
        }
        return copy;
      },

      /** Keywords trimmed and without repetitions (ignoring case), keeping the
       *  first spelling of each one. */
      normalizeKeywords(raw) {
        if (!Array.isArray(raw)) {
          return [];
        }
        const seen = new Set();
        const keywords = [];
        raw.forEach((item) => {
          if (typeof item !== "string") {
            return;
          }
          const keyword = item.trim();
          if (keyword === "") {
            return;
          }
          const key = keyword.toLowerCase();
          if (seen.has(key)) {
            return;
          }
          seen.add(key);
          keywords.push(keyword);
        });
        return keywords;
      },

      /** Query as it is written to the file: the asserted result in its compact
       *  form, the folder key only when the query has one and its keywords only
       *  when it has any. */
      queryToJson(query) {
        const copy = query.assert
          ? { ...query, assert: Persistence.assertToJson(query.assert) }
          : { ...query };
        if (!copy.folder) {
          delete copy.folder;
        }
        if (!copy.starred) {
          delete copy.starred;
        }
        const keywords = Persistence.normalizeKeywords(copy.keywords);
        if (keywords.length > 0) {
          copy.keywords = keywords;
        } else {
          delete copy.keywords;
        }
        return copy;
      },

      /** Script as it is written to the file. The old "source" key is never
       *  written again. */
      scriptToJson(script) {
        const copy = script.assert
          ? { ...script, assert: Persistence.assertToJson(script.assert) }
          : { ...script };
        delete copy.source;
        if (!copy.folder) {
          delete copy.folder;
        }
        if (!copy.starred) {
          delete copy.starred;
        }
        const keywords = Persistence.normalizeKeywords(copy.keywords);
        if (keywords.length > 0) {
          copy.keywords = keywords;
        } else {
          delete copy.keywords;
        }
        if (copy.description === undefined) {
          copy.description = "";
        }
        if (copy.code === undefined) {
          copy.code = "";
        }
        return copy;
      },

      /** Validates a folder list of the file: unique, non-empty names. */
      parseFolders(rawFolders, key, errors) {
        if (rawFolders === undefined) {
          return [];
        }
        if (!Array.isArray(rawFolders)) {
          errors.push(I18n.t("persistence.foldersNotList", { label: key }));
          return [];
        }
        const folders = [];
        rawFolders.forEach((raw, index) => {
          const label = `${key}[${index}]`;
          if (typeof raw !== "string" || raw.trim() === "") {
            errors.push(I18n.t("persistence.folderNameInvalid", { label: label }));
            return;
          }
          const clean = raw.trim();
          if (folders.includes(clean)) {
            errors.push(I18n.t("persistence.duplicateFolder", { label: label, name: clean }));
            return;
          }
          folders.push(clean);
        });
        return folders;
      },

      /** Validates the parent map of the folders of queries and scripts:
       *  { child: parent }. Both names must exist, no folder is its own parent
       *  and the parent cannot be one of its descendants: the hierarchy has
       *  any depth but no cycles. */
      parseFolderParents(raw, folders, key, errors) {
        if (raw === undefined) {
          return {};
        }
        if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
          errors.push(I18n.t("persistence.folderParentsNotObject", { label: key }));
          return {};
        }
        const parents = {};
        Object.keys(raw).forEach((rawChild) => {
          const label = `${key}.${rawChild}`;
          const rawParent = raw[rawChild];
          if (typeof rawParent !== "string" || rawParent.trim() === "" || rawChild.trim() === "") {
            errors.push(I18n.t("persistence.folderParentInvalid", { label: label, name: rawChild }));
            return;
          }
          const child = rawChild.trim();
          const parent = rawParent.trim();
          if (!folders.includes(child)) {
            errors.push(I18n.t("persistence.folderParentUnknownChild", { label: label, name: child }));
            return;
          }
          if (!folders.includes(parent)) {
            errors.push(I18n.t("persistence.folderParentUnknownParent", { label: label, name: parent }));
            return;
          }
          if (child === parent) {
            errors.push(I18n.t("persistence.folderParentSelf", { label: label, name: child }));
            return;
          }
          parents[child] = parent;
        });
        // A folder cannot hang from one of its descendants: the chain would
        // never reach a root. Every edge that closes a cycle is dropped.
        Object.keys(parents).forEach((child) => {
          const seen = new Set();
          let current = parents[child];
          while (current) {
            if (current === child) {
              errors.push(I18n.t("persistence.folderParentCycle", { label: `${key}.${child}`, name: child }));
              delete parents[child];
              return;
            }
            if (seen.has(current)) {
              // A cycle between other folders: another edge breaks it.
              return;
            }
            seen.add(current);
            current = Object.hasOwn(parents, current) ? parents[current] : null;
          }
        });
        return parents;
      },

      /** Validates the list of folded folders of the file. Names that are not
       *  a folder of the project any more are dropped (the list of folders is
       *  the source of truth); the empty name is the «no folder» group. */
      parseFoldedFolders(raw, folders, key, errors) {
        if (raw === undefined) {
          return [];
        }
        if (!Array.isArray(raw)) {
          errors.push(I18n.t("persistence.foldersNotList", { label: key }));
          return [];
        }
        if (folders.length === 0) {
          return [];
        }
        const folded = [];
        raw.forEach((item, index) => {
          const label = `${key}[${index}]`;
          if (typeof item !== "string") {
            errors.push(I18n.t("persistence.folderNameInvalid", { label: label }));
            return;
          }
          const clean = item.trim();
          if (folded.includes(clean)) {
            errors.push(I18n.t("persistence.duplicateFolder", { label: label, name: clean }));
            return;
          }
          if (clean !== "" && !folders.includes(clean)) {
            return;
          }
          folded.push(clean);
        });
        return folded;
      },

      /** Validates the flag of the folded table list of the file. */
      parseTablesFolded(raw, errors) {
        if (raw === undefined) {
          return false;
        }
        if (typeof raw !== "boolean") {
          errors.push(I18n.t("persistence.flagInvalid", { label: "tablesFolded" }));
          return false;
        }
        return raw;
      },

      /** Validates and normalises the keywords of a query or a script: a list
       *  of non-empty texts, without repetitions (ignoring case). An absent
       *  value is an empty list. */
      parseKeywords(raw, errorKey, params, errors) {
        if (raw === undefined || raw === null) {
          return [];
        }
        if (!Array.isArray(raw)) {
          errors.push(I18n.t(errorKey, params));
          return [];
        }
        const seen = new Set();
        const keywords = [];
        raw.forEach((item) => {
          if (typeof item !== "string") {
            errors.push(I18n.t(errorKey, params));
            return;
          }
          const keyword = item.trim();
          if (keyword === "") {
            return;
          }
          const key = keyword.toLowerCase();
          if (seen.has(key)) {
            return;
          }
          seen.add(key);
          keywords.push(keyword);
        });
        return keywords;
      },

      /** Validates the list of queries of the file. */
      parseQueries(rawQueries, errors) {
        if (rawQueries === undefined) {
          return [];
        }
        if (!Array.isArray(rawQueries)) {
          errors.push(I18n.t("persistence.queriesNotList"));
          return [];
        }
        const queries = [];
        rawQueries.forEach((raw, index) => {
          const label = `queries[${index}]`;
          if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
            errors.push(I18n.t("persistence.mustBeObject", { label: label }));
            return;
          }
          if (typeof raw.name !== "string" || raw.name.trim() === "") {
            errors.push(I18n.t("persistence.queryNameMissing", { label: label }));
            return;
          }
          if (typeof raw.sql !== "string") {
            errors.push(I18n.t("persistence.querySqlMissing", { label: label, queryName: raw.name }));
            return;
          }
          let description = raw.description === undefined ? "" : raw.description;
          if (description !== null && typeof description !== "string") {
            errors.push(I18n.t("persistence.queryDescriptionInvalid", { label: label, queryName: raw.name }));
            description = "";
          }
          const keywords = Persistence.parseKeywords(
            raw.keywords,
            "persistence.queryKeywordsInvalid",
            { label: label, queryName: raw.name },
            errors,
          );
          let folder = raw.folder === undefined || raw.folder === null ? null : raw.folder;
          if (folder !== null && (typeof folder !== "string" || folder.trim() === "")) {
            errors.push(I18n.t("persistence.queryFolderInvalid", { queryLabel: `${label} ("${raw.name}")` }));
            folder = null;
          }
          let color = raw.color === undefined || raw.color === null ? null : raw.color;
          if (color !== null && !Model.isPastelColor(color)) {
            errors.push(I18n.t("persistence.queryColorInvalid", { queryLabel: `${label} ("${raw.name}")` }));
            color = null;
          }
          let starred = raw.starred === undefined || raw.starred === null ? false : raw.starred;
          if (typeof starred !== "boolean") {
            errors.push(I18n.t("persistence.flagInvalid", { label: `${label} ("${raw.name}").starred` }));
            starred = false;
          }
          const expected = Persistence.parseAssert(raw.assert, label, raw.name, errors);
          const query = { name: raw.name, description, sql: raw.sql, assert: expected };
          if (keywords.length > 0) {
            query.keywords = keywords;
          }
          if (folder !== null) {
            query.folder = folder.trim();
          }
          if (color !== null) {
            query.color = String(color).toLowerCase();
          }
          if (starred) {
            query.starred = true;
          }
          queries.push(query);
        });
        return queries;
      },

      /** Validates and normalises the scripts of the file. A script is
       *  { name, description, code }. The old "source" key, when present, is
       *  ignored: scripts now read the data through tables, queries and
       *  scripts. */
      parseScripts(rawScripts, errors) {
        if (rawScripts === undefined) {
          return [];
        }
        if (!Array.isArray(rawScripts)) {
          errors.push(I18n.t("persistence.scriptsNotList", { label: "scripts" }));
          return [];
        }
        const scripts = [];
        rawScripts.forEach((raw, index) => {
          const label = `scripts[${index}]`;
          if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
            errors.push(I18n.t("persistence.scriptNotObject", { label: label }));
            return;
          }
          if (typeof raw.name !== "string" || raw.name.trim() === "") {
            errors.push(I18n.t("persistence.scriptNameMissing", { label: label }));
            return;
          }
          let description = raw.description === undefined ? "" : raw.description;
          if (description !== null && typeof description !== "string") {
            errors.push(I18n.t("persistence.scriptDescriptionInvalid", { label: label, scriptName: raw.name }));
            description = "";
          }
          const keywords = Persistence.parseKeywords(
            raw.keywords,
            "persistence.scriptKeywordsInvalid",
            { label: label, scriptName: raw.name },
            errors,
          );
          if (typeof raw.code !== "string") {
            errors.push(I18n.t("persistence.scriptCodeInvalid", { label: label, scriptName: raw.name }));
            return;
          }
          let folder = raw.folder === undefined || raw.folder === null ? null : raw.folder;
          if (folder !== null && (typeof folder !== "string" || folder.trim() === "")) {
            errors.push(I18n.t("persistence.queryFolderInvalid", { queryLabel: `${label} ("${raw.name}")` }));
            folder = null;
          }
          let color = raw.color === undefined || raw.color === null ? null : raw.color;
          if (color !== null && !Model.isPastelColor(color)) {
            errors.push(I18n.t("persistence.queryColorInvalid", { queryLabel: `${label} ("${raw.name}")` }));
            color = null;
          }
          let starred = raw.starred === undefined || raw.starred === null ? false : raw.starred;
          if (typeof starred !== "boolean") {
            errors.push(I18n.t("persistence.flagInvalid", { label: `${label} ("${raw.name}").starred` }));
            starred = false;
          }
          const expected = Persistence.parseAssert(raw.assert, label, raw.name, errors);
          const script = { name: raw.name, description, code: raw.code };
          if (keywords.length > 0) {
            script.keywords = keywords;
          }
          if (expected) {
            script.assert = expected;
          }
          if (folder !== null) {
            script.folder = folder.trim();
          }
          if (color !== null) {
            script.color = String(color).toLowerCase();
          }
          if (starred) {
            script.starred = true;
          }
          scripts.push(script);
        });
        return scripts;
      },

      /** Validates the "assert" block of a query (the expected result):
       *  { columns, rows, rowCount, ignoreOrder }. Returns null when there is no
       *  asserted result. */
      parseAssert(raw, label, queryName, errors) {
        const where = `${label} ("${queryName}")`;
        if (raw === undefined || raw === null) {
          return null;
        }
        if (typeof raw !== "object" || Array.isArray(raw)) {
          errors.push(I18n.t("persistence.assertNotObject", { where: where }));
          return null;
        }
        const expected = { columns: null, rows: null, rowCount: null, ignoreOrder: false };
        if (raw.columns !== undefined && raw.columns !== null) {
          if (!Array.isArray(raw.columns) || raw.columns.length === 0 || raw.columns.some((name) => typeof name !== "string" || name.trim() === "")) {
            errors.push(I18n.t("persistence.assertColumnsInvalid", { where: where }));
          } else {
            expected.columns = raw.columns.map((name) => name.trim());
          }
        }
        if (raw.rows !== undefined && raw.rows !== null) {
          if (!Array.isArray(raw.rows)) {
            errors.push(I18n.t("persistence.assertRowsNotList", { where: where }));
          } else {
            const rows = [];
            let valid = true;
            raw.rows.forEach((rawRow, index) => {
              if (!Array.isArray(rawRow)) {
                errors.push(I18n.t("persistence.assertRowNotList", { where: where, index: index }));
                valid = false;
                return;
              }
              const row = [];
              rawRow.forEach((value) => {
                const kind = Utils.nonScalarKind(value);
                if (kind !== null) {
                  errors.push(I18n.t("persistence.assertRowNonScalar", { where: where, index: index, kind: kind }));
                  valid = false;
                  return;
                }
                row.push(value);
              });
              rows.push(row);
            });
            expected.rows = valid ? rows : null;
          }
        }
        if (raw.rowCount !== undefined && raw.rowCount !== null) {
          if (typeof raw.rowCount !== "number" || !Number.isInteger(raw.rowCount) || raw.rowCount < 0) {
            errors.push(I18n.t("persistence.assertRowCountInvalid", { where: where }));
          } else {
            expected.rowCount = raw.rowCount;
          }
        }
        if (raw.ignoreOrder !== undefined) {
          if (typeof raw.ignoreOrder !== "boolean") {
            errors.push(I18n.t("persistence.assertIgnoreOrderInvalid", { where: where }));
          } else {
            expected.ignoreOrder = raw.ignoreOrder;
          }
        }
        if (expected.rows === null && expected.rowCount === null && expected.columns === null) {
          errors.push(I18n.t("persistence.assertEmpty", { where: where }));
          return null;
        }
        return expected;
      },

      /** Validates and normalises the default settings of the file (or the
       *  factory ones when they are missing). Invalid values are noted in errors. */
      parseSettings(raw, errors) {
        const settings = Utils.cloneJson(DEFAULT_SETTINGS);
        if (raw === undefined || raw === null) {
          return settings;
        }
        if (typeof raw !== "object" || Array.isArray(raw)) {
          errors.push(I18n.t("persistence.settingsNotObject"));
          return settings;
        }
        if (raw.language !== undefined) {
          if (typeof raw.language !== "string" || !I18n.isSupported(raw.language)) {
            errors.push(I18n.t("settings.languageInvalid", { options: Object.keys(I18n.LANGUAGES).map((code) => `"${code}"`).join(", ") }));
          } else {
            settings.language = raw.language;
          }
        }
        ["rowsPerPageTable", "rowsPerPageQuery", "pivotMaxMembers"].forEach((key) => {
          const value = raw[key];
          if (value === undefined) {
            return;
          }
          if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
            errors.push(I18n.t("persistence.settingsRowsInvalid", { key: key }));
            return;
          }
          settings[key] = value;
        });
        Persistence.parseCsvSettings(raw.importCsv, settings.importCsv, "importCsv", ["auto", ",", ";", "tab", "space", "otro"], ["header", "skipInvalid"], errors);
        Persistence.parseCsvSettings(raw.exportCsv, settings.exportCsv, "exportCsv", [",", ";", "tab", "space", "otro"], ["header", "decimalComma"], errors);
        return settings;
      },

      /** Normalises a CSV settings block (import or export). */
      parseCsvSettings(raw, target, label, delimiters, boolKeys, errors) {
        if (raw === undefined || raw === null) {
          return;
        }
        if (typeof raw !== "object" || Array.isArray(raw)) {
          errors.push(I18n.t("persistence.settingsGroupNotObject", { label: label }));
          return;
        }
        if (raw.delimiter !== undefined) {
          if (typeof raw.delimiter !== "string" || !delimiters.includes(raw.delimiter)) {
            errors.push(I18n.t("persistence.settingsDelimiterInvalid", { label: label, options: delimiters.map((option) => `"${option}"`).join(", ") }));
          } else {
            target.delimiter = raw.delimiter;
          }
        }
        if (raw.customDelimiter !== undefined) {
          if (typeof raw.customDelimiter !== "string") {
            errors.push(I18n.t("persistence.settingsCustomDelimiterInvalid", { label: label }));
          } else {
            target.customDelimiter = raw.customDelimiter.slice(0, 1);
          }
        }
        boolKeys.forEach((key) => {
          if (raw[key] === undefined) {
            return;
          }
          if (typeof raw[key] !== "boolean") {
            errors.push(I18n.t("persistence.settingsFlagInvalid", { label: label, key: key }));
            return;
          }
          target[key] = raw[key];
        });
      },

      /** Suggested file name for the project (slug + .json). */
      projectFileName(project) {
        return `${Utils.slugify(project.name) || I18n.t("project.defaultFileName")}.json`;
      },

      /** Downloads the project as a JSON file (no file access); returns the name
       *  used. The chunks are not joined: a very large project would not fit in
       *  one string. */
      saveToFile(project) {
        const fileName = Persistence.projectFileName(project);
        Utils.downloadChunks(fileName, [...Persistence.serializeProjectChunks(project)]);
        return fileName;
      },
    };

