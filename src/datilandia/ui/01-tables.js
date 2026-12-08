/* datilandia · ui · 01-tables (index.html 19764-21906) */
"use strict";

    /* =====================================================================
       6 · TABLES UI
       Sidebar, data grid, pagination, rows, fields and metadata.
       ===================================================================== */

    /** State of the interface: active view and selections. */
    const Ui = {
      state: {
        view: "vacio",
        activeTable: null,
        activeQuery: null,
        activeScript: null,
        selectedRow: null,
        page: 0,
        pageSize: 200,
      },

      /** Memo of the sidebar tips, keyed by the query object: each entry also
       *  carries the shape of the project it was built for, so nothing that can
       *  change a tip (a field, a foreign key, another query) can go stale. */
      tipMemo: new WeakMap(),

      /** Memo of which queries read a PIVOT, keyed by the usage analysis of
       *  the project. */
      pivotTipMemo: new WeakMap(),

      /** Shape the tips were last painted for: while it does not change, the
       *  per-tip inputs do not need to be worked out again. */
      lastTipShape: null,

      /** Keywords written in the editor, comma-separated, as a normalised
       *  list: trimmed, without empty items and without repetitions (the
       *  comparison ignores case, the first spelling is kept). */
      parseKeywords(text) {
        const seen = new Set();
        const keywords = [];
        String(text == null ? "" : text).split(",").forEach((part) => {
          const keyword = part.trim();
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

      /** Keywords as they are written in the editor. */
      keywordsText(keywords) {
        return (keywords || []).join(", ");
      },

      /** Line of a tip with the keywords, or "" when there are none. */
      keywordsLine(keywords) {
        return keywords && keywords.length > 0
          ? I18n.t("ui.keywordsLine", { keywords: keywords.join(", ") })
          : "";
      },

      /** Part of a signature that depends on the keywords. */
      keywordsKey(keywords) {
        return (keywords || []).join(",");
      },

      /** Signature of the table schema: the tables with their fields, types
       *  and foreign keys. It is the part of a tip that comes from the data
       *  model (not from the queries themselves). */
      schemaShape(project) {
        return project.tables
          .map((table) => `${table.name}:${table.fields.map((field) => field.name + field.type
            + (field.references ? `>${field.references.table}.${field.references.field}` : "")).join(",")}`)
          .join("|");
      },

      /** Cheap signature of everything a tip depends on: the tables with their
       *  fields and foreign keys, and the queries with their SQL. */
      projectShape(project, schema) {
        const tables = schema === undefined ? Ui.schemaShape(project) : schema;
        const queries = project.queries
          .map((query) => `${query.name}#${query.sql}#${Ui.keywordsKey(query.keywords)}`)
          .join("~");
        const scripts = (project.scripts || [])
          .map((script) => `${script.name}#${script.code}#${Ui.keywordsKey(script.keywords)}`)
          .join("~");
        return `${tables}@${queries}@${scripts}`;
      },

      /** The three signatures a repaint asks for, worked out in one pass over
       *  the project so the queries and scripts are joined only once. */
      projectSignatures(project) {
        const schemaParts = [];
        const tableNames = [];
        (project.tables || []).forEach((table) => {
          tableNames.push(table.name);
          schemaParts.push(`${table.name}:${table.fields.map((field) => field.name + field.type
            + (field.references ? `>${field.references.table}.${field.references.field}` : "")).join(",")}`);
        });
        const queries = (project.queries || []).map((query) => `${query.name}#${query.sql}`).join("~");
        const scripts = (project.scripts || []).map((script) => `${script.name}#${script.code}`).join("~");
        // The keywords are metadata: they change a tip, but not the graph or
        // the use analysis, so those keep their own strings.
        const shapeQueries = (project.queries || [])
          .map((query) => `${query.name}#${query.sql}#${Ui.keywordsKey(query.keywords)}`)
          .join("~");
        const shapeScripts = (project.scripts || [])
          .map((script) => `${script.name}#${script.code}#${Ui.keywordsKey(script.keywords)}`)
          .join("~");
        const schema = schemaParts.join("|");
        const tables = tableNames.join("|");
        return {
          schema,
          shape: `${schema}@${shapeQueries}@${shapeScripts}`,
          graph: `${tables}@${queries}@${scripts}`,
          usage: `${queries}@${tables}`,
        };
      },

      /** Short numeric hash of a text, to compare contents without keeping
       *  them all: the tip inputs only need to detect a change. */
      hashText(text) {
        const source = String(text);
        let hash = 2166136261;
        for (let index = 0; index < source.length; index += 1) {
          hash ^= source.charCodeAt(index);
          hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
      },

      /** Signature of the inputs of each query tip. Unlike the whole project
       *  shape, it only changes when something that can change that tip
       *  changes: its own SQL or description, the table schema, the content
       *  of the queries it reads (transitively) and the names of the queries
       *  that read it. The content of the sources is combined as a hash, so a
       *  chain of views does not build a string as long as the chain. */
      tipInputs(project, graph, schema) {
        const queries = new Map((project.queries || []).map((query) => [query.name.toLowerCase(), query]));
        const scripts = new Map((project.scripts || []).map((script) => [script.name.toLowerCase(), script]));
        const memo = new Map();
        const visiting = new Set();
        const contentHash = (kind, name) => {
          const key = ProjectGraph.nodeKey(kind, name);
          if (memo.has(key)) {
            return memo.get(key);
          }
          if (visiting.has(key)) {
            return 0;
          }
          visiting.add(key);
          let own = "";
          if (kind === "query") {
            const query = queries.get(name.toLowerCase());
            own = query ? query.sql : "";
          } else if (kind === "script") {
            const script = scripts.get(name.toLowerCase());
            own = script ? script.code : "";
          }
          let hash = Ui.hashText(`${kind}\u0000${name}\u0000${own}`);
          ProjectGraph.sourcesIn(graph, kind, name).forEach((source) => {
            hash = (hash ^ Ui.hashText(`${source.kind}:${source.name}`)) >>> 0;
            hash = Math.imul(hash, 16777619) >>> 0;
            hash = (hash ^ contentHash(source.kind, source.name)) >>> 0;
            hash = Math.imul(hash, 16777619) >>> 0;
          });
          visiting.delete(key);
          memo.set(key, hash);
          return hash;
        };
        const inputs = new Map();
        (project.queries || []).forEach((query) => {
          const dependents = ProjectGraph.dependentsIn(graph, "query", query.name)
            .map((dependent) => `${dependent.kind}:${dependent.name}`)
            .join(",");
          const description = query.description || "";
          const keywords = Ui.keywordsKey(query.keywords);
          inputs.set(query.name, `${schema}\u0001${description}\u0001${keywords}\u0001${contentHash("query", query.name)}\u0001${dependents}`);
        });
        return inputs;
      },

      /** Shows one of the main views (#view-empty, table, …). */
      showView(name) {        Ui.state.view = name;
        if (name !== "query") {
          UiQueryInsert.hide();
        }
        ["vacio", "table", "query", "script", "import", "tables", "queries", "relations", "dependencies"].forEach((candidate) => {
          document.getElementById(`view-${candidate}`).hidden = candidate !== name;
        });
        if (name === "query" || name === "script") {
          UiSplit.fit(name);
        }
        UiSummary.renderIfVisible();
        UiRelations.renderIfVisible();
        UiScripts.renderIfVisible();
        UiDependencies.renderIfVisible();
        UiDataLinks.update();
        UiHistory.record();
        updateCursorPosition();
      },

      /** Repaints the sidebar and the active view. */
      renderAll() {
        Ui.renderSidebars();
        Ui.renderChrome();
        Ui.renderActiveView();
      },

      /** Repaints the three lists of the sidebar. The graph of the project is
       *  built once and shared by the three, and the signatures they need are
       *  worked out in a single pass instead of once per list. */
      renderSidebars() {
        const signatures = Ui.projectSignatures(Store.project);
        const graph = ProjectGraph.build(Store.project, signatures.graph);
        Ui.renderSidebarTables(graph);
        Ui.renderSidebarObjects(graph, signatures);
      },

      /** Repaints the parts that do not belong to the open view: the header,
       *  the dashboard and the auxiliary panels. */
      renderChrome() {
        UiTests.updateButton();
        UiProject.updateFileBar();
        UiProject.updateTestingIndicator();
        UiProject.updateDirtyIndicator();
        UiQueries.updateTestControls();
        UiDashboard.render();
        UiSummary.renderIfVisible();
        UiRelations.renderIfVisible();
        UiScripts.renderIfVisible();
        UiDependencies.renderIfVisible();
        UiDataLinks.update();
        UiHistory.render();
      },

      /** Repaints the content of the view on screen. The data grid is only
       *  repainted when the table view is the one open: repainting it from the
       *  query or script editor would walk its rows for nothing. */
      renderActiveView() {
        if (Ui.state.activeScript && !UiScripts.activeScriptOrNull()) {
          Ui.state.activeScript = null;
          if (Ui.state.view === "script") {
            Ui.showView("vacio");
          }
        }
        const table = Ui.state.activeTable ? Model.findTable(Store.project, Ui.state.activeTable) : null;
        if (!table) {
          Ui.state.activeTable = null;
          Ui.closeFields();
          if (Ui.state.view === "table") {
            Ui.showView("vacio");
          }
          return;
        }
        if (Ui.state.view === "table") {
          Ui.renderTable(table);
        }
      },

      /** Wires the events of the table view (delegation). */
      bind() {
        document.getElementById("list-tables").addEventListener("click", (event) => {
          // The folders of the tables fold, rename and delete with the generic
          // module, which binds this list as it does with the ones of the
          // queries; here only the «all tables» group is left, which folds the
          // whole list, and picking a table.
          if (event.target.closest("li.folder[data-group=\"tables\"]")) {
            Ui.toggleTablesFold();
            return;
          }
          const copy = event.target.closest("button.copy-name");
          if (copy) {
            Ui.copyTableName(copy.dataset.name);
            return;
          }
          const item = event.target.closest("li[data-name]");
          if (item) {
            Ui.selectTable(item.dataset.name);
          }
        });
        document.getElementById("table-grid").addEventListener("change", (event) => {
          if (event.target.matches("input[data-field]")) {
            Ui.commitCell(event.target);
          }
        });
        document.getElementById("table-grid").addEventListener("click", (event) => {
          const button = event.target.closest("button.btn-delete-row");
          if (button) {
            Ui.deleteRow(Number(button.dataset.index));
            return;
          }
          const row = event.target.closest("tr[data-index]");
          if (row) {
            Ui.selectRow(Number(row.dataset.index));
          }
        });
        document.getElementById("table-grid").addEventListener("focusin", (event) => {
          const row = event.target.closest("tr[data-index]");
          if (row) {
            Ui.selectRow(Number(row.dataset.index));
          }
        });
        document.getElementById("btn-add-row").addEventListener("click", () => Ui.addRow());
        document.getElementById("btn-pag-prev").addEventListener("click", () => Ui.changePage(-1));
        document.getElementById("btn-pag-next").addEventListener("click", () => Ui.changePage(1));
        document.getElementById("btn-pag-first").addEventListener("click", () => Ui.goToFirstPage());
        document.getElementById("btn-pag-last").addEventListener("click", () => Ui.goToLastPage());
        document.getElementById("btn-fields").addEventListener("click", () => Ui.openFields());
        document.getElementById("btn-close-fields").addEventListener("click", () => Ui.closeFields());
        document.getElementById("dlg-fields").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            Ui.closeFields();
          }
        });
        document.getElementById("btn-structure").addEventListener("click", () => Ui.openStructure());
        document.getElementById("btn-close-structure").addEventListener("click", () => Ui.closeStructure());
        document.getElementById("btn-copiar-structure").addEventListener("click", () => Ui.copyStructure());
        document.getElementById("btn-copiar-structure-fields").addEventListener("click", () => Ui.copyStructureFields());
        document.getElementById("dlg-structure").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            Ui.closeStructure();
          }
        });

        // Tables: create, rename and delete.
        document.getElementById("btn-new-table").addEventListener("click", () => Ui.createTable());
        document.getElementById("btn-copy-table-name").addEventListener("click", () => Ui.copyName());
        document.getElementById("btn-rename-table").addEventListener("click", () => Ui.renameTable());
        document.getElementById("btn-delete-table").addEventListener("click", () => Ui.deleteTable());
        document.getElementById("table-name").addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            Ui.renameTable();
          }
        });
        document.getElementById("table-description").addEventListener("change", () => Ui.saveTableDescription());

        // Fields and metadata.
        document.getElementById("btn-add-field").addEventListener("click", () => Ui.addField());
        document.getElementById("new-field-name").addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            Ui.addField();
          }
        });
        document.getElementById("btn-create-id").addEventListener("click", () => Ui.createIdField());
        document.getElementById("table-fields").addEventListener("change", (event) => {
          if (event.target.matches("input.field-name")) {
            Ui.commitFieldName(event.target);
          } else if (event.target.matches("input.field-description")) {
            Ui.commitFieldDescription(event.target);
          } else if (event.target.matches("select.field-type")) {
            Ui.commitFieldType(event.target);
          } else if (event.target.matches("input.field-id")) {
            Ui.toggleFieldId(event.target);
          } else if (event.target.matches("input.field-fk")) {
            Ui.toggleFieldReference(event.target);
          } else if (event.target.matches("select.field-fk-table")) {
            Ui.commitReferenceTable(event.target);
          } else if (event.target.matches("select.field-fk-field")) {
            Ui.commitReferenceField(event.target);
          }
        });
        document.getElementById("table-fields").addEventListener("click", (event) => {
          const button = event.target.closest("button.btn-delete-field");
          if (button) {
            Ui.deleteField(Number(button.dataset.fieldIndex));
          }
        });
      },

      /** Copies a name to the clipboard. When the browser does not allow it,
       *  the name field (or the name span of the sidebar) is selected so it can
       *  be copied with Ctrl+C. */
      async copyToClipboard(text, fallback, successKey, name) {
        const value = String(text == null ? "" : text);
        if (value === "") {
          return;
        }
        try {
          await navigator.clipboard.writeText(value);
          setStatus(I18n.t(successKey, { name: name }));
          return;
        } catch (err) {
          // Without clipboard permission: the name is selected for Ctrl+C.
        }
        if (fallback) {
          if (typeof fallback.select === "function") {
            fallback.focus();
            fallback.select();
          } else {
            const range = document.createRange();
            range.selectNodeContents(fallback);
            const selection = window.getSelection();
            if (selection) {
              selection.removeAllRanges();
              selection.addRange(range);
            }
          }
        }
        setStatus(I18n.t("ui.nameCopyManual"));
      },

      /** Name span of an item of a sidebar list, used as the manual fallback
       *  when the clipboard is not available. */
      sidebarNameLabel(listId, name, kind) {
        const list = document.getElementById(listId);
        const wished = kind || null;
        const item = list
          ? [...list.querySelectorAll("li[data-name]")].find(
            (candidate) => candidate.dataset.name === name
              && (wished === null || candidate.dataset.kind === wished),
          )
          : null;
        return item ? item.querySelector("span") : null;
      },

      /* --- Sidebar -------------------------------------------------------- */

      /** Mouse tip with the description and one more line below it (the text
       *  of a «title» attribute accepts line breaks). */
      joinTip(description, linea) {
        return description ? `${description}\n${linea}` : linea;
      },

      /** Line of a tip with the fields the object holds: label, count and names
       *  separated by commas (“none” when there are none). */
      fieldsTip(description, etiqueta, fields) {
        const linea = fields.length > 0
          ? `${etiqueta} (${fields.length}): ${fields.join(", ")}`
          : I18n.t("ui.fieldsTipNone", { label: etiqueta });
        return Ui.joinTip(description, linea);
      },

      /** Name of a field in a sidebar tip, with its foreign keys: the one
       *  pointing to another table («field → table.field») and the ones
       *  pointing at it, with the arrow the other way («field ← table.field»).
       *  A self-reference is not repeated backwards. */
      fieldLabel(project, table, field) {
        const marcas = [];
        if (field.references) {
          marcas.push(`→ ${field.references.table}.${field.references.field}`);
        }
        Model.fieldsReferencing(project, table.name, field.name)
          .filter((origin) => !(origin.table === table.name && origin.field === field.name))
          .forEach((origin) => marcas.push(`← ${origin.table}.${origin.field}`));
        return marcas.length > 0 ? `${field.name} ${marcas.join(" ")}` : field.name;
      },

      renderSidebarTables(graph) {
        const list = document.getElementById("list-tables");
        list.textContent = "";
        const grafo = graph === undefined ? ProjectGraph.build(Store.project) : graph;
        const withFolders = Model.foldersOf(Store.project, "tables").length > 0;
        if (withFolders) {
          UiFolders.render("tables", list, (table, folder) => Ui.tableItem(table, folder, grafo));
          return;
        }
        const fragment = document.createDocumentFragment();
        // Without folders of tables the list keeps the group it always had,
        // which folds every table at once.
        if (Store.project.tables.length > 0) {
          fragment.appendChild(Ui.tableListHeader());
        }
        Store.project.tables.forEach((table) => {
          fragment.appendChild(Ui.tableItem(table, "", grafo));
        });
        list.appendChild(fragment);
        // With no folders of tables there is nothing to fold all: the button of
        // the panel has to hide itself here too, or deleting the last folder
        // would leave it on screen doing nothing.
        UiFolders.applyCollapsed("tables");
        Ui.applyTablesFold();
      },

      /** One table of the sidebar list: its name and how many rows it has.
       *  `folder` is the folder it is shown under ("" = none). */
      tableItem(table, folder, graph) {
        const item = document.createElement("li");
        item.dataset.name = table.name;
        item.dataset.folder = folder;
        const dependents = ProjectGraph.dependentsIn(graph, "table", table.name);
        item.title = dependents.length === 0
          ? Ui.fieldsTip(
            table.description,
            I18n.t("ui.fields"),
            table.fields.map((field) => Ui.fieldLabel(Store.project, table, field)),
          )
          : Ui.joinTip(
            Ui.fieldsTip(
              table.description,
              I18n.t("ui.fields"),
              table.fields.map((field) => Ui.fieldLabel(Store.project, table, field)),
            ),
            I18n.t("ui.isSourceOfLine", { total: dependents.length, names: Ui.refList(dependents) }),
          );
        if (folder) {
          item.classList.add("folder-open");
        }
        if (table.name === Ui.state.activeTable) {
          item.classList.add("selected");
        }
        const name = document.createElement("span");
        name.textContent = table.name;
        const detail = document.createElement("span");
        detail.className = "detail";
        detail.textContent = `${table.rows.length}`;
        detail.title = I18n.t("ui.rows");
        const actions = document.createElement("span");
        actions.className = "row-actions";
        actions.appendChild(detail);
        actions.appendChild(Ui.rowButton("note-text", "copy-name", table.name, I18n.t("ui.copyNameTip", { name: table.name })));
        item.appendChild(name);
        item.appendChild(actions);
        return item;
      },

      /** Header of the table list: every table of the project hangs from it, as
       *  if they were inside a single folder, and it folds the whole list. */
      tableListHeader() {
        const count = Store.project.tables.length;
        const item = document.createElement("li");
        item.className = "folder";
        item.dataset.group = "tables";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "folder-toggle";
        item.appendChild(toggle);
        const label = document.createElement("span");
        label.className = "name";
        label.textContent = I18n.t("tables.all");
        item.appendChild(label);
        const number = document.createElement("span");
        number.className = "count";
        number.textContent = String(count);
        number.title = I18n.t("tables.count", { count: count });
        item.appendChild(number);
        return item;
      },

      /** Paints the folded state of the table list on its header and rows. */
      applyTablesFold() {
        const list = document.getElementById("list-tables");
        const header = list.querySelector("li.folder");
        if (!header) {
          return;
        }
        const folded = Model.tablesFolded(Store.project);
        const text = I18n.t(folded ? "tables.unfold" : "tables.fold");
        header.classList.toggle("folder-collapsed", folded);
        const toggle = header.querySelector("button.folder-toggle");
        toggle.replaceChildren(Ui.icon(folded ? "chevron-right" : "chevron-down"));
        toggle.title = text;
        toggle.setAttribute("aria-label", text);
        toggle.setAttribute("aria-expanded", folded ? "false" : "true");
        list.querySelectorAll("li[data-name]").forEach((item) => {
          item.hidden = folded;
        });
      },

      /** Folds the list of tables and the other way round. The state travels in
       *  the project, so the file remembers it. */
      toggleTablesFold() {
        if (Model.tablesFolded(Store.project)) {
          Model.unfoldTableList(Store.project);
        } else {
          Model.foldTableList(Store.project);
        }
        UiProject.markDirty();
        Ui.applyTablesFold();
        setStatus(I18n.t(Model.tablesFolded(Store.project) ? "tables.folded" : "tables.unfolded"));
      },

      /** Paints the unified list of queries and scripts: one header per
       *  shared folder and the queries and scripts that name it under it. */
      renderSidebarObjects(graph, signatures) {
        UiQueries.closeColor();
        // Both kinds share one list, so only one row may stay selected. When
        // the state carries both (an old place, a test), the open view wins.
        if (Ui.state.activeQuery && Ui.state.activeScript) {
          if (Ui.state.view === "script") {
            Ui.state.activeQuery = null;
          } else {
            Ui.state.activeScript = null;
          }
        }
        const list = document.getElementById("list-queries");
        list.textContent = "";
        const grafo = graph === undefined ? ProjectGraph.build(Store.project) : graph;
        const usage = SqlViews.usage(Store.project, signatures && signatures.usage);
        UiDataLinks.update(usage);
        const schema = signatures === undefined ? Ui.schemaShape(Store.project) : signatures.schema;
        const shape = signatures === undefined ? Ui.projectShape(Store.project, schema) : signatures.shape;
        const validation = SqlViews.newState();
        const tipInputs = Ui.lastTipShape === shape
          ? undefined
          : Ui.tipInputs(Store.project, grafo, schema);
        Ui.lastTipShape = shape;

        const folders = Model.foldersOf(Store.project, "objects");
        const tree = Model.foldersInDisplayOrder(Store.project, "objects");
        const counts = Model.folderCounts(Store.project, "objects");
        const totals = Model.folderTotals(Store.project, "objects");
        const groups = new Map(folders.map((name) => [name, []]));
        const none = [];
        Model.objectsInOrder(Store.project).forEach((entry) => {
          const folder = entry.item.folder || null;
          if (!folder) {
            none.push(entry);
          } else if (groups.has(folder)) {
            groups.get(folder).push(entry);
          }
        });

        const fragment = document.createDocumentFragment();
        const paint = (entries, folder, depth) => {
          entries.forEach((entry, index) => {
            const placement = { position: index, total: entries.length };
            const row = entry.kind === "query"
              ? Ui.queryItem(entry.item, usage, shape, folder, grafo, placement, validation, tipInputs)
              : Ui.scriptItem(entry.item, folder, grafo, placement);
            row.dataset.depth = String(depth);
            row.style.setProperty("--folder-depth", String(depth));
            fragment.appendChild(row);
          });
        };
        tree.forEach((node) => {
          const entries = groups.get(node.name) || [];
          const hasChildren = Model.childFoldersOf(Store.project, node.name, "objects").length > 0;
          const count = hasChildren ? (totals.get(node.name) || 0) : (counts.counts.get(node.name) || 0);
          const direct = counts.counts.get(node.name) || 0;
          fragment.appendChild(UiFolders.header("objects", node.name, count, node.depth, direct));
          paint(entries, node.name, node.depth);
        });
        if (folders.length > 0) {
          fragment.appendChild(UiFolders.header("objects", "", counts.none, 0, counts.none));
        }
        paint(none, "", 0);
        list.appendChild(fragment);
        UiFolders.applyCollapsed("objects");
      },

      /** Kept as the entry point of the queries: it repaints the unified list. */
      renderSidebarQueries(graph, signatures) {
        Ui.renderSidebarObjects(graph, signatures);
      },

      /** Kept as the entry point of the scripts: it repaints the unified list. */
      renderSidebarScripts(graph) {
        Ui.renderSidebarObjects(graph);
      },

      /** Icon of the direct-SVG set with that name (its source is the
       *  template of that name in the document), or null when there is none. */
      icon(name) {
        const template = document.querySelector(`template[data-icon="${name}"]`);
        return template ? template.content.firstElementChild.cloneNode(true) : null;
      },

      /** Button of a row of the sidebar: an icon, the query it belongs to and a
       *  tip that also names the action for whoever does not see the icon. A
       *  row without an icon (the colour swatch) keeps its empty button. */
      rowButton(icon, className, name, tip) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `panel-action ${className}`;
        const drawing = Ui.icon(icon);
        if (drawing) {
          button.appendChild(drawing);
        }
        button.dataset.name = name;
        button.title = tip;
        button.setAttribute("aria-label", tip);
        return button;
      },

      /** Position of an item inside its folder, for the cases that build an
       *  item outside a grouped repaint. The lists paint with the position
       *  already worked out, so they do not filter the whole list per item. */
      groupOfItem(item, folder, kind) {
        const group = Model.itemsInFolder(Store.project, folder || null, kind);
        return { position: group.indexOf(item), total: group.length };
      },

      /** One query of the sidebar list: its name, its test mark and its view
       *  mark. `folder` is the folder it is shown under ("" = none). */
      queryItem(query, usage, shape, folder, graph, placement, validation, tipInputs) {
        const item = document.createElement("li");
        item.dataset.name = query.name;
        item.dataset.folder = folder;
        item.dataset.kind = "query";
        item.title = Ui.queryTip(query, usage, shape, graph, validation, tipInputs);
        if (folder) {
          item.classList.add("folder-open");
        }
        if (query.name === Ui.state.activeQuery) {
          item.classList.add("selected");
        }
        const name = document.createElement("span");
        name.className = "name";
        const kindIcon = document.createElement("span");
        kindIcon.className = "kind-icon";
        kindIcon.setAttribute("aria-hidden", "true");
        kindIcon.appendChild(Ui.icon("query"));
        name.appendChild(kindIcon);
        name.append(query.name);
        item.appendChild(name);
        const marcas = document.createElement("span");
        marcas.className = "marcas";
        const mark = document.createElement("span");
        mark.className = query.assert ? "detail mark-test mode-test" : "detail mark-test";
        mark.textContent = query.assert ? "test" : I18n.t("ui.noTest");
        mark.title = query.assert
          ? I18n.t("ui.testLabel", { assertion: UiSummary.assertText(query) })
          : I18n.t("ui.noAssertedResult");
        marcas.appendChild(mark);
        const lectores = ProjectGraph.dependentsIn(graph, "query", query.name);
        if (lectores.length > 0) {
          const view = document.createElement("span");
          view.className = "detail mark-view";
          view.textContent = I18n.t("ui.viewMark", { count: lectores.length });
          view.title = I18n.t("ui.isSourceOfLine", { total: lectores.length, names: Ui.refList(lectores) });
          marcas.appendChild(view);
        }
        const actions = document.createElement("span");
        actions.className = "row-actions";
        actions.appendChild(marcas);
        const starred = Boolean(query.starred);
        const star = Ui.rowButton(starred ? "star-filled" : "star", "star-query", query.name, I18n.t(starred ? "queries.unstarTip" : "queries.starTip", { name: query.name }));
        star.classList.toggle("starred", starred);
        star.setAttribute("aria-pressed", starred ? "true" : "false");
        actions.appendChild(star);
        if (starred) {
          item.classList.add("is-starred");
        }
        // The order inside the folder is the order of the project: an arrow is
        // left out when the query is already at the end it leads to. The
        // position arrives with the item, worked out in the same pass that
        // groups the list: filtering the whole list once per query was
        // quadratic.
        const group = placement || Ui.groupOfItem(query, folder, "objects");
        const up = Ui.rowButton("chevron-up", "move-query", query.name, I18n.t("queries.moveUpTip", { name: query.name }));
        up.dataset.step = "-1";
        up.disabled = group.position <= 0;
        actions.appendChild(up);
        const down = Ui.rowButton("chevron-down", "move-query", query.name, I18n.t("queries.moveDownTip", { name: query.name }));
        down.dataset.step = "1";
        down.disabled = group.position < 0 || group.position >= group.total - 1;
        actions.appendChild(down);
        actions.appendChild(Ui.rowButton("note-text", "copy-name", query.name, I18n.t("ui.copyNameTip", { name: query.name })));
        actions.appendChild(Ui.rowButton("copy", "duplicate-query", query.name, I18n.t("queries.duplicateTip", { name: query.name })));
        const color = Ui.rowButton(null, "color-query", query.name, I18n.t("queries.colorTip", { name: query.name }));
        color.style.background = query.color || "transparent";
        color.setAttribute("aria-haspopup", "dialog");
        actions.appendChild(color);
        actions.appendChild(Ui.rowButton("trash", "delete-query", query.name, I18n.t("queries.deleteTip", { name: query.name })));
        item.appendChild(actions);
        if (query.color) {
          item.style.setProperty("--row-color", query.color);
          item.classList.add("has-color");
        }
        return item;
      },

      /** One script of the sidebar list: its name, its test mark and the same
       *  actions as a query (move, duplicate, colour and delete). */
      scriptItem(script, folder, graph, placement) {
        const item = document.createElement("li");
        item.dataset.name = script.name;
        item.dataset.folder = folder;
        item.dataset.kind = "script";
        item.title = Ui.scriptTip(script, graph);
        if (folder) {
          item.classList.add("folder-open");
        }
        if (script.name === Ui.state.activeScript) {
          item.classList.add("selected");
        }
        const name = document.createElement("span");
        name.className = "name";
        const kindIcon = document.createElement("span");
        kindIcon.className = "kind-icon";
        kindIcon.setAttribute("aria-hidden", "true");
        kindIcon.appendChild(Ui.icon("script"));
        name.appendChild(kindIcon);
        name.append(script.name);
        item.appendChild(name);
        const marcas = document.createElement("span");
        marcas.className = "marcas";
        const mark = document.createElement("span");
        mark.className = script.assert ? "detail mark-test mode-test" : "detail mark-test";
        mark.textContent = script.assert ? "test" : I18n.t("ui.noTest");
        mark.title = script.assert
          ? I18n.t("ui.testLabel", { assertion: UiSummary.assertText(script) })
          : I18n.t("ui.noAssertedResult");
        marcas.appendChild(mark);
        const lectores = ProjectGraph.dependentsIn(graph, "script", script.name);
        if (lectores.length > 0) {
          const view = document.createElement("span");
          view.className = "detail mark-view";
          view.textContent = I18n.t("ui.viewMark", { count: lectores.length });
          view.title = I18n.t("ui.isSourceOfLine", { total: lectores.length, names: Ui.refList(lectores) });
          marcas.appendChild(view);
        }
        const actions = document.createElement("span");
        actions.className = "row-actions";
        actions.appendChild(marcas);
        const starred = Boolean(script.starred);
        const star = Ui.rowButton(starred ? "star-filled" : "star", "star-query", script.name, I18n.t(starred ? "scripts.unstarTip" : "scripts.starTip", { name: script.name }));
        star.classList.toggle("starred", starred);
        star.setAttribute("aria-pressed", starred ? "true" : "false");
        actions.appendChild(star);
        if (starred) {
          item.classList.add("is-starred");
        }
        const group = placement || Ui.groupOfItem(script, folder, "objects");
        const up = Ui.rowButton("chevron-up", "move-query", script.name, I18n.t("scripts.moveUpTip", { name: script.name }));
        up.dataset.step = "-1";
        up.disabled = group.position <= 0;
        actions.appendChild(up);
        const down = Ui.rowButton("chevron-down", "move-query", script.name, I18n.t("scripts.moveDownTip", { name: script.name }));
        down.dataset.step = "1";
        down.disabled = group.position < 0 || group.position >= group.total - 1;
        actions.appendChild(down);
        actions.appendChild(Ui.rowButton("note-text", "copy-name", script.name, I18n.t("ui.copyNameTip", { name: script.name })));
        actions.appendChild(Ui.rowButton("copy", "duplicate-query", script.name, I18n.t("scripts.duplicateTip", { name: script.name })));
        const color = Ui.rowButton(null, "color-query", script.name, I18n.t("scripts.colorTip", { name: script.name }));
        color.style.background = script.color || "transparent";
        color.setAttribute("aria-haspopup", "dialog");
        actions.appendChild(color);
        actions.appendChild(Ui.rowButton("trash", "delete-query", script.name, I18n.t("scripts.deleteTip", { name: script.name })));
        item.appendChild(actions);
        if (script.color) {
          item.style.setProperty("--row-color", script.color);
          item.classList.add("has-color");
        }
        return item;
      },

      /** List of dependencies for a tip or a message, with the kind of each
       *  one and a limit of five names. */
      refList(refs, max) {
        const limite = max === undefined ? 5 : max;
        const visibles = refs.slice(0, limite).map((ref) => ProjectGraph.describeRef(ref)).join(", ");
        return refs.length > limite
          ? I18n.t("sqlRename.andMore", { visibles: visibles, remaining: refs.length - limite })
          : visibles;
      },

      /** Set of queries that read a PIVOT, directly or through other queries.
       *  It is worked out once per usage analysis, walking the reverse edges
       *  from every PIVOT. `usage` already follows the FROM/JOIN and the
       *  parameter sources. */
      pivotReaders(usage) {
        let readers = Ui.pivotTipMemo.get(usage);
        if (readers) {
          return readers;
        }
        readers = new Set();
        const reverse = new Map();
        (usage && usage.lee ? usage.lee : new Map()).forEach((targets, name) => {
          targets.forEach((target) => {
            if (!reverse.has(target)) {
              reverse.set(target, []);
            }
            reverse.get(target).push(name);
          });
        });
        const pending = (Store.project.queries || [])
          .filter((query) => PivotEngine.isPivot(query.sql))
          .map((query) => query.name);
        while (pending.length > 0) {
          const target = pending.pop();
          (reverse.get(target) || []).forEach((reader) => {
            if (!readers.has(reader)) {
              readers.add(reader);
              pending.push(reader);
            }
          });
        }
        Ui.pivotTipMemo.set(usage, readers);
        return readers;
      },

      /** Does a query read a PIVOT, directly or through another query? */
      readsPivot(usage, name) {
        return usage ? Ui.pivotReaders(usage).has(String(name)) : false;
      },

      /** Tip of a sidebar query: its description, the columns the SELECT
       *  returns (when the query cannot be parsed, the reason instead of the
       *  columns), its data sources and the objects that read it. A PIVOT
       *  only shows its row fields: the columns depend on the data and are
       *  read on demand (Insert) or when the query runs, never to paint the
       *  sidebar. The same rule applies to a query that reads a PIVOT. */
      queryTip(query, usage, shape, graph, validation, tipInputs) {
        // The tip validates the SQL of the query, and the sidebar rebuilds every
        // tip on every repaint. Two checks keep that from happening: the whole
        // project shape (cheap) and, when it changed, the inputs of this tip
        // (its own SQL, the schema, the queries it reads and who reads it).
        const signature = shape === undefined ? Ui.projectShape(Store.project) : shape;
        const input = tipInputs === undefined ? undefined : tipInputs.get(query.name);
        const cached = Ui.tipMemo.get(query);
        if (cached && cached.signature === signature) {
          return cached.text;
        }
        if (cached && input !== undefined && cached.input === input) {
          // Something else changed, not what this tip shows: keep the text and
          // only refresh the global gate.
          cached.signature = signature;
          return cached.text;
        }
        const graphNow = graph === undefined ? ProjectGraph.build(Store.project) : graph;
        const uso = usage === undefined ? SqlViews.usage(Store.project) : usage;
        const pivot = PivotEngine.isPivot(query.sql);
        const readsPivot = !pivot && Ui.readsPivot(uso, query.name);
        const columns = readsPivot
          ? null
          : (pivot
            ? PivotEngine.staticColumns(query.sql)
            : SqlEngine.columnsSafe(query.sql, Store.project, validation));
        const lineas = [];
        if (readsPivot) {
          lineas.push(Ui.joinTip(query.description, I18n.t("ui.resultFieldsReadsPivot")));
        } else if (columns.ok) {
          lineas.push(pivot
            ? Ui.fieldsTip(query.description, I18n.t("ui.resultFieldsPivot"), columns.columns)
            : Ui.fieldsTip(query.description, I18n.t("ui.resultFields"), columns.columns));
          if (pivot) {
            lineas.push(I18n.t("ui.resultFieldsPivotHint"));
          }
        } else {
          lineas.push(Ui.joinTip(query.description, I18n.t("ui.resultFieldsError", { message: columns.error.message })));
        }
        const keywords = Ui.keywordsLine(query.keywords);
        if (keywords) {
          lineas.push(keywords);
        }
        const sources = ProjectGraph.sourcesIn(graphNow, "query", query.name);
        if (sources.length > 0) {
          lineas.push(I18n.t("ui.dataSourcesLine", { total: sources.length, names: Ui.refList(sources) }));
        }
        const dependents = ProjectGraph.dependentsIn(graphNow, "query", query.name);
        if (dependents.length > 0) {
          lineas.push(I18n.t("ui.isSourceOfLine", { total: dependents.length, names: Ui.refList(dependents) }));
        }
        const text = lineas.join("\n");
        Ui.tipMemo.set(query, { signature, input, text });
        return text;
      },

      /** Tip of a sidebar script: its description, its data sources and the
       *  objects that read it. */
      scriptTip(script, graph) {
        const lineas = [];
        if (script.description) {
          lineas.push(script.description);
        }
        const keywords = Ui.keywordsLine(script.keywords);
        if (keywords) {
          lineas.push(keywords);
        }
        const graphNow = graph === undefined ? ProjectGraph.build(Store.project) : graph;
        const sources = ProjectGraph.sourcesIn(graphNow, "script", script.name);
        if (sources.length > 0) {
          lineas.push(I18n.t("ui.dataSourcesLine", { total: sources.length, names: Ui.refList(sources) }));
        }
        const dependents = ProjectGraph.dependentsIn(graphNow, "script", script.name);
        if (dependents.length > 0) {
          lineas.push(I18n.t("ui.isSourceOfLine", { total: dependents.length, names: Ui.refList(dependents) }));
        }
        return lineas.join("\n");
      },

      /* --- Selected table ------------------------------------------------ */

      selectTable(name) {
        const table = Model.findTable(Store.project, name);
        if (!table) {
          return;
        }
        Ui.closeFields();
        Ui.state.activeTable = name;
        Ui.state.selectedRow = null;
        Ui.state.page = 0;
        // The table is the view that is being opened: it is set before the
        // repaint so only that view's content is painted.
        Ui.state.view = "table";
        Ui.renderAll();
        UiFolders.reveal("tables", name);
        Ui.showView("table");
        setStatus(I18n.t("ui.tableSummaryTip", { name: name, rowCount: table.rows.length, fieldCount: table.fields.length }));
      },

      renderTable(table) {
        document.getElementById("table-name").value = table.name;
        document.getElementById("table-description").value = table.description || "";
        UiFolders.fillEditorOptions("tables");
        Ui.renderGrid(table);
        Ui.renderFields(table);
      },

      /* --- Data grid ------------------------------------------------------ */

      /** Width in characters a column needs to show all its content (at least
       *  6). Only the rows that are about to be painted are measured: the grid
       *  is paginated, so walking the whole table would make every repaint as
       *  slow as its number of rows. When the columns add up to more than the
       *  width available, the grid box shows a horizontal scrollbar. */
      columnWidth(table, field, start, end) {
        let width = field.name.length;
        const from = start === undefined ? 0 : start;
        const to = end === undefined ? table.rows.length : Math.min(end, table.rows.length);
        for (let index = from; index < to; index += 1) {
          const text = Utils.formatValue(table.rows[index][field.name]);
          if (text.length > width) {
            width = text.length;
          }
        }
        return Math.max(width + 1, 6);
      },

      renderGrid(table) {
        const grid = document.getElementById("table-grid");
        grid.textContent = "";
        const entrantes = Ui.incomingReferences(table);
        const relatedIndexes = Ui.relatedRowIndexes(table);
        const originCounts = Ui.originCounts(entrantes);
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        const corner = document.createElement("th");
        corner.textContent = "#";
        headRow.appendChild(corner);
        table.fields.forEach((field) => {
          const th = document.createElement("th");
          th.textContent = field.name;
          if (field.description) {
            th.title = field.description;
          }
          if (field.name === table.idField) {
            th.title = I18n.t("model.autoIdDescription");
          }
          if (field.references) {
            const link = I18n.t("ui.foreignKeyLink", { fieldName: field.name, tableName: field.references.table, targetField: field.references.field });
            th.title = field.description ? `${link} — ${field.description}` : link;
          }
          headRow.appendChild(th);
        });
        // One column per foreign key of another table pointing at this one:
        // how many rows of the other table bring each row of this one.
        entrantes.forEach((ref) => {
          const th = document.createElement("th");
          th.className = "col-origins";
          th.textContent = `← ${ref.origin.name}.${ref.field}`;
          th.title = I18n.t("ui.incomingRefsHeader", { sourceTable: ref.origin.name, tableName: table.name, field: ref.field, targetField: ref.fieldTarget });
          headRow.appendChild(th);
        });
        const actions = document.createElement("th");
        actions.textContent = "⋯";
        headRow.appendChild(actions);
        head.appendChild(headRow);
        grid.appendChild(head);

        const body = document.createElement("tbody");
        if (table.rows.length === 0) {
          const row = document.createElement("tr");
          const cell = document.createElement("td");
          cell.colSpan = table.fields.length + 2 + entrantes.length;
          cell.className = "muted";
          cell.textContent = I18n.t("ui.tableNoRows");
          row.appendChild(cell);
          body.appendChild(row);
        }
        const start = Ui.state.page * Ui.state.pageSize;
        const end = Math.min(start + Ui.state.pageSize, table.rows.length);
        const widths = new Map(table.fields.map(
          (field) => [field.name, Ui.columnWidth(table, field, start, end)],
        ));
        for (let index = start; index < end; index += 1) {
          body.appendChild(Ui.buildRow(table, index, widths, entrantes, relatedIndexes, originCounts));
        }
        grid.appendChild(body);
        Ui.renderPagination(table);
      },

      buildRow(table, index, widths, entrantes, relatedIndexes, originCounts) {
        const row = table.rows[index];
        const tr = document.createElement("tr");
        tr.dataset.index = String(index);
        if (Ui.state.selectedRow === index) {
          tr.classList.add("row-selected");
        }

        const numberCell = document.createElement("td");
        numberCell.className = "count";
        numberCell.textContent = String(index + 1);
        numberCell.title = I18n.t("ui.rowOfTotal", { number: index + 1, total: table.rows.length });
        tr.appendChild(numberCell);

        table.fields.forEach((field) => {
          const td = document.createElement("td");
          const input = document.createElement("input");
          input.type = "text";
          input.size = widths.get(field.name) || 20;
          input.dataset.index = String(index);
          input.dataset.field = field.name;
          if (field.name === table.idField) {
            input.readOnly = true;
            input.title = I18n.t("ui.autoIdNotEditable");
          }
          if (field.description) {
            input.title = field.description;
          }
          let related = null;
          if (field.references) {
            const index = relatedIndexes && relatedIndexes.get(field.name);
            related = Ui.relatedRowIn(index, field, row[field.name]);
            input.title = Ui.referenceTip(field, row[field.name], field.description, related);
          }
          Ui.fillInput(input, row[field.name]);
          td.appendChild(input);
          if (field.references && related) {
            td.appendChild(Ui.buildReferenceLink(table, field, row[field.name]));
          }
          tr.appendChild(td);
        });

        // One cell per foreign key pointing at this table: the number of rows
        // of the other table that bring it, and that same number is the link
        // to the query that lists them.
        entrantes.forEach((ref) => {
          const td = document.createElement("td");
          td.className = "cell-origins";
          const value = row[ref.fieldTarget];
          const counts = originCounts && originCounts.get(ref);
          const howMany = value === null || value === undefined
            ? 0
            : (counts ? (counts.get(Ui.referenceKey(value, ref.type)) || 0) : Ui.countOrigins(ref, value));
          if (howMany === 0) {
            const number = document.createElement("span");
            number.className = "count-origins";
            number.textContent = "0";
            number.title = I18n.t("ui.noRowsPointHere", { sourceTable: ref.origin.name, field: ref.field });
            td.appendChild(number);
          } else {
            const link = document.createElement("button");
            link.type = "button";
            link.className = "link-origins";
            link.textContent = String(howMany);
            link.title = I18n.t("ui.rowsPointHere", { rowsText: Utils.rowsText(howMany), sourceTable: ref.origin.name, field: ref.field, value: Utils.formatValue(value) });
            link.addEventListener("click", (event) => {
              // So the click does not count as a row selection as well.
              event.stopPropagation();
              Ui.explainRelated(ref, value);
            });
            td.appendChild(link);
          }
          tr.appendChild(td);
        });

        const actionsCell = document.createElement("td");
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn-delete-row with-icon";
        remove.appendChild(Ui.icon("trash"));
        remove.dataset.index = String(index);
        remove.title = I18n.t("ui.deleteRowNumber", { number: index + 1 });
        actionsCell.appendChild(remove);
        tr.appendChild(actionsCell);
        return tr;
      },

      /* --- Relationships of the active table ----------------------------- */

      /** Foreign keys of the project that point to this table, each with its
       *  source table, its field and the target field it points to. */
      incomingReferences(table) {
        const refs = [];
        Store.project.tables.forEach((origin) => {
          origin.fields.forEach((field) => {
            if (field.references && field.references.table === table.name) {
              refs.push({
                origin,
                target: table,
                field: field.name,
                type: field.type,
                fieldTarget: field.references.field,
              });
            }
          });
        });
        return refs;
      },

      /** Do two values count as the same for a foreign key? number fields
       *  compare as numbers even when the datum is stored as text. */
      sameValue(uno, otro, type) {
        if (uno === otro) {
          return true;
        }
        if (uno === null || uno === undefined || otro === null || otro === undefined) {
          return false;
        }
        if (type === "number") {
          const izquierda = Utils.numericValue(uno);
          const derecha = Utils.numericValue(otro);
          return izquierda !== null && derecha !== null && izquierda === derecha;
        }
        return false;
      },

      /** Key that groups the values `sameValue` treats as equal. It lets the
       *  grid index a table by a foreign key instead of scanning it once per
       *  cell: a number field groups text and number forms of the same value,
       *  and the rest compares the raw value, exactly as `sameValue` does. */
      referenceKey(value, type) {
        if (type === "number") {
          const number = Utils.numericValue(value);
          if (number !== null) {
            return `n:${number}`;
          }
        }
        return `r:${typeof value}:${String(value)}`;
      },

      /** Index of each foreign key of the table: a map from the value of the
       *  target field to the first target row that brings it. The grid builds
       *  it once and reads every painted cell from it, instead of walking the
       *  target table per cell. */
      relatedRowIndexes(table) {
        const indexes = new Map();
        table.fields.forEach((field) => {
          if (!field.references) {
            return;
          }
          const target = Model.findTable(Store.project, field.references.table);
          if (!target) {
            return;
          }
          const byValue = new Map();
          target.rows.forEach((row) => {
            const value = row[field.references.field];
            if (value === null || value === undefined) {
              return;
            }
            const key = Ui.referenceKey(value, field.type);
            if (!byValue.has(key)) {
              byValue.set(key, row);
            }
          });
          indexes.set(field.name, byValue);
        });
        return indexes;
      },

      /** Related row of a foreign key value, read from its index (null when
       *  there is no index, the value is empty or nothing matches). */
      relatedRowIn(index, field, value) {
        if (!index || value === null || value === undefined) {
          return null;
        }
        return index.get(Ui.referenceKey(value, field.type)) || null;
      },

      /** How many rows of each source table bring each value of its foreign
       *  key, keyed by the incoming reference. The grid counts its cells from
       *  this map instead of filtering the source table per cell. */
      originCounts(entrantes) {
        const indexes = new Map();
        entrantes.forEach((ref) => {
          const counts = new Map();
          ref.origin.rows.forEach((row) => {
            const value = row[ref.field];
            if (value === null || value === undefined) {
              return;
            }
            const key = Ui.referenceKey(value, ref.type);
            counts.set(key, (counts.get(key) || 0) + 1);
          });
          indexes.set(ref, counts);
        });
        return indexes;
      },

      /** Rows of the source table that bring a value of the target. */
      countOrigins(ref, value) {
        if (value === null || value === undefined) {
          return 0;
        }
        return ref.origin.rows.filter((row) => Ui.sameValue(row[ref.field], value, ref.type)).length;
      },

      /** Value as a SQL literal: numbers without quotes, booleans as TRUE/FALSE
       *  and the rest in single quotes (the ones inside, doubled). In a number
       *  field, a number stored as text is written without quotes, which is
       *  how the engine compares it. */
      sqlLiteral(value, type) {
        if (typeof value === "number") {
          return String(value);
        }
        if (typeof value === "boolean") {
          return value ? "TRUE" : "FALSE";
        }
        const text = String(value);
        if (type === "number" && /^-?\d+(\.\d+)?$/.test(text.trim())) {
          return text.trim();
        }
        return `'${text.replace(/'/g, "''")}'`;
      },

      /** Row of the target table that a foreign key value points to. */
      relatedRow(field, value) {
        const target = Model.findTable(Store.project, field.references.table);
        if (!target || value === null || value === undefined) {
          return null;
        }
        return target.rows.find((row) => Ui.sameValue(row[field.references.field], value, field.type)) || null;
      },

      /** «↗» link of a cell with a foreign key: it opens the query with the
       *  related row of the other table. */
      buildReferenceLink(table, field, value) {
        const ir = document.createElement("button");
        ir.type = "button";
        ir.className = "link-relation";
        ir.textContent = "↗";
        ir.title = I18n.t("ui.relatedRecordTip", { tableName: field.references.table });
        ir.addEventListener("click", (event) => {
          // So the click does not count as a row selection as well.
          event.stopPropagation();
          Ui.explainReference(table, field, value);
        });
        return ir;
      },

      /** Tip of a cell with a foreign key: which table and field it points to
       *  and which is the related row (or why there is none). */
      referenceTip(field, value, description, relatedRow) {
        const target = Model.findTable(Store.project, field.references.table);
        const fieldTarget = field.references.field;
        const partes = [I18n.t("ui.foreignKeyQuoted", { fieldName: field.name, tableName: field.references.table, targetField: fieldTarget })];
        if (!target) {
          partes.push(I18n.t("ui.tableNoLongerInProject", { tableName: field.references.table }));
        } else if (value === null || value === undefined) {
          partes.push(I18n.t("ui.rowHasNoValue", { tableName: target.name }));
        } else {
          // The grid already knows the related row (from its index): it is
          // reused instead of scanning the target table again per cell.
          const relacionada = relatedRow === undefined ? Ui.relatedRow(field, value) : relatedRow;
          if (relacionada) {
            const fields = target.fields
              .map((targetField) => `${targetField.name} = ${Utils.formatValue(relacionada[targetField.name])}`)
              .join(" · ");
            partes.push(I18n.t("ui.relatedRow", { tableName: target.name, fields: fields }));
          } else {
            partes.push(I18n.t("ui.noRowWithValue", { tableName: target.name, field: fieldTarget, value: Utils.formatValue(value) }));
          }
        }
        if (description) {
          partes.push(description);
        }
        return partes.join("\n");
      },

      /** Generates (or reuses) the query with the rows of the source table that
       *  point to a given row of this table, opens it and runs it. */
      explainRelated(ref, value) {
        const howMany = Ui.countOrigins(ref, value);
        const rows = Utils.rowsText(howMany);
        const valueText = Utils.formatValue(value);
        const name = I18n.t("ui.incomingRefsQueryName", { sourceTable: ref.origin.name, targetTable: ref.target.name, field: ref.fieldTarget, value: valueText });
        const description = I18n.t("ui.incomingRefsQueryDescription", { rowsText: rows, sourceTable: ref.origin.name, targetTable: ref.target.name, field: ref.fieldTarget, value: valueText, fkField: ref.field, fkTargetField: ref.fieldTarget });
        const sql = `SELECT o.* FROM ${Utils.sqlIdentifier(ref.origin.name)} AS o WHERE o.${Utils.sqlIdentifier(ref.field)} = ${Ui.sqlLiteral(value, ref.type)}`;
        UiQueries.openGenerated(name, description, sql);
        setStatus(I18n.t("ui.incomingRefsQueryCreated", { name: name, rowsText: rows }));
      },

      /** Generates (or reuses) the query with the related row a foreign key cell
       *  points to, opens it and runs it. */
      explainReference(table, field, value) {
        const target = Model.findTable(Store.project, field.references.table);
        if (!target) {
          return;
        }
        const fieldTarget = field.references.field;
        const valueText = Utils.formatValue(value);
        const name = I18n.t("ui.relatedRowQueryName", { tableName: table.name, targetTable: target.name, targetTableName: target.name, field: fieldTarget, value: valueText });
        const description = I18n.t("ui.relatedRowQueryDescription", { targetTable: target.name, field: fieldTarget, value: valueText, fieldName: field.name, tableName: table.name });
        const sql = `SELECT d.* FROM ${Utils.sqlIdentifier(target.name)} AS d WHERE d.${Utils.sqlIdentifier(fieldTarget)} = ${Ui.sqlLiteral(value, field.type)}`;
        UiQueries.openGenerated(name, description, sql);
        setStatus(I18n.t("ui.relatedRowQueryCreated", { name: name }));
      },

      /** Fills the input of a cell and its null or empty tip. */
      fillInput(input, value) {
        input.value = value === null ? "" : String(value);
        if (value === null) {
          input.placeholder = "(null)";
        } else if (value === "") {
          input.placeholder = I18n.t("ui.emptyPlaceholder");
        } else {
          input.placeholder = "";
        }
      },

      renderPagination(table) {
        const info = Utils.pageInfo(table.rows.length, Ui.state.page, Ui.state.pageSize);
        Ui.state.page = info.page;
        document.getElementById("pag-info").textContent = info.text;
        document.getElementById("btn-pag-first").disabled = info.page === 0;
        document.getElementById("btn-pag-prev").disabled = info.page === 0;
        document.getElementById("btn-pag-next").disabled = info.page >= info.pages - 1;
        document.getElementById("btn-pag-last").disabled = info.page >= info.pages - 1;
        document.getElementById("table-count").textContent = I18n.t("ui.tableCounter", { rowCount: table.rows.length, fieldCount: table.fields.length });
      },

      changePage(delta) {
        Ui.goToPage(Ui.state.page + delta);
      },

      /** Jumps to the first page of the active table. */
      goToFirstPage() {
        Ui.goToPage(0);
      },

      /** Jumps to the last page of the active table. */
      goToLastPage() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const info = Utils.pageInfo(table.rows.length, 0, Ui.state.pageSize);
        Ui.goToPage(info.pages - 1);
      },

      /** Shows the given page of the active table (it is clamped to the range). */
      goToPage(page) {
        Ui.state.page = page;
        Ui.renderAll();
        Ui.showView("table");
      },

      /** Marks the given row as selected (grey) so it can be edited. */
      selectRow(index) {
        if (Ui.state.selectedRow === index) {
          return;
        }
        Ui.state.selectedRow = index;
        document.querySelectorAll("#table-grid tbody tr.row-selected").forEach((row) => row.classList.remove("row-selected"));
        const row = document.querySelector(`#table-grid tbody tr[data-index="${index}"]`);
        if (row) {
          row.classList.add("row-selected");
        }
      },

      /** Opens the page of that row, selects it and leaves the focus on the cell
       *  of the given field (used by the search window). */
      goToCell(index, field) {
        const table = Ui.activeTableOrNull();
        const row = table ? table.rows[index] : null;
        if (!row) {
          return;
        }
        Ui.state.page = Math.floor(index / Ui.state.pageSize);
        Ui.state.selectedRow = index;
        Ui.renderAll();
        Ui.showView("table");
        const inputs = document.querySelectorAll(`#table-grid tbody tr[data-index="${index}"] input[data-field]`);
        const input = [...inputs].find((candidate) => candidate.dataset.field === field);
        if (input) {
          input.scrollIntoView({ block: "nearest" });
          input.focus();
          input.select();
        }
        setStatus(I18n.t("ui.rowFieldSelected", { number: index + 1, field: field, tableName: table.name }));
      },

      /* --- Rows: insert, edit and delete ---------------------------------- */

      /** Commits an edited cell: it infers the type and stores the value. */
      commitCell(input) {
        const table = Ui.state.activeTable ? Model.findTable(Store.project, Ui.state.activeTable) : null;
        if (!table) {
          return;
        }
        const index = Number(input.dataset.index);
        const field = input.dataset.field;
        const row = table.rows[index];
        if (!row || field === table.idField) {
          return;
        }
        const parsed = Utils.inferValue(input.value.trim());
        if (row[field] !== parsed) {
          row[field] = parsed;
          UiProject.markDirty();
          setStatus(I18n.t("ui.rowFieldValueSet", { number: index + 1, field: field, value: Utils.formatValue(parsed) }));
        }
        Ui.fillInput(input, parsed);
      },

      addRow() {
        const table = Ui.state.activeTable ? Model.findTable(Store.project, Ui.state.activeTable) : null;
        if (!table) {
          return;
        }
        Model.addRow(table);
        UiProject.markDirty();
        Ui.state.page = Math.floor(Math.max(table.rows.length - 1, 0) / Ui.state.pageSize);
        Ui.renderAll();
        Ui.showView("table");
        setStatus(I18n.t("ui.rowAdded", { tableName: table.name, total: table.rows.length }));
      },

      async deleteRow(index) {
        const table = Ui.state.activeTable ? Model.findTable(Store.project, Ui.state.activeTable) : null;
        if (!table || !table.rows[index]) {
          return;
        }
        const row = table.rows[index];
        const idInfo = table.idField && row[table.idField] !== null ? ` (${table.idField} ${row[table.idField]})` : "";
        if (!(await Dialogs.confirm(I18n.t("ui.confirmDeleteRow", { number: index + 1, idInfo: idInfo, tableName: table.name })))) {
          return;
        }
        Model.deleteRow(table, index);
        UiProject.markDirty();
        Ui.state.selectedRow = null;
        Ui.renderAll();
        Ui.showView("table");
        setStatus(I18n.t("ui.rowDeleted", { tableName: table.name, remaining: table.rows.length }));
      },

      /* --- Tables: create, rename, delete and describe ------------------- */

      activeTableOrNull() {
        return Ui.state.activeTable ? Model.findTable(Store.project, Ui.state.activeTable) : null;
      },

      /** Copies the name of the open table to the clipboard. */
      copyName() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        Ui.copyToClipboard(table.name, document.getElementById("table-name"), "ui.tableNameCopied", table.name);
      },

      /** Copies the name of a table from its row of the sidebar. */
      copyTableName(name) {
        const table = Model.findTable(Store.project, name);
        if (!table) {
          return;
        }
        Ui.copyToClipboard(
          table.name,
          Ui.sidebarNameLabel("list-tables", table.name),
          "ui.tableNameCopied",
          table.name,
        );
      },

      createTable() {
        const finalName = Model.uniqueTableName(Store.project, "table");
        const table = Model.createTable(finalName, [{ name: "c1" }]);
        Store.project.tables.push(table);
        UiProject.markDirty();
        Ui.selectTable(finalName);
        setStatus(I18n.t("ui.tableCreated", { tableName: finalName }));
      },

      async renameTable() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const input = document.getElementById("table-name");
        const clean = Utils.slugify(input.value);
        if (!clean) {
          await Dialogs.alert(I18n.t("ui.tableNameEmpty"));
          input.value = table.name;
          return;
        }
        if (clean === table.name) {
          return;
        }
        if (Model.findTable(Store.project, clean)) {
          await Dialogs.alert(I18n.t("ui.tableExists", { tableName: clean }));
          input.value = table.name;
          return;
        }
        const oldName = table.name;
        table.name = clean;
        const changed = SqlRename.renameTableInProject(Store.project, oldName, clean);
        const referencias = Model.renameTableReferences(Store.project, oldName, clean);
        ProjectGraph.renameScriptRefs(Store.project, "table", oldName, clean);
        UiQueries.refreshEditor();
        UiProject.markDirty();
        Ui.state.activeTable = clean;
        Ui.renderAll();
        Ui.showView("table");
        const queries = changed === 0
          ? I18n.t("ui.noQueryUsedIt")
          : I18n.t("ui.queriesUpdated", { count: changed });
        const refs = referencias === 0
          ? ""
          : I18n.t("ui.foreignKeysRetargeted", { count: referencias });
        setStatus(I18n.t("ui.tableRenamed", { oldName: oldName, newName: clean, queries: queries, refs: refs }));
      },

      async deleteTable() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const dependents = ProjectGraph.dependentsOf(Store.project, "table", table.name);
        const affected = dependents.map((ref) => ref.name);
        const referencing = Model.fieldsReferencingTable(Store.project, table.name).filter((item) => item.table !== table.name);
        const warning = affected.length === 0
          ? ""
          : I18n.t("ui.tableDeleteQueriesWarning", { count: affected.length, names: SqlRename.listNames(affected) });
        const warningRefs = referencing.length === 0
          ? ""
          : I18n.t("ui.tableDeleteForeignKeysWarning", { count: referencing.length, names: Model.describeFieldRefs(referencing) });
        const message = I18n.t("ui.confirmDeleteTable", { tableName: table.name, rowCount: table.rows.length, fieldCount: table.fields.length, warning: warning, refsWarning: warningRefs });
        if (!(await Dialogs.confirm(message))) {
          return;
        }
        Store.project.tables = Store.project.tables.filter((candidate) => candidate !== table);
        const withoutReferencia = Model.clearReferencesToTable(Store.project, table.name);
        UiProject.markDirty();
        Ui.state.activeTable = null;
        Ui.renderAll();
        Ui.showView("vacio");
        const orphans = affected.length === 0
          ? ""
          : I18n.t("ui.tableDeletedOrphanQueries", { count: affected.length, names: SqlRename.listNames(affected) });
        const cleared = withoutReferencia === 0
          ? ""
          : I18n.t("ui.tableDeletedForeignKeysRemoved", { count: withoutReferencia });
        setStatus(I18n.t("ui.tableDeleted", { tableName: table.name, orphans: orphans, cleaned: cleared }));
      },

      saveTableDescription() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const value = document.getElementById("table-description").value.trim();
        if (value !== table.description) {
          table.description = value;
          UiProject.markDirty();
          setStatus(I18n.t("ui.tableDescriptionUpdated", { tableName: table.name }));
        }
      },

      /* --- Fields and metadata ------------------------------------------- */

      /** Opens the modal window with the fields and metadata of the table. */
      openFields() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        Ui.renderFields(table);
        document.getElementById("dlg-fields-table").textContent = I18n.t("ui.tableTitle", { tableName: table.name });
        document.getElementById("dlg-fields").showModal();
        setStatus(I18n.t("ui.tableDetailHint", { tableName: table.name }));
      },

      /** Closes the fields modal window when it is open. */
      closeFields() {
        const dialog = document.getElementById("dlg-fields");
        if (dialog.open) {
          dialog.close();
        }
      },

      /* --- Structure of the table as JSON -------------------------------- */

      /** Opens the modal window with the structure of the table as JSON: name,
       *  description, ID field, the counter and the fields with their foreign
       *  key references. The rows are left out. */
      openStructure() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        document.getElementById("structure-json-text").value = Ui.structureJson(table);
        document.getElementById("structure-fields-text").value = Ui.structureFields(table);
        document.getElementById("dlg-structure-table").textContent = I18n.t("ui.tableTitle", { tableName: table.name });
        document.getElementById("dlg-structure").showModal();
        setStatus(I18n.t("ui.tableStructureHint", { tableName: table.name }));
      },

      /** Closes the structure modal window when it is open. */
      closeStructure() {
        const dialog = document.getElementById("dlg-structure");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Structure of the table as a plain object: the metadata and the fields
       *  with their type and their foreign key references, but no rows. */
      structure(table) {
        return {
          name: table.name,
          description: table.description || "",
          idField: table.idField,
          nextId: table.nextId,
          fields: table.fields.map((field) => Model.fieldMeta(field)),
        };
      },

      /** Structure of the table as readable JSON. */
      structureJson(table) {
        return JSON.stringify(Ui.structure(table), null, 2);
      },

      /** Fields of the table as a vertical list, one per line and separated by
       *  commas, ready to paste into the SELECT of a query. A name that is not
       *  a plain identifier goes between brackets, as the SQL dialect needs. */
      structureFields(table) {
        return table.fields.map((field) => Utils.sqlIdentifier(field.name)).join(",\n");
      },

      /** Copies the JSON of the structure to the clipboard (or leaves it
       *  selected when there is no permission). */
      async copyStructure() {
        const text = document.getElementById("structure-json-text");
        if (text.value === "") {
          return;
        }
        try {
          await navigator.clipboard.writeText(text.value);
          setStatus(I18n.t("ui.tableStructureCopied"));
          return;
        } catch (err) {
          // Without clipboard permission: it is selected so it can be copied with Ctrl+C.
        }
        text.focus();
        text.select();
        setStatus(I18n.t("ui.tableStructureCopyManual"));
      },

      /** Copies the list of fields to the clipboard (or leaves it selected when
       *  there is no permission), ready to paste into a SELECT. */
      async copyStructureFields() {
        const text = document.getElementById("structure-fields-text");
        if (text.value === "") {
          return;
        }
        try {
          await navigator.clipboard.writeText(text.value);
          setStatus(I18n.t("ui.tableFieldsCopied"));
          return;
        } catch (err) {
          // Without clipboard permission: it is selected so it can be copied with Ctrl+C.
        }
        text.focus();
        text.select();
        setStatus(I18n.t("ui.tableStructureCopyManual"));
      },

      renderFields(table) {
        const grid = document.getElementById("table-fields");
        grid.textContent = "";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        [I18n.t("ui.colField"), I18n.t("ui.colType"), I18n.t("ui.colDescription"), I18n.t("ui.colId"), I18n.t("ui.colForeignKey"), I18n.t("ui.colIsForeignKey"), I18n.t("ui.colActions")].forEach((label) => {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);

        const body = document.createElement("tbody");
        table.fields.forEach((field, index) => {
          const tr = document.createElement("tr");

          const nameCell = document.createElement("td");
          const nameInput = document.createElement("input");
          nameInput.type = "text";
          nameInput.className = "field-name";
          nameInput.size = Math.min(Math.max(field.name.length + 1, 6), 40);
          nameInput.value = field.name;
          nameInput.dataset.fieldIndex = String(index);
          nameInput.title = field.name === table.idField
            ? I18n.t("ui.autoIdRenameTip")
            : I18n.t("ui.fieldRenameTip");
          nameCell.appendChild(nameInput);
          tr.appendChild(nameCell);

          if (!Model.FIELD_TYPES.includes(field.type)) {
            field.type = Model.fieldTypeFromRows(table.rows, field.name);
          }
          const typeCell = document.createElement("td");
          const typeSelect = document.createElement("select");
          typeSelect.className = "field-type";
          typeSelect.dataset.fieldIndex = String(index);
          typeSelect.title = I18n.t("ui.fieldTypeTip");
          Model.FIELD_TYPES.forEach((option) => {
            const item = document.createElement("option");
            item.value = option;
            item.textContent = option;
            typeSelect.appendChild(item);
          });
          typeSelect.value = field.type;
          typeCell.appendChild(typeSelect);
          tr.appendChild(typeCell);

          const descCell = document.createElement("td");
          const descInput = document.createElement("input");
          descInput.type = "text";
          descInput.className = "field-description";
          descInput.value = field.description || "";
          descInput.dataset.fieldIndex = String(index);
          descCell.appendChild(descInput);
          tr.appendChild(descCell);

          // ID field checkbox: at most one per table (it is called idField).
          const idCell = document.createElement("td");
          idCell.className = "col-id";
          const idCheck = document.createElement("input");
          idCheck.type = "checkbox";
          idCheck.className = "field-id";
          idCheck.dataset.fieldIndex = String(index);
          idCheck.checked = table.idField === field.name;
          idCheck.title = I18n.t("ui.markIdFieldTip");
          idCell.appendChild(idCheck);
          tr.appendChild(idCell);

          // Foreign key: ticking it shows the target table and field.
          const fkCell = document.createElement("td");
          fkCell.className = "col-fk";
          const fkCheck = document.createElement("input");
          fkCheck.type = "checkbox";
          fkCheck.className = "field-fk";
          fkCheck.dataset.fieldIndex = String(index);
          fkCheck.checked = Boolean(field.references);
          fkCheck.title = I18n.t("ui.markForeignKeyTip");
          fkCell.appendChild(fkCheck);
          if (field.references) {
            fkCell.appendChild(Ui.buildReferencesEditor(table, field, index));
          }
          tr.appendChild(fkCell);

          // Read-only reverse view: fields of other tables that point at this
          // one. They are edited from the row of the field that is the foreign key.
          const incomingCell = document.createElement("td");
          incomingCell.className = "col-fk-inversa";
          const incoming = Model.fieldsReferencing(Store.project, table.name, field.name);
          if (incoming.length === 0) {
            incomingCell.classList.add("muted");
            incomingCell.textContent = "—";
          } else {
            incoming.forEach((item) => {
              const line = document.createElement("div");
              line.textContent = `${item.table}.${item.field}`;
              incomingCell.appendChild(line);
            });
            incomingCell.title = I18n.t("ui.incomingRefsTip", { fieldName: field.name, fields: incoming.map((item) => `${item.table}.${item.field}`).join(", ") });
          }
          tr.appendChild(incomingCell);

          const actionsCell = document.createElement("td");
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "btn-delete-field with-icon";
          remove.appendChild(Ui.icon("trash"));
          remove.dataset.fieldIndex = String(index);
          remove.title = I18n.t("ui.deleteFieldTip", { fieldName: field.name });
          actionsCell.appendChild(remove);
          tr.appendChild(actionsCell);

          body.appendChild(tr);
        });
        grid.appendChild(body);
      },

      async commitFieldName(input) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[Number(input.dataset.fieldIndex)];
        if (!field) {
          return;
        }
        const oldName = field.name;
        const name = input.value.trim();
        if (name === oldName) {
          input.value = oldName;
          return;
        }
        try {
          // The queries are resolved against the table, so the SQL follows the
          // new name before the field takes it; a name that cannot be used is
          // rejected here, before anything changes.
          Model.validateFieldName(table, name);
          const changed = SqlRename.renameColumnInProject(Store.project, table, oldName, name);
          Model.renameField(table, oldName, name);
          const referencias = Model.renameFieldReferences(Store.project, table.name, oldName, name);
          UiQueries.refreshEditor();
          UiProject.markDirty();
          Ui.renderAll();
          Ui.showView("table");
          const queries = changed === 0
            ? I18n.t("ui.noQueryUsedIt")
            : I18n.t("ui.queriesUpdated", { count: changed });
          const refs = referencias === 0
            ? ""
            : I18n.t("ui.foreignKeysAligned", { count: referencias });
          setStatus(I18n.t("ui.fieldRenamed", { oldName: oldName, newName: name, refs: refs, queries: queries }));
        } catch (err) {
          await Dialogs.alert(err.message);
          input.value = oldName;
        }
      },

      commitFieldDescription(input) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[Number(input.dataset.fieldIndex)];
        if (!field) {
          return;
        }
        const text = input.value.trim();
        const value = text === "" ? null : text;
        if (value !== field.description) {
          field.description = value;
          UiProject.markDirty();
          setStatus(I18n.t("ui.fieldDescriptionUpdated", { fieldName: field.name }));
        }
      },

      commitFieldType(select) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[Number(select.dataset.fieldIndex)];
        if (!field) {
          return;
        }
        const previous = field.type;
        field.type = select.value;
        if (previous !== field.type) {
          UiProject.markDirty();
          setStatus(I18n.t("ui.fieldTypeSaved", { fieldName: field.name, type: field.type }));
        }
      },

      /** Target table and field combos of a foreign key. */
      buildReferencesEditor(table, field, index) {
        const box = document.createElement("span");
        box.className = "field-fk-detail";

        const tableSelect = document.createElement("select");
        tableSelect.className = "field-fk-table";
        tableSelect.dataset.fieldIndex = String(index);
        tableSelect.title = I18n.t("ui.fkTargetTableTip");
        Ui.fillSelectOptions(
          tableSelect,
          Model.referenceTargets(Store.project, table).map((candidate) => candidate.name),
          field.references.table,
        );
        box.appendChild(document.createTextNode(" "));
        box.appendChild(tableSelect);

        const target = Model.findTable(Store.project, field.references.table);
        const fieldSelect = document.createElement("select");
        fieldSelect.className = "field-fk-field";
        fieldSelect.dataset.fieldIndex = String(index);
        fieldSelect.title = I18n.t("ui.fkTargetFieldTip");
        fieldSelect.disabled = !target || target.fields.length === 0;
        Ui.fillSelectOptions(
          fieldSelect,
          target ? target.fields.map((candidate) => candidate.name) : [],
          field.references.field,
        );
        box.appendChild(document.createTextNode(" "));
        box.appendChild(fieldSelect);

        return box;
      },

      /** Fills a <select> with values; it keeps the chosen one even when it no
       *  longer exists. */
      fillSelectOptions(select, values, current) {
        const list = values.slice();
        if (current && !list.includes(current)) {
          list.unshift(current);
        }
        list.forEach((value) => {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = value;
          select.appendChild(option);
        });
        select.value = current;
      },

      /** Marks or unmarks a field as the table's ID. */
      toggleFieldId(checkbox) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[Number(checkbox.dataset.fieldIndex)];
        if (!field) {
          return;
        }
        if (checkbox.checked) {
          Model.setIdField(table, field.name);
          setStatus(I18n.t("ui.idFieldSet", { tableName: table.name, fieldName: field.name, nextId: table.nextId }));
        } else {
          Model.setIdField(table, null);
          setStatus(I18n.t("ui.idFieldUnset", { fieldName: field.name, tableName: table.name }));
        }
        UiProject.markDirty();
        Ui.renderAll();
        Ui.showView("table");
      },

      /** Turns the foreign key of a field on or off. */
      async toggleFieldReference(checkbox) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[Number(checkbox.dataset.fieldIndex)];
        if (!field) {
          return;
        }
        if (checkbox.checked) {
          const targets = Model.referenceTargets(Store.project, table);
          if (targets.length === 0) {
            await Dialogs.alert(I18n.t("ui.noOtherTable"));
            checkbox.checked = false;
            return;
          }
          const target = targets[0];
          field.references = { table: target.name, field: Model.defaultReferenceField(target) };
          setStatus(I18n.t("ui.fieldIsForeignKey", { fieldName: field.name, tableName: target.name, targetField: field.references.field }));
        } else {
          delete field.references;
          setStatus(I18n.t("ui.fieldNoLongerForeignKey", { fieldName: field.name }));
        }
        UiProject.markDirty();
        Ui.renderFields(table);
      },

      /** Changes the target table of a foreign key. */
      commitReferenceTable(select) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[Number(select.dataset.fieldIndex)];
        if (!field || !field.references) {
          return;
        }
        const target = Model.findTable(Store.project, select.value);
        field.references.table = select.value;
        field.references.field = Model.defaultReferenceField(target);
        UiProject.markDirty();
        Ui.renderFields(table);
        setStatus(I18n.t("ui.foreignKeyOf", { fieldName: field.name, tableName: field.references.table, targetField: field.references.field }));
      },

      /** Changes the related field of a foreign key. */
      commitReferenceField(select) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[Number(select.dataset.fieldIndex)];
        if (!field || !field.references) {
          return;
        }
        field.references.field = select.value;
        UiProject.markDirty();
        setStatus(I18n.t("ui.foreignKeyOf", { fieldName: field.name, tableName: field.references.table, targetField: field.references.field }));
      },

      async deleteField(index) {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const field = table.fields[index];
        if (!field) {
          return;
        }
        const affected = SqlRename.queriesUsingField(Store.project, field.name);
        const referencing = Model.fieldsReferencing(Store.project, table.name, field.name);
        const warning = affected.length === 0
          ? ""
          : I18n.t("ui.fieldDeleteQueriesWarning", { count: affected.length, names: SqlRename.listNames(affected) });
        const warningRefs = referencing.length === 0
          ? ""
          : I18n.t("ui.fieldDeleteForeignKeysWarning", { count: referencing.length, names: Model.describeFieldRefs(referencing) });
        const message = field.name === table.idField
          ? I18n.t("ui.confirmDeleteIdField", { fieldName: field.name, rowCount: table.rows.length, warning: warning, refsWarning: warningRefs })
          : I18n.t("ui.confirmDeleteField", { fieldName: field.name, tableName: table.name, rowCount: table.rows.length, warning: warning, refsWarning: warningRefs });
        if (!(await Dialogs.confirm(message))) {
          return;
        }
        Model.deleteField(table, field.name);
        const withoutReferencia = Model.clearReferencesToField(Store.project, table.name, field.name);
        UiProject.markDirty();
        Ui.renderAll();
        Ui.showView("table");
        const orphans = affected.length === 0
          ? ""
          : I18n.t("ui.fieldDeletedOrphanQueries", { count: affected.length, names: SqlRename.listNames(affected) });
        const cleared = withoutReferencia === 0
          ? ""
          : I18n.t("ui.fieldDeletedForeignKeysRemoved", { count: withoutReferencia });
        setStatus(I18n.t("ui.fieldDeleted", { fieldName: field.name, tableName: table.name, orphans: orphans, cleaned: cleared }));
      },

      async addField() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const input = document.getElementById("new-field-name");
        const name = input.value.trim();
        if (!name) {
          await Dialogs.alert(I18n.t("ui.fieldNameFirst"));
          input.focus();
          return;
        }
        try {
          Model.addField(table, name);
          UiProject.markDirty();
          input.value = "";
          Ui.renderAll();
          Ui.showView("table");
          setStatus(I18n.t("ui.fieldAdded", { name: name, rowCount: table.rows.length }));
        } catch (err) {
          await Dialogs.alert(err.message);
        }
      },

      async createIdField() {
        const table = Ui.activeTableOrNull();
        if (!table) {
          return;
        }
        const input = document.getElementById("id-field-name");
        const name = input.value.trim() || "id";
        const message = I18n.t("ui.confirmCreateIdField", { name: name, rowCount: table.rows.length });
        if (!(await Dialogs.confirm(message))) {
          return;
        }
        try {
          Model.createIdField(table, name);
          UiProject.markDirty();
          Ui.renderAll();
          Ui.showView("table");
          setStatus(I18n.t("ui.idFieldCreated", { name: name, rowCount: table.rows.length, nextId: table.nextId }));
        } catch (err) {
          await Dialogs.alert(err.message);
        }
      },
    };

