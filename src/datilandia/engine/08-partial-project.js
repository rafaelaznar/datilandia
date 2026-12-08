/* datilandia · engine · 08-partial-project (index.html 10096-10542) */
"use strict";

    /* =====================================================================
       8b · PARTIAL PROJECT FILES
       Two files besides the project file: one with only the tables (and their
       folders) and one with only the queries and scripts (and their folders).
       Loading them merges them into the open project: an item with the same
       name replaces the one already there; the rest is kept. The queries and
       scripts half can also be saved with only one of its two lists; those
       files keep the "objects" kind, so the same loader reads them.
       ===================================================================== */

    const PartialProject = {
      /** Kind of content of a partial file: only these two are written in the
       *  "kind" field and read back from disk. */
      TABLES: "tables",
      OBJECTS: "objects",

      /** Parts that can be saved: the two file kinds and each half of the
       *  objects. The files of the halves keep the "objects" kind. */
      QUERIES: "queries",
      SCRIPTS: "scripts",

      isKind(kind) {
        return kind === PartialProject.TABLES || kind === PartialProject.OBJECTS;
      },

      /** Can this part be saved on its own? */
      isSavePart(kind) {
        return kind === PartialProject.TABLES || kind === PartialProject.OBJECTS
          || kind === PartialProject.QUERIES || kind === PartialProject.SCRIPTS;
      },

      /** Plain object written to the file: only the part asked for. */
      toJson(project, kind) {
        if (kind === PartialProject.TABLES) {
          const tableFolders = Model.foldersOf(project, "tables").filter((name) => name);
          const content = {
            format: Persistence.FORMAT,
            version: Persistence.VERSION,
            kind: PartialProject.TABLES,
            name: project.name || "",
          };
          if (tableFolders.length > 0) {
            content.tableFolders = tableFolders;
          }
          // Like the whole project file, a field without a known type takes the
          // one detected in its rows before it is written.
          (project.tables || []).forEach((table) => {
            table.fields.forEach((field) => {
              if (!Model.FIELD_TYPES.includes(field.type)) {
                field.type = Model.fieldTypeFromRows(table.rows, field.name);
              }
            });
          });
          content.tables = (project.tables || []).map((table) => Persistence.tableToJson(table));
          return content;
        }
        if (kind === PartialProject.OBJECTS
            || kind === PartialProject.QUERIES
            || kind === PartialProject.SCRIPTS) {
          return PartialProject.toJsonObjects(project, kind);
        }
        throw new Error(`Unknown partial project kind: ${kind}`);
      },

      /** Plain object with the queries and scripts, or with only one of the two
       *  halves. The halves keep the "objects" kind: the existing loader merges
       *  them and simply finds the other list empty. */
      toJsonObjects(project, part) {
        const includeQueries = part !== PartialProject.SCRIPTS;
        const includeScripts = part !== PartialProject.QUERIES;
        const queries = includeQueries ? (project.queries || []) : [];
        const scripts = includeScripts && Array.isArray(project.scripts) ? project.scripts : [];
        const allParents = Model.folderParentsOf(project, "queries");
        let folders;
        if (part === PartialProject.OBJECTS) {
          folders = Model.normalizeFolderOrder(
            Model.foldersOf(project, "queries").filter((name) => name),
            allParents,
          );
        } else {
          // A file of only one half carries the folders that half uses (and
          // their parents), not the folders of the other half.
          const used = new Set();
          const add = (name) => {
            if (!name || used.has(name)) {
              return;
            }
            used.add(name);
            add(allParents[name]);
          };
          queries.forEach((query) => add(query.folder));
          scripts.forEach((script) => add(script.folder));
          folders = Model.normalizeFolderOrder(
            Model.foldersOf(project, "queries").filter((name) => name && used.has(name)),
            allParents,
          );
        }
        const folderParents = Model.normalizeFolderParents(folders, allParents);
        const orderedParents = {};
        folders.forEach((folder) => {
          if (folderParents[folder]) {
            orderedParents[folder] = folderParents[folder];
          }
        });
        const content = {
          format: Persistence.FORMAT,
          version: Persistence.VERSION,
          kind: PartialProject.OBJECTS,
          name: project.name || "",
        };
        if (includeQueries) {
          content.queries = queries.map((query) => Persistence.queryToJson(query));
        }
        if (folders.length > 0) {
          content.folders = folders;
        }
        if (Object.keys(orderedParents).length > 0) {
          content.folderParents = orderedParents;
        }
        if (includeScripts && scripts.length > 0) {
          content.scripts = scripts.map((script) => Persistence.scriptToJson(script));
        }
        // The mixed order of queries and scripts is part of what is saved, so
        // the file keeps the order in which the included items are shown.
        const included = new Set([
          ...queries.map((query) => Model.objectKey("query", query.name)),
          ...scripts.map((script) => Model.objectKey("script", script.name)),
        ]);
        const order = Model.objectsInOrder(project)
          .map((entry) => Model.objectKey(entry.kind, entry.item.name))
          .filter((key) => included.has(key));
        if (order.length > 0) {
          content.objectOrder = order;
        }
        content.version = Persistence.versionFor(content);
        return content;
      },

      /** Serialised partial file, in one text. */
      serialize(project, kind) {
        return JSON.stringify(PartialProject.toJson(project, kind), null, 2);
      },

      /** Serialised partial file in chunks, for files too large for one string. */
      *serializeChunks(project, kind) {
        yield* jsonBatches(PartialProject.toJson(project, kind));
      },

      /** Suggested name of the partial file (slug + suffix + .json). */
      fileName(project, kind) {
        const base = Utils.slugify(project.name) || I18n.t("project.defaultFileName");
        const suffixKey = kind === PartialProject.TABLES
          ? "partial.tablesFileSuffix"
          : kind === PartialProject.QUERIES
            ? "partial.queriesFileSuffix"
            : kind === PartialProject.SCRIPTS
              ? "partial.scriptsFileSuffix"
              : "partial.objectsFileSuffix";
        return `${base}_${I18n.t(suffixKey)}.json`;
      },

      /** Validates a JSON text of tables or of queries and scripts.
       *  `expectedKind` is the button pressed: the file must carry that kind.
       *  Returns { ok: true, ... } or { ok: false, errors: [...] }. */
      parse(text, expectedKind) {
        let root;
        try {
          root = JSON.parse(text);
        } catch (err) {
          return { ok: false, errors: [I18n.t("persistence.invalidJson", { message: err.message })] };
        }
        return PartialProject.parseRoot(root, expectedKind);
      },

      /** Same as parse, from a binary stream read in chunks. */
      async parseStream(stream, expectedKind) {
        let root;
        try {
          root = await parseJsonStreamValue(stream);
        } catch (err) {
          return { ok: false, errors: [I18n.t("persistence.invalidJson", { message: err.message })] };
        }
        return PartialProject.parseRoot(root, expectedKind);
      },

      /** Kind of content of a parsed file, or null when it cannot be guessed
       *  (a whole project file carries both kinds, so the button decides). */
      guessKind(root) {
        const hasTables = Array.isArray(root.tables);
        const hasObjects = Array.isArray(root.queries) || Array.isArray(root.scripts);
        if (hasTables && !hasObjects) {
          return PartialProject.TABLES;
        }
        if (hasObjects && !hasTables) {
          return PartialProject.OBJECTS;
        }
        return null;
      },

      /** Validates a plain object and turns it into a partial file. A whole
       *  project file is accepted too: the kind asked for is read from it. */
      parseRoot(root, expectedKind) {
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
        if (root.kind !== undefined && !PartialProject.isKind(root.kind)) {
          errors.push(I18n.t("partial.unknownKind"));
        }
        const declaredKind = PartialProject.isKind(root.kind) ? root.kind : null;
        const expected = PartialProject.isSavePart(expectedKind) ? expectedKind : null;
        const wantsObjects = expected === PartialProject.OBJECTS
          || expected === PartialProject.QUERIES
          || expected === PartialProject.SCRIPTS;
        if (expected && declaredKind) {
          if (expected === PartialProject.TABLES && declaredKind !== PartialProject.TABLES) {
            errors.push(I18n.t("partial.notTablesFile"));
            return { ok: false, errors };
          }
          if (wantsObjects && declaredKind !== PartialProject.OBJECTS) {
            errors.push(I18n.t("partial.notObjectsFile"));
            return { ok: false, errors };
          }
        }
        const kind = expected || declaredKind || PartialProject.guessKind(root);
        if (kind === null) {
          errors.push(I18n.t("partial.unknownFile"));
          return { ok: false, errors };
        }
        if (kind === PartialProject.TABLES) {
          if (!Array.isArray(root.tables)) {
            errors.push(I18n.t("partial.notTablesFile"));
            return { ok: false, errors };
          }
          return PartialProject.parseTables(root, errors);
        }
        if (kind === PartialProject.OBJECTS
            && !Array.isArray(root.queries)
            && !Array.isArray(root.scripts)) {
          errors.push(I18n.t("partial.notObjectsFile"));
          return { ok: false, errors };
        }
        if (kind === PartialProject.QUERIES && !Array.isArray(root.queries)) {
          errors.push(I18n.t("partial.notQueriesFile"));
          return { ok: false, errors };
        }
        if (kind === PartialProject.SCRIPTS && !Array.isArray(root.scripts)) {
          errors.push(I18n.t("partial.notScriptsFile"));
          return { ok: false, errors };
        }
        return PartialProject.parseObjects(root, errors, kind);
      },

      /** Tables half of parseRoot. */
      parseTables(root, errors) {
        const tables = [];
        root.tables.forEach((rawTable, index) => {
          const table = Persistence.parseTable(rawTable, index, errors);
          if (table) {
            tables.push(table);
          }
        });
        const seen = new Set();
        tables.forEach((table) => {
          if (seen.has(table.name)) {
            errors.push(I18n.t("persistence.duplicateTableName", { tableName: table.name }));
          }
          seen.add(table.name);
        });
        const tableFolders = Persistence.parseFolders(root.tableFolders, "tableFolders", errors);
        tables.forEach((table) => {
          if (table.folder && !tableFolders.includes(table.folder)) {
            tableFolders.push(table.folder);
          }
        });
        if (errors.length > 0) {
          return { ok: false, errors };
        }
        const name = typeof root.name === "string" && root.name.trim() !== "" ? root.name : "";
        return { ok: true, kind: PartialProject.TABLES, name, tables, tableFolders, queries: [], scripts: [], folders: [], objectOrder: [] };
      },

      /** Queries and scripts half of parseRoot. The expected part says whether
       *  both lists are read or only one of them. */
      parseObjects(root, errors, expected) {
        const includeQueries = expected !== PartialProject.SCRIPTS;
        const includeScripts = expected !== PartialProject.QUERIES;
        const queries = includeQueries ? Persistence.parseQueries(root.queries, errors) : [];
        const scripts = includeScripts ? Persistence.parseScripts(root.scripts, errors) : [];
        const seenQueries = new Set();
        queries.forEach((query) => {
          if (seenQueries.has(query.name)) {
            errors.push(I18n.t("persistence.duplicateQueryName", { queryName: query.name }));
          }
          seenQueries.add(query.name);
        });
        const seenScripts = new Set();
        scripts.forEach((script) => {
          if (seenScripts.has(script.name)) {
            errors.push(I18n.t("persistence.duplicateScriptName", { scriptName: script.name }));
          }
          seenScripts.add(script.name);
        });
        const folders = Persistence.parseFolders(root.folders, "folders", errors);
        const folderParents = Persistence.parseFolderParents(root.folderParents, folders, "folderParents", errors);
        const rawScriptFolders = includeScripts
          ? Persistence.parseFolders(root.scriptFolders, "scriptFolders", errors)
          : [];
        [...queries, ...scripts].forEach((item) => {
          if (item.folder && !folders.includes(item.folder)) {
            folders.push(item.folder);
          }
        });
        rawScriptFolders.forEach((name) => {
          if (!folders.includes(name)) {
            folders.push(name);
          }
        });
        const knownObjects = new Set(
          queries.map((query) => Model.objectKey("query", query.name))
            .concat(scripts.map((script) => Model.objectKey("script", script.name))),
        );
        const objectOrder = [];
        (Array.isArray(root.objectOrder) ? root.objectOrder : []).forEach((key) => {
          if (typeof key === "string" && knownObjects.has(key) && !objectOrder.includes(key)) {
            objectOrder.push(key);
          }
        });
        if (errors.length > 0) {
          return { ok: false, errors };
        }
        const name = typeof root.name === "string" && root.name.trim() !== "" ? root.name : "";
        return {
          ok: true,
          kind: PartialProject.OBJECTS,
          name,
          tables: [],
          tableFolders: [],
          queries,
          scripts,
          folders: Model.normalizeFolderOrder(folders, folderParents),
          folderParents,
          objectOrder,
        };
      },

      /** Names of the items of the file that already exist in the project and
       *  would be replaced. */
      conflicts(project, parsed, kind) {
        if (kind === PartialProject.TABLES) {
          const current = new Set((project.tables || []).map((table) => table.name));
          return {
            tables: parsed.tables.filter((table) => current.has(table.name)).map((table) => table.name),
            queries: [],
            scripts: [],
          };
        }
        const currentQueries = new Set((project.queries || []).map((query) => query.name));
        const currentScripts = new Set((project.scripts || []).map((script) => script.name));
        return {
          tables: [],
          queries: parsed.queries.filter((query) => currentQueries.has(query.name)).map((query) => query.name),
          scripts: parsed.scripts.filter((script) => currentScripts.has(script.name)).map((script) => script.name),
        };
      },

      /** All names that would be replaced, without repetitions. */
      conflictNames(project, parsed, kind) {
        const found = PartialProject.conflicts(project, parsed, kind);
        return [...new Set([...found.tables, ...found.queries, ...found.scripts])];
      },

      /** Merges a parsed partial file into the project: same names replace,
       *  new ones are appended and the folders are joined. Returns the lists of
       *  added and replaced items as { kind, name }. */
      merge(project, parsed, kind) {
        if (kind === PartialProject.TABLES) {
          if (!Array.isArray(project.tables)) {
            project.tables = [];
          }
          const folders = Array.isArray(project.tableFolders) ? project.tableFolders : (project.tableFolders = []);
          const index = new Map(project.tables.map((table, position) => [table.name, position]));
          const added = [];
          const replaced = [];
          (parsed.tables || []).forEach((table) => {
            const position = index.get(table.name);
            if (position === undefined) {
              project.tables.push(table);
              index.set(table.name, project.tables.length - 1);
              added.push({ kind: "table", name: table.name });
            } else {
              project.tables[position] = table;
              replaced.push({ kind: "table", name: table.name });
            }
          });
          (parsed.tableFolders || []).forEach((name) => {
            if (!folders.includes(name)) {
              folders.push(name);
            }
          });
          (parsed.tables || []).forEach((table) => {
            if (table.folder && !folders.includes(table.folder)) {
              folders.push(table.folder);
            }
          });
          return { added, replaced };
        }
        if (!Array.isArray(project.queries)) {
          project.queries = [];
        }
        if (!Array.isArray(project.scripts)) {
          project.scripts = [];
        }
        // The order that is already on screen is kept; the new items follow it
        // in the order of the file.
        const existingOrder = Model.objectsInOrder(project)
          .map((entry) => Model.objectKey(entry.kind, entry.item.name));
        const folders = Array.isArray(project.folders) ? project.folders : (project.folders = []);
        const knownFolders = new Set(folders);
        const queryIndex = new Map(project.queries.map((query, position) => [query.name, position]));
        const scriptIndex = new Map(project.scripts.map((script, position) => [script.name, position]));
        const added = [];
        const replaced = [];
        (parsed.queries || []).forEach((query) => {
          const position = queryIndex.get(query.name);
          if (position === undefined) {
            project.queries.push(query);
            queryIndex.set(query.name, project.queries.length - 1);
            added.push({ kind: "query", name: query.name });
          } else {
            project.queries[position] = query;
            replaced.push({ kind: "query", name: query.name });
          }
        });
        (parsed.scripts || []).forEach((script) => {
          const position = scriptIndex.get(script.name);
          if (position === undefined) {
            project.scripts.push(script);
            scriptIndex.set(script.name, project.scripts.length - 1);
            added.push({ kind: "script", name: script.name });
          } else {
            project.scripts[position] = script;
            replaced.push({ kind: "script", name: script.name });
          }
        });
        (parsed.folders || []).forEach((name) => {
          if (!folders.includes(name)) {
            folders.push(name);
          }
        });
        [...(parsed.queries || []), ...(parsed.scripts || [])].forEach((item) => {
          if (item.folder && !folders.includes(item.folder)) {
            folders.push(item.folder);
          }
        });
        // The folders that were already in the project keep their structure.
        // A new folder adopts the parent it brings in the file when that
        // parent exists after the merge; the hierarchy may have any depth and
        // normalizeFolderParents breaks any cycle the merge could close.
        const mergedParents = { ...Model.folderParentsOf(project, "queries") };
        const parsedParents = parsed.folderParents || {};
        Object.keys(parsedParents).forEach((child) => {
          if (knownFolders.has(child) || !folders.includes(child)) {
            return;
          }
          const parent = parsedParents[child];
          if (!folders.includes(parent) || mergedParents[child]) {
            return;
          }
          mergedParents[child] = parent;
        });
        const cleanParents = Model.normalizeFolderParents(folders, mergedParents);
        const orderedFolders = Model.normalizeFolderOrder(folders, cleanParents);
        // Queries and scripts share the folder list.
        project.folders = orderedFolders;
        project.scriptFolders = orderedFolders.slice();
        if (Object.keys(cleanParents).length > 0) {
          project.folderParents = cleanParents;
        } else {
          delete project.folderParents;
        }
        const knownObjects = new Set(project.queries
          .map((query) => Model.objectKey("query", query.name))
          .concat(project.scripts.map((script) => Model.objectKey("script", script.name))));
        const order = [];
        const seen = new Set();
        const addKey = (key) => {
          if (knownObjects.has(key) && !seen.has(key)) {
            seen.add(key);
            order.push(key);
          }
        };
        existingOrder.forEach(addKey);
        (parsed.objectOrder || []).forEach(addKey);
        project.queries.forEach((query) => addKey(Model.objectKey("query", query.name)));
        project.scripts.forEach((script) => addKey(Model.objectKey("script", script.name)));
        if (order.length > 0) {
          project.objectOrder = order;
        }
        return { added, replaced };
      },
    };

    /** Next free ID, from the highest one found in the rows. */
    function computeNextId(rows, idField) {
      if (!idField) {
        return 1;
      }
      return maxIdValue(rows, idField) + 1;
    }

    /** Highest value of the auto-increment ID field in the rows. */
    function maxIdValue(rows, idField) {
      return rows.reduce(
        (max, row) => (typeof row[idField] === "number" && row[idField] > max ? row[idField] : max),
        0,
      );
    }

