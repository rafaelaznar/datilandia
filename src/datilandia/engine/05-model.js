/* datilandia · engine · 05-model (index.html 6985-8552) */
"use strict";

    /* =====================================================================
       2 · MODEL AND STATE
       Structure of the project in memory (store) and operations on
       tables, fields and rows.
       ===================================================================== */

    /** Version of the program, hardcoded and shown in the dashboard. */
    const APP_VERSION = "1.0";

    /** Factory default settings (each project keeps its own). */
    const DEFAULT_SETTINGS = {
      language: I18n.DEFAULT_LANGUAGE,
      rowsPerPageTable: 200,
      rowsPerPageQuery: 100,
      // Safety limit of the members of one PIVOT axis (v2).
      pivotMaxMembers: 200,
      importCsv: { delimiter: "tab", customDelimiter: "", header: true, skipInvalid: false },
      exportCsv: { delimiter: ";", customDelimiter: "", header: true, decimalComma: false },
    };

    /** Global state of the open project (a live reference for automation).
     *  Test mode is not stored: it is deduced from the queries
     *  (Model.isTestProject). */
    const Store = {
      project: {
        name: "",           // named on start-up, in the language in use then
        folders: [],        // folders of the queries, in display order
        foldedFolders: [],  // of those folders, the ones that are folded
        tableFolders: [],   // folders of the tables, in display order
        foldedTableFolders: [], // of those folders, the ones that are folded
        scriptFolders: [],  // folders of the scripts, in display order
        foldedScriptFolders: [], // of those folders, the ones that are folded
        tablesFolded: false, // is the list of tables folded? (without folders)
        tables: [],
        queries: [],
        scripts: [],
        settings: Utils.cloneJson(DEFAULT_SETTINGS),
      },

      /** Are there unsaved changes in the project? */
      dirty: false,

      /** Replaces the project content keeping the same reference. Queries and
       *  scripts now share one folder list: the old lists of both are merged
       *  here, so an old file keeps its folders without editing it. */
      replaceProject(source) {
        Store.project.name = source.name;
        const folders = [];
        const addFolder = (name) => {
          if (name && !folders.includes(name)) {
            folders.push(name);
          }
        };
        Model.foldersOf(source, "queries").forEach(addFolder);
        (source.scriptFolders || []).forEach(addFolder);
        (source.queries || []).forEach((item) => addFolder(item.folder));
        (source.scripts || []).forEach((item) => addFolder(item.folder));
        Store.project.folders = folders;
        const parents = Model.normalizeFolderParents(folders, source.folderParents);
        if (Object.keys(parents).length > 0) {
          Store.project.folderParents = parents;
          Store.project.folders = Model.normalizeFolderOrder(folders, parents);
        } else {
          delete Store.project.folderParents;
        }
        Store.project.scriptFolders = Store.project.folders;
        const folded = [];
        const addFolded = (name) => {
          if ((name === "" || folders.includes(name)) && !folded.includes(name)) {
            folded.push(name);
          }
        };
        Model.foldedOf(source, "queries").forEach(addFolded);
        (source.foldedScriptFolders || []).forEach(addFolded);
        Store.project.foldedFolders = folded;
        Store.project.foldedScriptFolders = folded;
        Store.project.tableFolders = Model.foldersOf(source, "tables");
        Store.project.foldedTableFolders = Model.foldedOf(source, "tables");
        Store.project.tablesFolded = Model.tablesFolded(source);
        Store.project.tables = source.tables;
        Store.project.queries = source.queries;
        Store.project.scripts = Array.isArray(source.scripts) ? source.scripts : [];
        if (Array.isArray(source.objectOrder) && source.objectOrder.length > 0) {
          Store.project.objectOrder = source.objectOrder.slice();
        } else {
          delete Store.project.objectOrder;
        }
        Store.project.settings = source.settings;
      },
    };

    window.datilandia.store = Store.project;
    window.datilandia.version = APP_VERSION;

    const Model = {
      /** Is the project in test mode? Yes, when any of its queries checks an
       *  asserted result: it is not stored in the file (the old "testing"
       *  property is ignored), it is deduced from the queries. */
      isTestProject(project) {
        return (project.queries || []).some((query) => Boolean(query.assert))
          || (project.scripts || []).some((script) => Boolean(script.assert));
      },

      /** Does a SQL or a JavaScript script carry {{ … }} parameters? Strings
       *  and comments are skipped, so a parameter inside them does not count. */
      hasParameters(text, script) {
        try {
          const spans = script ? SqlParams.scanCode(text) : SqlParams.paramSpans(text);
          return spans.length > 0;
        } catch (err) {
          return false;
        }
      },

      /** Figures of the open project for the welcome dashboard: tables, rows and
       *  fields added up, foreign keys, queries (how many check an asserted
       *  result and how many are read as a table) and related table pairs.
       *  A pair counts once even with foreign keys in both directions, and a
       *  self-reference (a table with itself) is a pair too. A query counts as
       *  a view when another one reads it in its FROM (the text is parsed, not
       *  run). */
      projectStats(project) {
        const tables = project.tables || [];
        const queries = project.queries || [];
        const scripts = project.scripts || [];
        const parejas = new Set();
        const outgoingTables = new Set();
        const incomingTables = new Set();
        let rows = 0;
        let fields = 0;
        let cells = 0;
        let references = 0;
        let views = 0;
        let dependencies = 0;
        let emptyTables = 0;
        let largestTable = null;
        let widestTable = null;
        tables.forEach((table) => {
          const tableRows = table.rows.length;
          const tableFields = table.fields.length;
          rows += tableRows;
          fields += tableFields;
          cells += tableRows * tableFields;
          if (tableRows === 0) {
            emptyTables += 1;
          }
          if (!largestTable || tableRows > largestTable.rows) {
            largestTable = { name: table.name, rows: tableRows };
          }
          if (!widestTable || tableFields > widestTable.fields) {
            widestTable = { name: table.name, fields: tableFields };
          }
          table.fields.forEach((field) => {
            if (!field.references) {
              return;
            }
            references += 1;
            outgoingTables.add(table.name);
            incomingTables.add(field.references.table);
            // A pair has no direction: A→B and B→A are the same.
            parejas.add([table.name, field.references.table].sort().join("\u0000"));
          });
        });
        const graph = ProjectGraph.build(project);
        let objectsWithoutUse = 0;
        graph.nodes.forEach((node) => {
          if (node.kind !== "query" && node.kind !== "script") {
            return;
          }
          dependencies += node.sources.length;
          if (node.dependents.length > 0) {
            views += 1;
          } else {
            objectsWithoutUse += 1;
          }
        });
        const queriesWithTest = queries.filter((query) => Boolean(query.assert)).length;
        const scriptsWithTest = scripts.filter((script) => Boolean(script.assert)).length;
        const tested = queriesWithTest + scriptsWithTest;
        const testable = queries.length + scripts.length;
        let parameterizedQueries = 0;
        let pivotQueries = 0;
        queries.forEach((query) => {
          if (Model.hasParameters(query.sql)) {
            parameterizedQueries += 1;
          }
          if (PivotEngine.isPivot(query.sql)) {
            pivotQueries += 1;
          }
        });
        const parameterizedScripts = scripts.filter((script) => Model.hasParameters(script.code, true)).length;
        const parameterized = parameterizedQueries + parameterizedScripts;
        const tableFolders = Model.foldersOf(project, "tables");
        const objectFolders = Model.foldersOf(project, "objects");
        const emptyTableFolders = tableFolders
          .filter((name) => !tables.some((table) => table.folder === name)).length;
        const objectTotals = Model.folderTotals(project, "objects");
        const emptyObjectFolders = objectFolders
          .filter((name) => (objectTotals.get(name) || 0) === 0).length;
        const isolatedTables = tables.filter((table) => !outgoingTables.has(table.name)
          && !incomingTables.has(table.name)
          && ProjectGraph.dependentsIn(graph, "table", table.name).length === 0).length;
        const quality = Model.dataQuality(project, cells);
        return {
          tables: tables.length,
          rows,
          fields,
          cells,
          folders: tableFolders.length + objectFolders.length,
          emptyFolders: emptyTableFolders + emptyObjectFolders,
          emptyTables,
          isolatedTables,
          references,
          queries: queries.length,
          queriesWithTest,
          scripts: scripts.length,
          scriptsWithTest,
          parameterized,
          parameterizedQueries,
          parameterizedScripts,
          pivotQueries,
          relatedPairs: parejas.size,
          views,
          dependencies,
          objectsWithoutTest: testable - tested,
          objectsWithoutUse,
          maxDependencyDepth: Model.dependencyDepth(graph),
          averageRows: tables.length ? Math.round((rows / tables.length) * 10) / 10 : 0,
          averageFields: tables.length ? Math.round((fields / tables.length) * 10) / 10 : 0,
          largestTable,
          widestTable,
          emptyFields: quality.emptyFields,
          emptyCells: quality.emptyCells,
          orphanReferences: quality.orphanReferences,
          qualityLimited: quality.limited,
          testCoverage: testable ? Math.round((tested / testable) * 1000) / 10 : 0,
        };
      },

      /** Cell limit above which the data-quality figures are not scanned:
       *  the dashboard must stay quick even with very large tables. */
      QUALITY_CELL_LIMIT: 250000,

      /** Empty fields and cells plus orphan foreign keys, in one pass over the
       *  rows. Above the cell limit it answers limited:true, with no figures. */
      dataQuality(project, cells) {
        const total = cells === undefined
          ? (project.tables || []).reduce((sum, table) => sum + table.rows.length * table.fields.length, 0)
          : cells;
        if (total > Model.QUALITY_CELL_LIMIT) {
          return { limited: true, emptyFields: null, emptyCells: null, orphanReferences: null };
        }
        const tables = project.tables || [];
        let emptyFields = 0;
        let emptyCells = 0;
        tables.forEach((table) => {
          table.fields.forEach((field) => {
            let allEmpty = table.rows.length > 0;
            table.rows.forEach((row) => {
              const value = row[field.name];
              if (value === null || value === undefined || value === "") {
                emptyCells += 1;
              } else {
                allEmpty = false;
              }
            });
            if (allEmpty) {
              emptyFields += 1;
            }
          });
        });
        let orphanReferences = 0;
        tables.forEach((table) => {
          table.fields.forEach((field) => {
            if (!field.references) {
              return;
            }
            const target = tables.find((candidate) => candidate.name === field.references.table);
            const valid = new Set();
            if (target) {
              target.rows.forEach((row) => {
                const value = row[field.references.field];
                if (value !== null && value !== undefined && value !== "") {
                  valid.add(value);
                }
              });
            }
            table.rows.forEach((row) => {
              const value = row[field.name];
              if (value !== null && value !== undefined && value !== "" && !valid.has(value)) {
                orphanReferences += 1;
              }
            });
          });
        });
        return { limited: false, emptyFields, emptyCells, orphanReferences };
      },

      /** Longest chain of objects that read other objects (tables are the
       *  base). A cycle is cut so a hand-written file cannot hang the count. */
      dependencyDepth(graph) {
        const memo = new Map();
        const visiting = new Set();
        const depthOf = (key) => {
          if (memo.has(key)) {
            return memo.get(key);
          }
          if (visiting.has(key)) {
            return 0;
          }
          visiting.add(key);
          const node = graph.nodes.get(key);
          let depth = 0;
          if (node) {
            node.sources.forEach((source) => {
              const sourceKey = ProjectGraph.refKey(source);
              if (graph.nodes.has(sourceKey)) {
                depth = Math.max(depth, 1 + depthOf(sourceKey));
              }
            });
          }
          visiting.delete(key);
          memo.set(key, depth);
          return depth;
        };
        let max = 0;
        graph.nodes.forEach((node, key) => {
          if (node.kind === "query" || node.kind === "script") {
            max = Math.max(max, depthOf(key));
          }
        });
        return max;
      },

      /* --- Folders of the lists (tables and queries) --------------------- */

      /** Kinds of list that are grouped in folders, with the keys of the project
       *  that hold their state. */
      GROUP_KINDS: {
        tables: { folders: "tableFolders", folded: "foldedTableFolders", items: "tables", parents: null },
        queries: { folders: "folders", folded: "foldedFolders", items: "queries", parents: "folderParents" },
        // Queries and scripts share the same folders: one list in the sidebar
        // mixes both and a folder holds the ones of either kind that name it.
        scripts: { folders: "folders", folded: "foldedFolders", items: "scripts", parents: "folderParents" },
        objects: { folders: "folders", folded: "foldedFolders", items: null, parents: "folderParents" },
      },

      /** Spec of a kind of list. The kind is the last argument everywhere and,
       *  with no kind, it answers for the queries: the list that had folders
       *  first, so the calls that were already written keep working. */
      groupOf(kind) {
        return Model.GROUP_KINDS[kind || "queries"];
      },

      /** Folder list of a kind of list: always an array, in display order. */
      foldersOf(project, kind) {
        const raw = project[Model.groupOf(kind).folders];
        return Array.isArray(raw) ? raw : [];
      },

      /** Parents of the folders of a kind: { child: parent }. Queries and
       *  scripts keep a hierarchy of any depth; the tables answer {}. */
      folderParentsOf(project, kind) {
        const key = Model.groupOf(kind).parents;
        if (!key) {
          return {};
        }
        const raw = project[key];
        return raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
      },

      /** Parent of a folder of that kind, or null when it is a root. */
      parentOf(project, name, kind) {
        return Model.folderParentsOf(project, kind)[name] || null;
      },

      /** Child folders of a folder of that kind, in display order. */
      childFoldersOf(project, parent, kind) {
        const parents = Model.folderParentsOf(project, kind);
        return Model.foldersOf(project, kind).filter((name) => parents[name] === parent);
      },

      /** Every folder of the subtree of `name`, in display order: that folder
       *  first and then all its descendants, at any depth. */
      folderSubtreeOf(project, name, kind) {
        const subtree = [];
        const seen = new Set();
        const add = (folder) => {
          if (seen.has(folder)) {
            return;
          }
          seen.add(folder);
          subtree.push(folder);
          Model.childFoldersOf(project, folder, kind).forEach(add);
        };
        add(name);
        return subtree;
      },

      /** Depth of a folder of that kind: 0 for a root, 1 for its child, 2 for
       *  a grandchild and so on. */
      folderDepth(project, name, kind) {
        let depth = 0;
        const seen = new Set([name]);
        let parent = Model.parentOf(project, name, kind);
        while (parent && !seen.has(parent)) {
          depth += 1;
          seen.add(parent);
          parent = Model.parentOf(project, parent, kind);
        }
        return depth;
      },

      /** Full path of a folder, for the menus and the summaries: the chain of
       *  its ancestors at any depth, joined with « / ». */
      folderPath(project, name, kind) {
        const chain = [];
        const seen = new Set();
        let current = name;
        while (current && !seen.has(current)) {
          seen.add(current);
          chain.unshift(current);
          current = Model.parentOf(project, current, kind);
        }
        return chain.join(" / ");
      },

      /** Every folder of that kind in display order: the roots in their order,
       *  each one followed by its descendants at any depth. A child whose
       *  parent is not in the list is answered as a root, so a broken
       *  hand-written file cannot make a folder disappear. */
      foldersInDisplayOrder(project, kind) {
        const folders = Model.foldersOf(project, kind);
        const parents = Model.folderParentsOf(project, kind);
        const known = new Set(folders);
        const children = new Map(folders.map((name) => [name, []]));
        folders.forEach((name) => {
          const parent = parents[name];
          if (parent && known.has(parent) && parent !== name) {
            children.get(parent).push(name);
          }
        });
        const roots = folders.filter((name) => !parents[name] || !known.has(parents[name]));
        const ordered = [];
        const seen = new Set();
        const add = (name, depth) => {
          if (seen.has(name)) {
            return;
          }
          seen.add(name);
          ordered.push({ name: name, parent: depth === 0 ? null : parents[name], depth: depth });
          children.get(name).forEach((child) => add(child, depth + 1));
        };
        roots.forEach((name) => add(name, 0));
        folders.forEach((name) => add(name, Model.folderDepth(project, name, kind)));
        return ordered;
      },

      /** Sibling folders of a folder of that kind (its parent's children, or
       *  every root), in display order. */
      siblingFoldersOf(project, name, kind) {
        const parent = Model.parentOf(project, name, kind);
        if (parent) {
          return Model.childFoldersOf(project, parent, kind);
        }
        return Model.foldersOf(project, kind)
          .filter((candidate) => !Model.parentOf(project, candidate, kind));
      },

      /** Keeps only the parent entries that point at existing folders and
       *  breaks the cycles: a folder may hang from any other folder, at any
       *  depth, but never from itself or from one of its descendants. Used
       *  when a project is replaced in memory: the strict validation of the
       *  file lives in Persistence. */
      normalizeFolderParents(folders, parents) {
        const known = new Set(folders);
        const clean = {};
        if (parents === null || typeof parents !== "object" || Array.isArray(parents)) {
          return clean;
        }
        Object.keys(parents).forEach((child) => {
          const parent = parents[child];
          if (typeof child !== "string" || typeof parent !== "string") {
            return;
          }
          if (child === parent || !known.has(child) || !known.has(parent)) {
            return;
          }
          clean[child] = parent;
        });
        // A folder cannot hang from itself or from one of its descendants: a
        // cycle would never end and would make the tree impossible to paint.
        Object.keys(clean).forEach((child) => {
          const seen = new Set();
          let current = clean[child];
          while (current) {
            if (current === child) {
              delete clean[child];
              return;
            }
            if (seen.has(current)) {
              // A cycle between other folders: another edge will break it.
              return;
            }
            seen.add(current);
            current = Object.hasOwn(clean, current) ? clean[current] : null;
          }
        });
        return clean;
      },

      /** Sorts a folder list in preorder: roots in their order, each one
       *  followed by all its descendants, at any depth. */
      normalizeFolderOrder(folders, parents) {
        const known = new Set(folders);
        const roots = folders.filter((name) => !parents[name] || !known.has(parents[name]));
        const ordered = [];
        const seen = new Set();
        const add = (name) => {
          if (seen.has(name)) {
            return;
          }
          seen.add(name);
          ordered.push(name);
          folders.filter((child) => parents[child] === name).forEach(add);
        };
        roots.forEach(add);
        folders.forEach((name) => {
          if (!seen.has(name)) {
            ordered.push(name);
            seen.add(name);
          }
        });
        return ordered;
      },

      /** Recursive number of items of every folder of that kind: its own items
       *  plus the ones of all its descendants, at any depth. */
      folderTotals(project, kind) {
        const { counts } = Model.folderCounts(project, kind);
        const totals = new Map(counts);
        const parents = Model.folderParentsOf(project, kind);
        Model.foldersOf(project, kind).forEach((name) => {
          const count = counts.get(name) || 0;
          const seen = new Set([name]);
          let parent = parents[name];
          while (parent && totals.has(parent) && !seen.has(parent)) {
            totals.set(parent, totals.get(parent) + count);
            seen.add(parent);
            parent = parents[parent];
          }
        });
        return totals;
      },

      /** Key of one object in the shared order of the list of queries and
       *  scripts. The kind never carries a colon, so the name may have one. */
      objectKey(kind, name) {
        return `${kind === "script" ? "script" : "query"}:${name}`;
      },

      /** Entries { kind, item } of every query and script in the order of the
       *  shared list. The order lives in `project.objectOrder`; the entries it
       *  does not name (an old file, a new item) are appended at the end, the
       *  queries first and then the scripts, as the list used to show them. */
      objectsInOrder(project) {
        const entries = [];
        const byKey = new Map();
        (project.queries || []).forEach((item) => {
          const key = Model.objectKey("query", item.name);
          byKey.set(key, { kind: "query", item });
        });
        (project.scripts || []).forEach((item) => {
          const key = Model.objectKey("script", item.name);
          byKey.set(key, { kind: "script", item });
        });
        const seen = new Set();
        const order = Array.isArray(project.objectOrder) ? project.objectOrder : [];
        order.forEach((key) => {
          if (typeof key === "string" && byKey.has(key) && !seen.has(key)) {
            seen.add(key);
            entries.push(byKey.get(key));
          }
        });
        byKey.forEach((entry, key) => {
          if (!seen.has(key)) {
            entries.push(entry);
          }
        });
        return entries;
      },

      /** Items of a folder of a kind of list, in project order; null (or "") is
       *  «no folder». The shared kind mixes queries and scripts in the order of
       *  the list. */
      itemsInFolder(project, folder, kind) {
        const wanted = folder || null;
        if (kind === "objects") {
          return Model.objectsInOrder(project)
            .filter((entry) => (entry.item.folder || null) === wanted)
            .map((entry) => entry.item);
        }
        return project[Model.groupOf(kind).items].filter((item) => (item.folder || null) === wanted);
      },

      /** Items of every folder of that kind, plus how many are left without one. */
      folderCounts(project, kind) {
        const counts = new Map(Model.foldersOf(project, kind).map((name) => [name, 0]));
        let none = 0;
        const lists = kind === "objects"
          ? [project.queries || [], project.scripts || []]
          : [project[Model.groupOf(kind).items]];
        lists.forEach((items) => items.forEach((item) => {
          if (item.folder && counts.has(item.folder)) {
            counts.set(item.folder, counts.get(item.folder) + 1);
          } else {
            none += 1;
          }
        }));
        return { counts, none };
      },

      /** Folded folders of that kind: always an array. The empty name is the
       *  «no folder» group of the sidebar, which is folded like the rest. */
      foldedOf(project, kind) {
        const raw = project[Model.groupOf(kind).folded];
        return Array.isArray(raw) ? raw : [];
      },

      /** Is that folder of that kind folded? */
      isFolded(project, name, kind) {
        return Model.foldedOf(project, kind).includes(name);
      },

      /** Folds a folder of that kind (the «no folder» group counts as one).
       *  Folding a folder that is already folded changes nothing. */
      foldFolder(project, name, kind) {
        const key = Model.groupOf(kind).folded;
        if (name !== "" && !Model.foldersOf(project, kind).includes(name)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: name }) };
        }
        if (!Array.isArray(project[key])) {
          project[key] = [];
        }
        if (!project[key].includes(name)) {
          project[key].push(name);
        }
        return { ok: true, error: "" };
      },

      /** Unfolds a folder of that kind. A folder that is not folded is left as
       *  it is. */
      unfoldFolder(project, name, kind) {
        const key = Model.groupOf(kind).folded;
        if (Array.isArray(project[key])) {
          project[key] = project[key].filter((item) => item !== name);
        }
        return { ok: true, error: "" };
      },

      /** Is the list of tables folded? The whole list is one group, like a
       *  single folder with every table inside. */
      tablesFolded(project) {
        return project.tablesFolded === true;
      },

      /** Folds the list of tables. */
      foldTableList(project) {
        project.tablesFolded = true;
      },

      /** Unfolds the list of tables (the key leaves the project). */
      unfoldTableList(project) {
        delete project.tablesFolded;
      },

      /** Creates a folder of that kind. The name is trimmed; empty and repeated
       *  names fail. */
      addFolder(project, name, kind) {
        const key = Model.groupOf(kind).folders;
        const clean = String(name === undefined || name === null ? "" : name).trim();
        if (clean === "") {
          return { ok: false, error: I18n.t("folders.nameRequired") };
        }
        if (Model.foldersOf(project, kind).includes(clean)) {
          return { ok: false, error: I18n.t("folders.nameDuplicate", { name: clean }) };
        }
        if (!Array.isArray(project[key])) {
          project[key] = [];
        }
        project[key].push(clean);
        // The whole-list fold of the tables only means something while the list
        // is flat: as soon as the first folder of tables appears it steps aside
        // for good, so deleting it later cannot bring the old fold back.
        if (kind === "tables") {
          delete project.tablesFolded;
        }
        return { ok: true, error: "" };
      },

      /** Creates a subfolder of any folder of queries or scripts: the parent
       *  may be a root or a subfolder, so the tree has any depth. */
      addSubfolder(project, parent, name, kind) {
        const spec = Model.groupOf(kind);
        if (!spec.parents) {
          return { ok: false, error: "" };
        }
        const folders = Model.foldersOf(project, kind);
        if (!folders.includes(parent)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: parent }) };
        }
        const clean = String(name === undefined || name === null ? "" : name).trim();
        if (clean === "") {
          return { ok: false, error: I18n.t("folders.nameRequired") };
        }
        if (folders.includes(clean)) {
          return { ok: false, error: I18n.t("folders.nameDuplicate", { name: clean }) };
        }
        // The new folder goes after the whole subtree of its parent, so the
        // list keeps its preorder: a folder and then all its descendants.
        const subtree = Model.folderSubtreeOf(project, parent, kind);
        const at = folders.indexOf(subtree[subtree.length - 1]) + 1;
        project[spec.folders] = folders.slice(0, at).concat([clean], folders.slice(at));
        const parents = { ...Model.folderParentsOf(project, kind) };
        parents[clean] = parent;
        project[spec.parents] = parents;
        return { ok: true, error: "" };
      },

      /** Can a folder be moved into `parent` (or to the top level when it is
       *  null or "")? Any folder may be a parent, at any depth, as long as it
       *  is neither the folder itself nor one of its descendants. The
       *  rejection says why. */
      canSetFolderParent(project, name, parent, kind) {
        const spec = Model.groupOf(kind);
        if (!spec.parents) {
          return { ok: false, error: "" };
        }
        const folders = Model.foldersOf(project, kind);
        if (!folders.includes(name)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: name }) };
        }
        const target = parent === undefined || parent === null || parent === "" ? null : String(parent).trim();
        if (target !== null) {
          if (!folders.includes(target)) {
            return { ok: false, error: I18n.t("folders.unknown", { name: target }) };
          }
          if (target === name) {
            return { ok: false, error: I18n.t("folders.cannotMoveIntoSelf") };
          }
          // The target cannot be one of the descendants of the folder: that
          // would close a cycle.
          const seen = new Set();
          let current = target;
          while (current && !seen.has(current)) {
            if (current === name) {
              return { ok: false, error: I18n.t("folders.cannotMoveIntoChild") };
            }
            seen.add(current);
            current = Model.parentOf(project, current, kind);
          }
        }
        return { ok: true, error: "" };
      },

      /** Moves a folder inside another root, changes its parent or promotes it
       *  to the top level. The folder goes to the end of its new group and the
       *  list is normalised to preorder. */
      setFolderParent(project, name, parent, kind) {
        const spec = Model.groupOf(kind);
        const check = Model.canSetFolderParent(project, name, parent, kind);
        if (!check.ok) {
          return check;
        }
        const target = parent === undefined || parent === null || parent === "" ? null : String(parent).trim();
        if (Model.parentOf(project, name, kind) === target) {
          return { ok: true, error: "" };
        }
        const folders = Model.foldersOf(project, kind).filter((candidate) => candidate !== name);
        folders.push(name);
        if (target !== null) {
          const parents = { ...Model.folderParentsOf(project, kind) };
          parents[name] = target;
          project[spec.parents] = parents;
        } else if (project[spec.parents]) {
          const parents = { ...Model.folderParentsOf(project, kind) };
          delete parents[name];
          if (Object.keys(parents).length === 0) {
            delete project[spec.parents];
          } else {
            project[spec.parents] = parents;
          }
        }
        project[spec.folders] = Model.normalizeFolderOrder(folders, Model.folderParentsOf(project, kind));
        return { ok: true, error: "" };
      },

      /** Renames a folder of that kind and takes its items with it. Renaming to
       *  the name it already has is a no-op, not an error. */
      renameFolder(project, from, to, kind) {
        const spec = Model.groupOf(kind);
        const folders = Model.foldersOf(project, kind);
        if (kind === "objects") {
          if (!folders.includes(from)) {
            return { ok: false, error: I18n.t("folders.unknown", { name: from }) };
          }
          const clean = String(to === undefined || to === null ? "" : to).trim();
          if (clean === "") {
            return { ok: false, error: I18n.t("folders.nameRequired") };
          }
          if (clean === from) {
            return { ok: true, error: "" };
          }
          if (folders.includes(clean)) {
            return { ok: false, error: I18n.t("folders.nameDuplicate", { name: clean }) };
          }
          project.folders = folders.map((name) => (name === from ? clean : name));
          [project.queries || [], project.scripts || []].forEach((items) => {
            items.forEach((item) => {
              if (item.folder === from) {
                item.folder = clean;
              }
            });
          });
          if (Array.isArray(project.foldedFolders)) {
            project.foldedFolders = project.foldedFolders.map((name) => (name === from ? clean : name));
          }
          if (project.folderParents && typeof project.folderParents === "object" && !Array.isArray(project.folderParents)) {
            const parents = {};
            Object.keys(project.folderParents).forEach((child) => {
              const parent = project.folderParents[child];
              parents[child === from ? clean : child] = parent === from ? clean : parent;
            });
            project.folderParents = parents;
          }
          return { ok: true, error: "" };
        }
        if (!folders.includes(from)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: from }) };
        }
        const clean = String(to === undefined || to === null ? "" : to).trim();
        if (clean === "") {
          return { ok: false, error: I18n.t("folders.nameRequired") };
        }
        if (clean === from) {
          return { ok: true, error: "" };
        }
        if (folders.includes(clean)) {
          return { ok: false, error: I18n.t("folders.nameDuplicate", { name: clean }) };
        }
        project[spec.folders] = folders.map((name) => (name === from ? clean : name));
        project[spec.items].forEach((item) => {
          if (item.folder === from) {
            item.folder = clean;
          }
        });
        if (Array.isArray(project[spec.folded])) {
          project[spec.folded] = project[spec.folded].map((name) => (name === from ? clean : name));
        }
        if (spec.parents && project[spec.parents] && typeof project[spec.parents] === "object" && !Array.isArray(project[spec.parents])) {
          const parents = {};
          Object.keys(project[spec.parents]).forEach((child) => {
            const parent = project[spec.parents][child];
            parents[child === from ? clean : child] = parent === from ? clean : parent;
          });
          project[spec.parents] = parents;
        }
        return { ok: true, error: "" };
      },

      /** Deletes a folder of that kind: its items are kept, without a folder. */
      deleteFolder(project, name, kind) {
        const spec = Model.groupOf(kind);
        const folders = Model.foldersOf(project, kind);
        if (!folders.includes(name)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: name }) };
        }
        if (kind === "objects") {
          project.folders = folders.filter((candidate) => candidate !== name);
          [project.queries || [], project.scripts || []].forEach((items) => {
            items.forEach((item) => {
              if (item.folder === name) {
                delete item.folder;
              }
            });
          });
          if (Array.isArray(project.foldedFolders)) {
            project.foldedFolders = project.foldedFolders.filter((item) => item !== name);
          }
          if (project.folderParents && typeof project.folderParents === "object" && !Array.isArray(project.folderParents)) {
            const parents = {};
            Object.keys(project.folderParents).forEach((child) => {
              const parent = project.folderParents[child];
              if (child !== name && parent !== name) {
                parents[child] = parent;
              }
            });
            if (Object.keys(parents).length === 0) {
              delete project.folderParents;
            } else {
              project.folderParents = parents;
            }
          }
          return { ok: true, error: "" };
        }
        project[spec.folders] = folders.filter((candidate) => candidate !== name);
        project[spec.items].forEach((item) => {
          if (item.folder === name) {
            delete item.folder;
          }
        });
        if (Array.isArray(project[spec.folded])) {
          project[spec.folded] = project[spec.folded].filter((item) => item !== name);
        }
        if (spec.parents && project[spec.parents] && typeof project[spec.parents] === "object" && !Array.isArray(project[spec.parents])) {
          const parents = {};
          Object.keys(project[spec.parents]).forEach((child) => {
            const parent = project[spec.parents][child];
            if (child !== name && parent !== name) {
              parents[child] = parent;
            }
          });
          if (Object.keys(parents).length === 0) {
            delete project[spec.parents];
          } else {
            project[spec.parents] = parents;
          }
        }
        return { ok: true, error: "" };
      },

      /** Moves a folder of that kind one place up (-1) or down (1) among its
       *  siblings, taking its whole subtree with it. In a flat list this is
       *  the old swap with the neighbour. */
      moveFolder(project, name, step, kind) {
        const spec = Model.groupOf(kind);
        const folders = Model.foldersOf(project, kind);
        if (!folders.includes(name)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: name }) };
        }
        const siblings = Model.siblingFoldersOf(project, name, kind);
        const at = siblings.indexOf(name);
        const target = siblings[at + (step < 0 ? -1 : 1)];
        if (!target) {
          return { ok: false, error: "" };
        }
        const block = Model.folderSubtreeOf(project, name, kind);
        const targetBlock = Model.folderSubtreeOf(project, target, kind);
        const without = folders.filter((candidate) => !block.includes(candidate));
        let index = without.indexOf(target);
        if (step > 0) {
          index += targetBlock.length;
        }
        without.splice(index, 0, ...block);
        project[spec.folders] = Model.normalizeFolderOrder(without, Model.folderParentsOf(project, kind));
        return { ok: true, error: "" };
      },

      /** Puts an item of a kind of list in a folder (null or "" takes it out of
       *  every folder). */
      moveToFolder(project, itemName, folder, kind) {
        const item = project[Model.groupOf(kind).items].find((candidate) => candidate.name === itemName);
        if (!item) {
          return { ok: false, error: I18n.t("folders.unknown", { name: itemName }) };
        }
        const clean = String(folder === undefined || folder === null ? "" : folder).trim();
        if (clean === "") {
          delete item.folder;
          return { ok: true, error: "" };
        }
        if (!Model.foldersOf(project, kind).includes(clean)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: clean }) };
        }
        item.folder = clean;
        return { ok: true, error: "" };
      },

      /* --- Old names of the folders of the queries ----------------------- */

      /** Queries of a folder: `itemsInFolder` for the list of the queries. */
      queriesInFolder(project, folder) {
        return Model.itemsInFolder(project, folder, "queries");
      },

      /** Puts a query in a folder: `moveToFolder` for the list of the queries. */
      moveQueryToFolder(project, queryName, folder) {
        return Model.moveToFolder(project, queryName, folder, "queries");
      },

      /* --- Pastel colours of the queries -------------------------------- */

      /** Pastel colours a query can take as background of its row of the
       *  sidebar, with the text that names each one. The project file only
       *  stores colours of this list. */
      PASTEL_COLORS: [
        { hex: "#fce4e4", label: "queries.colorRose" },
        { hex: "#fde8cd", label: "queries.colorPeach" },
        { hex: "#fbf6c9", label: "queries.colorLemon" },
        { hex: "#dcf1d4", label: "queries.colorMint" },
        { hex: "#d3ecf3", label: "queries.colorSky" },
        { hex: "#dde5fa", label: "queries.colorBlue" },
        { hex: "#e8ddf7", label: "queries.colorLilac" },
        { hex: "#e6e6e6", label: "queries.colorSmoke" },
      ],

      /** Whether a text is one of the pastel colours of the list. */
      isPastelColor(value) {
        const wanted = String(value === undefined || value === null ? "" : value).toLowerCase();
        return Model.PASTEL_COLORS.some((color) => color.hex === wanted);
      },

      /** Moves a query one place up (-1) or down (1) inside the folder it is
       *  shown in: the list follows the order of the project, so it swaps it
       *  with the query before or after it in that folder. The ends of the
       *  folder stay put and it never leaves it. */
      moveItem(project, name, step, kind) {
        const spec = Model.groupOf(kind);
        const items = project[spec.items];
        const item = items.find((candidate) => candidate.name === name);
        if (!item) {
          return { ok: false, error: I18n.t(kind === "scripts" ? "scripts.unknown" : "queries.unknown", { name: name }) };
        }
        const group = Model.itemsInFolder(project, item.folder || null, kind);
        const from = group.indexOf(item);
        const to = from + (step < 0 ? -1 : 1);
        if (from < 0 || to < 0 || to >= group.length) {
          return { ok: false, error: "" };
        }
        const at = items.indexOf(item);
        const atOther = items.indexOf(group[to]);
        items[at] = group[to];
        items[atOther] = item;
        return { ok: true, error: "" };
      },

      /** Moves a query one place up or down inside its folder. */
      moveQuery(project, name, step) {
        return Model.moveItem(project, name, step, "queries");
      },

      /** Moves a query or a script one place up or down inside its folder,
       *  among the ones of both kinds that share it. The shared order is
       *  written down the first time it changes. */
      moveObject(project, kind, name, step) {
        const objectKind = kind === "script" ? "script" : "query";
        const entries = Model.objectsInOrder(project);
        const entry = entries.find((candidate) => candidate.kind === objectKind
          && candidate.item.name === name);
        if (!entry) {
          return { ok: false, error: I18n.t(objectKind === "script" ? "scripts.unknown" : "queries.unknown", { name: name }) };
        }
        const folder = entry.item.folder || null;
        const group = entries.filter((candidate) => (candidate.item.folder || null) === folder);
        const position = group.indexOf(entry);
        const neighbour = group[position + (step < 0 ? -1 : 1)];
        if (position < 0 || !neighbour) {
          return { ok: false, error: "" };
        }
        const order = entries.map((candidate) => Model.objectKey(candidate.kind, candidate.item.name));
        const from = entries.indexOf(entry);
        const to = entries.indexOf(neighbour);
        order[from] = Model.objectKey(neighbour.kind, neighbour.item.name);
        order[to] = Model.objectKey(entry.kind, entry.item.name);
        project.objectOrder = order;
        return { ok: true, error: "" };
      },

      /** Puts a new object right after the one it was copied from, keeping the
       *  mixed order when the list already has one. */
      insertObjectOrderAfter(project, kind, afterName, newName) {
        if (!Array.isArray(project.objectOrder)) {
          return;
        }
        const afterKey = Model.objectKey(kind, afterName);
        const newKey = Model.objectKey(kind, newName);
        const index = project.objectOrder.indexOf(afterKey);
        if (index >= 0) {
          project.objectOrder.splice(index + 1, 0, newKey);
        }
      },

      /** Keeps the mixed order pointing at the new name of an object. */
      renameObjectOrder(project, kind, from, to) {
        if (!Array.isArray(project.objectOrder)) {
          return;
        }
        const oldKey = Model.objectKey(kind, from);
        const newKey = Model.objectKey(kind, to);
        project.objectOrder = project.objectOrder.map((key) => (key === oldKey ? newKey : key));
      },

      /* --- Duplicating queries and their folders ------------------------- */

      /** First name of a list that is free: the base one or base_2, base_3… */
      freeName(taken, baseName) {
        if (!taken.has(baseName)) {
          return baseName;
        }
        let suffix = 2;
        while (taken.has(`${baseName}_${suffix}`)) {
          suffix += 1;
        }
        return `${baseName}_${suffix}`;
      },

      /** Duplicates a query right after it, with a free name and the same SQL,
       *  description, folder and asserted result. */
      duplicateItem(project, name, kind) {
        const spec = Model.groupOf(kind);
        const items = project[spec.items];
        const index = items.findIndex((item) => item.name === name);
        if (index < 0) {
          return { ok: false, error: I18n.t(kind === "scripts" ? "scripts.unknown" : "queries.unknown", { name: name }) };
        }
        const copy = Utils.cloneJson(items[index]);
        copy.name = Model.freeName(new Set(items.map((item) => item.name)), name);
        items.splice(index + 1, 0, copy);
        Model.insertObjectOrderAfter(project, kind === "scripts" ? "script" : "query", name, copy.name);
        return { ok: true, item: copy };
      },

      /** Duplicates a query right after it, with a free name and the same SQL,
       *  description, folder and asserted result. */
      duplicateQuery(project, name) {
        const result = Model.duplicateItem(project, name, "queries");
        return result.ok ? { ok: true, query: result.item } : result;
      },

      /** Duplicates a folder of a kind of list with all its items. A folder
       *  takes its descendants at any depth and their items with it; the copy
       *  root stays under the same parent. The copies go right after the
       *  original subtree and take free names. */
      duplicateFolder(project, name, kind) {
        const spec = Model.groupOf(kind);
        const folders = Model.foldersOf(project, kind);
        if (!folders.includes(name)) {
          return { ok: false, error: I18n.t("folders.unknown", { name: name }) };
        }
        const parents = Model.folderParentsOf(project, kind);
        const subtree = Model.folderSubtreeOf(project, name, kind);
        const takenFolders = new Set(folders);
        const mapping = new Map();
        const newBlock = subtree.map((folder) => {
          const copy = Model.freeName(takenFolders, folder);
          takenFolders.add(copy);
          mapping.set(folder, copy);
          return copy;
        });
        const copyName = mapping.get(name);
        const at = folders.indexOf(subtree[subtree.length - 1]) + 1;
        project[spec.folders] = folders.slice(0, at).concat(newBlock, folders.slice(at));
        if (spec.parents) {
          const parentMap = { ...parents };
          const originalParent = parents[name];
          if (originalParent) {
            parentMap[copyName] = originalParent;
          } else {
            delete parentMap[copyName];
          }
          subtree.slice(1).forEach((folder) => {
            parentMap[mapping.get(folder)] = mapping.get(parents[folder]);
          });
          if (Object.keys(parentMap).length === 0) {
            delete project[spec.parents];
          } else {
            project[spec.parents] = parentMap;
          }
        }
        const copyList = (items, objectKind) => {
          const taken = new Set(items.map((item) => item.name));
          const copies = [];
          let count = 0;
          items.forEach((item) => {
            copies.push(item);
            if (!item.folder || !mapping.has(item.folder)) {
              return;
            }
            const copy = Utils.cloneJson(item);
            copy.name = Model.freeName(taken, item.name);
            taken.add(copy.name);
            copy.folder = mapping.get(item.folder);
            copies.push(copy);
            if (objectKind) {
              Model.insertObjectOrderAfter(project, objectKind, item.name, copy.name);
            }
            count += 1;
          });
          return { items: copies, count: count };
        };
        if (kind === "objects") {
          const queries = copyList(project.queries || [], "query");
          const scripts = copyList(project.scripts || [], "script");
          project.queries = queries.items;
          project.scripts = scripts.items;
          return {
            ok: true,
            folder: copyName,
            folders: newBlock.length,
            count: queries.count + scripts.count,
            queries: queries.count,
            scripts: scripts.count,
          };
        }
        const copied = copyList(project[spec.items] || []);
        project[spec.items] = copied.items;
        return { ok: true, folder: copyName, folders: newBlock.length, count: copied.count };
      },

      /** Duplicates a folder of queries with all its queries. */
      duplicateQueryFolder(project, name) {
        return Model.duplicateFolder(project, name, "queries");
      },

      /** Finds a table by name inside the project (null when it does not exist). */
      findTable(project, name) {
        return project.tables.find((table) => table.name === name) || null;
      },

      /** Script of the project with that name, or null. */
      findScript(project, name) {
        return (project.scripts || []).find((script) => script.name === name) || null;
      },

      /** Creates an empty table with the given fields. */
      createTable(name, fields) {
        return {
          name,
          description: "",
          idField: null,
          nextId: 1,
          fields: (fields || []).map((field) => Model.fieldMeta(field)),
          rows: [],
        };
      },

      /** Merges several tables into a new one. The fields are the union, in
       *  order of first appearance; a shared field keeps the definition of the
       *  first table that has it. Rows are concatenated; fields that a row does
       *  not have become null. The result has no auto-increment ID field. */
      mergeTables(name, tables) {
        const fields = [];
        const fieldNames = new Set();
        tables.forEach((table) => {
          table.fields.forEach((field) => {
            if (fieldNames.has(field.name)) {
              return;
            }
            fieldNames.add(field.name);
            fields.push(Model.fieldMeta(field));
          });
        });
        const rows = [];
        tables.forEach((table) => {
          table.rows.forEach((row) => {
            const merged = {};
            fields.forEach((field) => {
              const value = Object.hasOwn(row, field.name) ? row[field.name] : null;
              if (field.name === "__proto__") {
                Object.defineProperty(merged, field.name, {
                  value,
                  enumerable: true,
                  writable: true,
                  configurable: true,
                });
              } else {
                merged[field.name] = value;
              }
            });
            rows.push(merged);
          });
        });
        return {
          name,
          description: "",
          idField: null,
          nextId: 1,
          fields,
          rows,
        };
      },

      /** Builds a table from a query result: its columns and rows, with the
       *  type of each column inferred from its values. Repeated or empty column
       *  names are made unique and the rows are matched by position. */
      tableFromResult(name, columns, values) {
        const fieldNames = [];
        const used = new Set();
        columns.forEach((rawName, index) => {
          const base = String(rawName == null ? "" : rawName).trim() === ""
            ? `c${index + 1}`
            : String(rawName);
          let fieldName = base;
          let suffix = 2;
          while (used.has(fieldName)) {
            fieldName = `${base}_${suffix}`;
            suffix += 1;
          }
          used.add(fieldName);
          fieldNames.push(fieldName);
        });
        const rows = values.map((rowValues) => {
          const row = {};
          fieldNames.forEach((fieldName, index) => {
            const value = rowValues[index] === undefined ? null : rowValues[index];
            if (fieldName === "__proto__") {
              Object.defineProperty(row, fieldName, {
                value,
                enumerable: true,
                writable: true,
                configurable: true,
              });
            } else {
              row[fieldName] = value;
            }
          });
          return row;
        });
        const fields = fieldNames.map((fieldName) => ({
          name: fieldName,
          description: null,
          type: Model.fieldTypeFromRows(rows, fieldName),
        }));
        const table = Model.createTable(name, fields);
        table.rows = rows;
        return table;
      },

      /** Metadata of a field: name, description, type and, when it has one, the
       *  foreign key reference {table, field}. */
      fieldMeta(field) {
        const meta = {
          name: field.name,
          description: field.description === undefined ? null : field.description,
          type: field.type === undefined ? "string" : field.type,
        };
        if (field.references) {
          meta.references = { table: field.references.table, field: field.references.field };
        }
        return meta;
      },

      /** Adds a row to the table; with an auto-increment ID field it assigns it
       *  and moves the counter on, never reusing numbers. */
      addRow(table, values) {
        const source = values || {};
        const row = {};
        if (table.idField) {
          row[table.idField] = table.nextId;
          table.nextId += 1;
        }
        table.fields.forEach((field) => {
          if (field.name === table.idField) {
            return;
          }
          row[field.name] = Object.hasOwn(source, field.name) ? source[field.name] : null;
        });
        table.rows.push(row);
        return row;
      },

      /** Deletes the row at the given position. */
      deleteRow(table, index) {
        table.rows.splice(index, 1);
      },

      /** Checks that a field name is valid (not empty and not duplicated). */
      validateFieldName(table, name) {
        if (!name) {
          throw new Error(I18n.t("model.fieldNameEmpty"));
        }
        if (table.fields.some((field) => field.name === name)) {
          throw new Error(I18n.t("model.fieldExists", { fieldName: name, tableName: table.name }));
        }
      },

      /** Adds a new field; the existing rows are left with a null value. */
      addField(table, name, description) {
        Model.validateFieldName(table, name);
        table.fields.push({ name, description: description === undefined ? null : description, type: "string" });
        table.rows.forEach((row) => {
          row[name] = null;
        });
        return table.fields[table.fields.length - 1];
      },

      /** Renames a field, rewriting the keys of every row. */
      renameField(table, oldName, newName) {
        const field = table.fields.find((candidate) => candidate.name === oldName);
        if (!field) {
          throw new Error(I18n.t("model.fieldNotFound", { fieldName: oldName, tableName: table.name }));
        }
        if (newName !== oldName) {
          Model.validateFieldName(table, newName);
        }
        field.name = newName;
        if (table.idField === oldName) {
          table.idField = newName;
        }
        table.rows = table.rows.map((row) => {
          const updated = {};
          table.fields.forEach((candidate) => {
            const source = candidate.name === newName ? oldName : candidate.name;
            updated[candidate.name] = Object.hasOwn(row, source) ? row[source] : null;
          });
          return updated;
        });
      },

      /** Deletes a field and its values from every row. */
      deleteField(table, name) {
        const index = table.fields.findIndex((field) => field.name === name);
        if (index === -1) {
          throw new Error(I18n.t("model.fieldNotFound", { fieldName: name, tableName: table.name }));
        }
        table.fields.splice(index, 1);
        if (table.idField === name) {
          table.idField = null;
        }
        table.rows.forEach((row) => {
          delete row[name];
        });
      },

      /** Creates an auto-increment ID field: numbers the existing rows 1..N and
       *  puts it as the first field. It never repeats numbers. */
      createIdField(table, name) {
        if (table.idField) {
          throw new Error(I18n.t("model.tableHasIdField", { tableName: table.name, fieldName: table.idField }));
        }
        Model.validateFieldName(table, name);
        table.fields.unshift({ name, description: I18n.t("model.autoIdDescription"), type: "number" });
        table.rows = table.rows.map((row, index) => {
          const updated = { [name]: index + 1 };
          table.fields.forEach((field) => {
            if (field.name !== name) {
              updated[field.name] = Object.hasOwn(row, field.name) ? row[field.name] : null;
            }
          });
          return updated;
        });
        table.idField = name;
        table.nextId = table.rows.length + 1;
        return table;
      },

      /** Marks (or unmarks, with null) a field as the table's auto-increment ID.
       *  Recomputes the counter from the highest value in use. */
      setIdField(table, name) {
        if (name === null) {
          table.idField = null;
          return table;
        }
        const field = table.fields.find((candidate) => candidate.name === name);
        if (!field) {
          throw new Error(I18n.t("model.fieldNotFound", { fieldName: name, tableName: table.name }));
        }
        table.idField = name;
        table.nextId = computeNextId(table.rows, name);
        return table;
      },

      /** Target tables of a foreign key: the others first and, at the end, the
       *  table itself (for self-referencing relationships). */
      referenceTargets(project, table) {
        const others = project.tables.filter((candidate) => candidate !== table);
        if (!project.tables.includes(table)) {
          return others;
        }
        return others.concat([table]);
      },

      /** Field a table links to by default: its ID field or the first one. */
      defaultReferenceField(target) {
        if (!target || target.fields.length === 0) {
          return "";
        }
        return target.idField || target.fields[0].name;
      },

      /** Fields of the project whose foreign key matches `matches(references)`,
       *  with the table that defines them: [{ table, field }] (live objects, so
       *  they can be read or changed). */
      referenceFields(project, matches) {
        const found = [];
        project.tables.forEach((table) => {
          table.fields.forEach((field) => {
            if (field.references && matches(field.references)) {
              found.push({ table, field });
            }
          });
        });
        return found;
      },

      /** Fields of the project whose foreign key points to table.field. */
      fieldsReferencing(project, tableName, fieldName) {
        return Model.referenceFields(project, (ref) => ref.table === tableName && ref.field === fieldName)
          .map((item) => ({ table: item.table.name, field: item.field.name }));
      },

      /** Fields of the project whose foreign key points to any table. */
      fieldsReferencingTable(project, tableName) {
        return Model.referenceFields(project, (ref) => ref.table === tableName)
          .map((item) => ({ table: item.table.name, field: item.field.name }));
      },

      /** Readable description of a list of {table, field}. */
      describeFieldRefs(list) {
        return list.map((item) => I18n.t("misc.fieldRef", { table: item.table, field: item.field })).join(", ");
      },

      /** Aligns the foreign keys when a field of the project is renamed. */
      renameFieldReferences(project, tableName, oldField, newField) {
        const affected = Model.referenceFields(project, (ref) => ref.table === tableName && ref.field === oldField);
        affected.forEach((item) => {
          item.field.references.field = newField;
        });
        return affected.length;
      },

      /** Aligns the foreign keys when a table of the project is renamed. */
      renameTableReferences(project, oldName, newName) {
        const affected = Model.referenceFields(project, (ref) => ref.table === oldName);
        affected.forEach((item) => {
          item.field.references.table = newName;
        });
        return affected.length;
      },

      /** Removes the foreign keys that point to a field (when deleting it). */
      clearReferencesToField(project, tableName, fieldName) {
        const affected = Model.referenceFields(project, (ref) => ref.table === tableName && ref.field === fieldName);
        affected.forEach((item) => {
          delete item.field.references;
        });
        return affected.length;
      },

      /** Removes the foreign keys that point to a table (when deleting it). */
      clearReferencesToTable(project, tableName) {
        const affected = Model.referenceFields(project, (ref) => ref.table === tableName);
        affected.forEach((item) => {
          delete item.field.references;
        });
        return affected.length;
      },

      /** Returns a free table name, adding the _2, _3… suffix when needed. */
      uniqueTableName(project, baseName) {
        const exists = (name) => project.tables.some((table) => table.name === name);
        if (!exists(baseName)) {
          return baseName;
        }
        let suffix = 2;
        while (exists(`${baseName}_${suffix}`)) {
          suffix += 1;
        }
        return `${baseName}_${suffix}`;
      },

      /** Generality order of the JSON types: null < boolean < number < text. */
      TYPE_RANK: { null: 0, boolean: 1, number: 2, string: 3 },

      /** Types a field accepts (null is a value, not a type). */
      FIELD_TYPES: ["string", "number", "boolean"],

      /** Type of a field from its values: "number", "boolean" or "string". In
       *  mixed columns the most general type wins (for example number + text →
       *  "string"); with no values, "string" by default (null is a value —
       *  missing information —, not a field type). */
      fieldTypeFromRows(rows, name) {
        let best = null;
        let bestRank = 0;
        rows.forEach((row) => {
          const value = row[name];
          if (value === null || value === undefined) {
            return;
          }
          const type = typeof value;
          const rank = Model.TYPE_RANK[type] || 0;
          if (rank > bestRank) {
            best = type;
            bestRank = rank;
          }
        });
        return best === null ? "string" : best;
      },

      /** Recomputes the type of every field of the table (metadata). */
      refreshFieldTypes(table) {
        table.fields.forEach((field) => {
          field.type = Model.fieldTypeFromRows(table.rows, field.name);
        });
      },

      /** Converts a value to the declared type of the field when querying:
       *  number turns numeric texts into numbers; boolean turns «true»/«false»
       *  into booleans; string leaves the value as it is. Values that cannot be
       *  converted, and null, come back unchanged. */
      convertValue(value, type) {
        if (value === null || value === undefined) {
          return null;
        }
        if (type === "number" && typeof value === "string") {
          const numeric = Utils.numericValue(value);
          return numeric === null ? value : numeric;
        }
        if (type === "boolean" && typeof value === "string") {
          const lower = value.trim().toLowerCase();
          if (lower === "true") {
            return true;
          }
          if (lower === "false") {
            return false;
          }
        }
        return value;
      },
    };

