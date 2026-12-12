/* sibyljson · ui · 19-query-insert (index.html 27306-28699) */
"use strict";

    /* =====================================================================
       9c · NAMES FOR THE SQL EDITOR
       A floating list with the tables and the queries of the project (and
       the fields of each one) that writes the chosen name at the caret.
       ===================================================================== */

    const UiQueryInsert = {
      /** Is the list on screen? */
      open: false,

      /** Editor that receives the picked name: "query" or "script". */
      target: "query",

      /** Grouping of the list: "folders", "dependencies" or "types". */
      tab: "folders",

      /** Names whose fields the user opened or closed by hand: "table\u0000name"
       *  → true (opened) or false (closed). That choice wins over the one the
       *  search makes when it matches a field. */
      unfolded: new Map(),

      /** Columns of the queries already worked out, keyed by name and SQL. */
      columns: new Map(),

      popup() {
        return document.getElementById("insert-popup");
      },

      editor() {
        return document.getElementById(UiQueryInsert.target === "script" ? "script-code" : "query-sql");
      },

      button() {
        return document.getElementById(UiQueryInsert.target === "script" ? "btn-script-insert" : "btn-insert");
      },

      /** Tabs that change the hierarchy of the list. */
      tabs() {
        return [...document.querySelectorAll("#insert-tabs .insert-tab")];
      },

      /** Marks one tab as the chosen one and repaints the list. */
      selectTab(tab) {
        UiQueryInsert.tab = ["folders", "dependencies", "types"].includes(tab) ? tab : "folders";
        UiQueryInsert.tabs().forEach((button) => {
          const chosen = button.dataset.tab === UiQueryInsert.tab;
          button.setAttribute("aria-selected", chosen ? "true" : "false");
          button.tabIndex = chosen ? 0 : -1;
        });
        document.getElementById("insert-list").setAttribute("aria-labelledby", `insert-tab-${UiQueryInsert.tab}`);
        UiQueryInsert.render();
      },

      /** Opens the list under its button and puts the caret in the search box. */
      show() {
        const active = UiQueryInsert.target === "script"
          ? UiScripts.activeScriptOrNull()
          : UiQueries.activeQueryOrNull();
        if (!active) {
          setStatus(I18n.t(UiQueryInsert.target === "script" ? "scripts.insertNeedsScript" : "queries.insertNeedsQuery"));
          return;
        }
        UiQueryInsert.open = true;
        UiQueryInsert.unfolded.clear();
        UiQueryInsert.columns.clear();
        document.getElementById("insert-search").value = "";
        UiQueryInsert.popup().hidden = false;
        // The list always opens on the tab of folders.
        UiQueryInsert.selectTab("folders");
        document.getElementById("insert-search").focus();
      },

      /** Closes the list; nothing happens when it is already closed. */
      hide() {
        if (!UiQueryInsert.open) {
          return;
        }
        UiQueryInsert.open = false;
        UiQueryInsert.popup().hidden = true;
        document.getElementById("insert-list").textContent = "";
      },

      /** Opens or closes the list, as the button does. */
      toggleOpen() {
        if (UiQueryInsert.open) {
          UiQueryInsert.hide();
        } else {
          UiQueryInsert.show();
        }
      },

      /** Puts the list under the button, inside the window. */
      place() {
        const box = UiQueryInsert.button().getBoundingClientRect();
        const popup = UiQueryInsert.popup();
        const width = popup.offsetWidth;
        const height = popup.offsetHeight;
        const left = Math.max(4, Math.min(box.left, window.innerWidth - width - 4));
        const top = box.bottom + 2 + height > window.innerHeight - 4
          ? Math.max(4, box.top - height - 2)
          : box.bottom + 2;
        popup.style.left = `${left}px`;
        popup.style.top = `${top}px`;
      },

      /** Writes the identifier of a table, a query, a script or a field at the
       *  caret and closes the list. In a script, a table is written as
       *  tables["…"], a query as queries["…"](), a script as scripts["…"]()
       *  and a field as ["…"]. */
      insert(name, kind, field) {
        const editor = UiQueryInsert.editor();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        let text = Utils.sqlIdentifier(name);
        if (UiQueryInsert.target === "script") {
          if (field) {
            text = `[${JSON.stringify(name)}]`;
          } else if (kind === "table") {
            text = `tables[${JSON.stringify(name)}]`;
          } else if (kind === "query") {
            text = `queries[${JSON.stringify(name)}]()`;
          } else if (kind === "script") {
            text = `scripts[${JSON.stringify(name)}]()`;
          } else {
            text = JSON.stringify(name);
          }
        }
        UiQueryInsert.hide();
        editor.setRangeText(text, start, end, "end");
        editor.focus();
        if (UiQueryInsert.target === "script") {
          UiScripts.saveCode();
          setStatus(I18n.t("scripts.inserted", { name: name }));
        } else {
          UiQueries.saveSql();
          setStatus(I18n.t("queries.inserted", { name: name }));
        }
      },

      /** Shows or hides the fields of a table or a query (and, in the tab of
       *  dependencies, also the objects that hang from the name). */
      unfold(kind, name) {
        const item = UiQueryInsert.sourceOf(kind, name);
        if (!item) {
          return;
        }
        UiQueryInsert.unfolded.set(
          `${kind}\u0000${name}`,
          !UiQueryInsert.isUnfolded(kind, item),
        );
        UiQueryInsert.render();
      },

      /** Table, query or script of the list with that name. */
      sourceOf(kind, name) {
        const list = kind === "table"
          ? Store.project.tables
          : (kind === "query" ? Store.project.queries : Store.project.scripts);
        return (list || []).find((item) => item.name === name) || null;
      },

      /** Are the fields of that name on screen? The choice of the user wins;
       *  with `auto` (a search that matches something below the name) it opens
       *  too. The search never opens a name by itself. */
      isUnfolded(kind, item, auto) {
        const key = `${kind}\u0000${item.name}`;
        if (UiQueryInsert.unfolded.has(key)) {
          return UiQueryInsert.unfolded.get(key);
        }
        return Boolean(auto);
      },

      /** Fields of a table or a query. The columns of a query are read from its
       *  plan (it is not run); the outcome is kept until the list closes. A
       *  script has no fields until it is run, so it is not unfolded. */
      fieldsOf(kind, item) {
        if (kind === "table") {
          return {
            fields: item.fields.map((field) => ({ name: field.name, type: field.type || "" })),
            error: "",
          };
        }
        if (kind === "script") {
          return { fields: [], error: "" };
        }
        const key = `${item.name}\u0000${item.sql}`;
        if (!UiQueryInsert.columns.has(key)) {
          const outcome = SqlEngine.columnsSafe(item.sql, Store.project);
          UiQueryInsert.columns.set(key, outcome.ok
            ? { fields: outcome.columns.map((name) => ({ name: name, type: "" })), error: "" }
            : { fields: [], error: String((outcome.error && outcome.error.message) || outcome.error) });
        }
        return UiQueryInsert.columns.get(key);
      },

      note(text) {
        const note = document.createElement("div");
        note.className = "insert-note";
        note.textContent = text;
        return note;
      },

      /** A clickable name of the list. */
      pick(text, dataset, tip) {
        const pick = document.createElement("button");
        pick.type = "button";
        pick.className = "insert-pick";
        pick.dataset.action = "insert";
        Object.entries(dataset).forEach(([key, value]) => {
          pick.dataset[key] = value;
        });
        pick.textContent = text;
        pick.title = tip;
        return pick;
      },

      /** The fields of a table or a query, under its name. The search filters
       *  names, not fields: once a name is unfolded, all its fields show. */
      fieldRows(kind, item, container) {
        const { fields, error } = UiQueryInsert.fieldsOf(kind, item);
        if (error) {
          container.appendChild(UiQueryInsert.note(
            I18n.t("queries.insertFieldsError", { name: item.name, message: error }),
          ));
          return;
        }
        if (fields.length === 0) {
          container.appendChild(UiQueryInsert.note(I18n.t("queries.insertNoFields", { name: item.name })));
          return;
        }
        fields.forEach((field) => {
          const row = document.createElement("div");
          row.className = "insert-row insert-field";
          row.appendChild(UiQueryInsert.pick(
            field.name,
            { kind: kind, name: field.name, field: "1" },
            I18n.t("queries.insertFieldTip", { name: field.name }),
          ));
          if (field.type) {
            const type = document.createElement("span");
            type.className = "insert-type";
            type.textContent = field.type;
            row.appendChild(type);
          }
          container.appendChild(row);
        });
      },

      /** Does the name of the table, query or script match the search? */
      matches(item, filter) {
        return filter === "" || item.name.toLowerCase().includes(filter);
      },

      /** Does the name or something that hangs from it match the search? */
      subtreeMatches(kind, item, filter, graph, path) {
        if (UiQueryInsert.matches(item, filter)) {
          return true;
        }
        if (filter === "") {
          return true;
        }
        return UiQueryInsert.descendantMatches(kind, item, filter, graph, path);
      },

      /** Does something that hangs from the name match the search? */
      descendantMatches(kind, item, filter, graph, path) {
        if (filter === "") {
          return false;
        }
        const key = ProjectGraph.nodeKey(kind, item.name);
        if (path.has(key)) {
          return false;
        }
        const next = new Set(path);
        next.add(key);
        return ProjectGraph.dependentsIn(graph, kind, item.name).some((ref) => {
          const child = UiQueryInsert.sourceOf(ref.kind, ref.name);
          return child !== null && (UiQueryInsert.matches(child, filter)
            || UiQueryInsert.descendantMatches(ref.kind, child, filter, graph, next));
        });
      },

      /** Title of a group of the list. */
      groupTitle(text) {
        const title = document.createElement("div");
        title.className = "insert-group";
        title.textContent = text;
        return title;
      },

      /** Header of a folder of the tab of folders. A nested folder is painted
       *  a little further in and shows its whole path. */
      folderRow(name, depth = 0, path = name) {
        const heading = document.createElement("div");
        heading.className = depth === 0 ? "insert-folder" : "insert-folder insert-folder-nested";
        heading.textContent = depth === 0 ? name : path;
        heading.dataset.depth = String(depth);
        return heading;
      },

      /** A folder with its names nested under it. */
      folderBlock(name, entries, filter, options = {}) {
        const block = document.createElement("div");
        block.className = (options.depth || 0) > 0
          ? "insert-folder-block insert-folder-block-nested"
          : "insert-folder-block";
        block.appendChild(UiQueryInsert.folderRow(name, options.depth || 0, options.path || name));
        entries.forEach((entry) => block.appendChild(
          UiQueryInsert.itemRow(entry.kind, entry.item, filter),
        ));
        return block;
      },

      /** The name of a table, a query or a script, with its unfold arrow. With
       *  a graph (the tab of dependencies), unfolding also shows the objects
       *  that read it, nested below. */
      itemRow(kind, item, filter, options) {
        const extra = options || {};
        const children = extra.graph
          ? ProjectGraph.dependentsIn(extra.graph, kind, item.name)
          : [];
        const expandable = kind !== "script" || children.length > 0;
        const unfolded = expandable && UiQueryInsert.isUnfolded(kind, item, extra.autoOpen);
        const block = document.createElement("div");

        const row = document.createElement("div");
        row.className = "insert-row";
        if (!expandable) {
          const blank = document.createElement("span");
          blank.className = "insert-toggle";
          row.appendChild(blank);
        } else {
          const arrow = document.createElement("button");
          arrow.type = "button";
          arrow.className = "insert-toggle";
          arrow.dataset.action = "unfold";
          arrow.dataset.kind = kind;
          arrow.dataset.name = item.name;
          arrow.setAttribute("aria-expanded", unfolded ? "true" : "false");
          arrow.replaceChildren(Ui.icon(unfolded ? "chevron-down" : "chevron-right"));
          if (kind === "script") {
            arrow.title = I18n.t(
              unfolded ? "queries.insertScriptChildrenFoldTip" : "queries.insertScriptChildrenTip",
              { name: item.name },
            );
          } else {
            arrow.title = I18n.t(
              unfolded ? "queries.insertFoldTip" : "queries.insertUnfoldTip",
              { name: item.name },
            );
          }
          arrow.setAttribute("aria-label", arrow.title);
          row.appendChild(arrow);
        }
        row.appendChild(UiQueryInsert.pick(
          item.name,
          { kind: kind, name: item.name },
          I18n.t("queries.insertNameTip", { name: item.name }),
        ));
        block.appendChild(row);
        if (unfolded) {
          if (kind !== "script") {
            UiQueryInsert.fieldRows(kind, item, block);
          }
          UiQueryInsert.dependentRows(kind, item, block, filter, extra);
        }
        return block;
      },

      /** Objects that read a name, nested under it in the tab of dependencies. */
      dependentRows(kind, item, container, filter, options) {
        if (!options.graph) {
          return;
        }
        const path = new Set(options.path || []);
        const key = ProjectGraph.nodeKey(kind, item.name);
        path.add(key);
        const children = document.createElement("div");
        children.className = "insert-children";
        ProjectGraph.dependentsIn(options.graph, kind, item.name).forEach((ref) => {
          if (path.has(ProjectGraph.refKey(ref))) {
            return;
          }
          const child = UiQueryInsert.sourceOf(ref.kind, ref.name);
          if (!child) {
            return;
          }
          if (filter !== "" && !UiQueryInsert.subtreeMatches(ref.kind, child, filter, options.graph, path)) {
            return;
          }
          children.appendChild(UiQueryInsert.itemRow(ref.kind, child, filter, {
            graph: options.graph,
            path: new Set(path),
            autoOpen: UiQueryInsert.descendantMatches(ref.kind, child, filter, options.graph, path),
          }));
        });
        if (children.childElementCount === 0) {
          return;
        }
        const label = document.createElement("div");
        label.className = "insert-subgroup";
        label.textContent = I18n.t("queries.insertDependents");
        container.appendChild(label);
        container.appendChild(children);
      },

      /** The tab of types: one group per kind of name. */
      renderTypes(list, filter) {
        const groups = [
          { title: I18n.t("queries.insertTables"), kind: "table", items: Store.project.tables || [] },
          { title: I18n.t("queries.insertQueries"), kind: "query", items: Store.project.queries || [] },
          { title: I18n.t("queries.insertScripts"), kind: "script", items: Store.project.scripts || [] },
        ];
        let found = 0;
        groups.forEach((group) => {
          const visible = group.items.filter((item) => UiQueryInsert.matches(item, filter));
          if (visible.length === 0) {
            return;
          }
          found += visible.length;
          list.appendChild(UiQueryInsert.groupTitle(group.title));
          visible.forEach((item) => list.appendChild(UiQueryInsert.itemRow(group.kind, item, filter)));
        });
        return found;
      },

      /** The tab of folders: the tables and the queries and scripts under the
       *  folders they have in the project. A parent folder keeps its nested
       *  folders inside its block, at any depth, so the whole tree is visible
       *  at once. */
      renderFolders(list, filter) {
        const sections = [
          {
            title: I18n.t("queries.insertTables"),
            kind: "tables",
            entries: (Store.project.tables || []).map((item) => ({ kind: "table", item })),
          },
          {
            title: I18n.t("queries.insertObjects"),
            kind: "objects",
            entries: Model.objectsInOrder(Store.project),
          },
        ];
        let found = 0;
        sections.forEach((section) => {
          const folders = Model.foldersOf(Store.project, section.kind);
          const inFolder = (name) => section.entries.filter(
            (entry) => (entry.item.folder || "") === name,
          );
          if (folders.length === 0) {
            const visible = section.entries.filter((entry) => UiQueryInsert.matches(entry.item, filter));
            if (visible.length === 0) {
              return;
            }
            found += visible.length;
            list.appendChild(UiQueryInsert.groupTitle(section.title));
            visible.forEach((entry) => list.appendChild(
              UiQueryInsert.itemRow(entry.kind, entry.item, filter),
            ));
            return;
          }
          const tree = Model.foldersInDisplayOrder(Store.project, section.kind);
          // A folder shows its names when its own path matches the search, when
          // an ancestor already matched (then every descendant is shown) or when
          // one of its names matches. The search never looks at the fields.
          const stateOf = (node, ancestorMatches) => {
            const all = inFolder(node.name);
            const path = Model.folderPath(Store.project, node.name, section.kind);
            const folderMatches = filter !== "" && path.toLowerCase().includes(filter);
            const forced = ancestorMatches || folderMatches;
            const direct = forced ? all : all.filter(
              (entry) => UiQueryInsert.matches(entry.item, filter),
            );
            const children = tree
              .filter((candidate) => candidate.parent === node.name)
              .map((candidate) => stateOf(candidate, forced));
            const visible = filter === "" || forced
              || direct.length > 0 || children.some((child) => child.visible);
            return { node, path, direct, children, visible };
          };
          const roots = tree
            .filter((node) => !node.parent)
            .map((node) => stateOf(node, false));
          const none = inFolder("").filter((entry) => UiQueryInsert.matches(entry.item, filter));
          const countState = (state) => state.direct.length
            + state.children.reduce((sum, child) => sum + countState(child), 0);
          const total = roots
            .filter((state) => state.visible)
            .reduce((sum, state) => sum + countState(state), 0) + none.length;
          if (total === 0) {
            return;
          }
          found += total;
          list.appendChild(UiQueryInsert.groupTitle(section.title));
          const renderState = (state) => {
            if (!state.visible) {
              return null;
            }
            const block = UiQueryInsert.folderBlock(state.node.name, state.direct, filter, {
              depth: state.node.depth,
              path: state.path,
            });
            state.children.forEach((child) => {
              const childBlock = renderState(child);
              if (childBlock) {
                block.appendChild(childBlock);
              }
            });
            return block;
          };
          roots.forEach((state) => {
            const block = renderState(state);
            if (block) {
              list.appendChild(block);
            }
          });
          if (none.length > 0) {
            list.appendChild(UiQueryInsert.folderBlock(
              I18n.t("folders.noFolder"), none, filter, { depth: 0, path: I18n.t("folders.noFolder") },
            ));
          }
        });
        return found;
      },

      /** The tab of dependencies: the tables and, nested under each one, the
       *  queries and scripts that read it (and the ones that read those). The
       *  queries and scripts that hang from no table come in a last group. */
      renderDependencies(list, filter) {
        const graph = ProjectGraph.build(Store.project);
        const tables = Store.project.tables || [];
        const reachable = new Set();
        const pending = tables.map((table) => ({ kind: "table", name: table.name }));
        while (pending.length > 0) {
          const ref = pending.shift();
          const key = ProjectGraph.refKey(ref);
          if (reachable.has(key)) {
            continue;
          }
          reachable.add(key);
          ProjectGraph.dependentsIn(graph, ref.kind, ref.name).forEach((child) => pending.push(child));
        }
        const roots = Model.objectsInOrder(Store.project).filter(
          (entry) => !reachable.has(ProjectGraph.nodeKey(entry.kind, entry.item.name)),
        );
        const sections = [
          { title: I18n.t("queries.insertTables"), entries: tables.map((item) => ({ kind: "table", item })) },
          {
            title: I18n.t(tables.length > 0 ? "queries.insertOtherObjects" : "queries.insertObjects"),
            entries: roots,
          },
        ];
        let found = 0;
        sections.forEach((section) => {
          const visible = section.entries.filter(
            (entry) => UiQueryInsert.subtreeMatches(entry.kind, entry.item, filter, graph, new Set()),
          );
          if (visible.length === 0) {
            return;
          }
          found += visible.length;
          list.appendChild(UiQueryInsert.groupTitle(section.title));
          visible.forEach((entry) => list.appendChild(UiQueryInsert.itemRow(
            entry.kind,
            entry.item,
            filter,
            {
              graph,
              path: new Set(),
              autoOpen: UiQueryInsert.descendantMatches(entry.kind, entry.item, filter, graph, new Set()),
            },
          )));
        });
        return found;
      },

      /** Paints the whole list with the names that match the search box, in
       *  the hierarchy of the chosen tab. */
      render() {
        const list = document.getElementById("insert-list");
        const filter = document.getElementById("insert-search").value.trim().toLowerCase();
        list.textContent = "";
        let found = 0;
        if (UiQueryInsert.tab === "dependencies") {
          found = UiQueryInsert.renderDependencies(list, filter);
        } else if (UiQueryInsert.tab === "types") {
          found = UiQueryInsert.renderTypes(list, filter);
        } else {
          found = UiQueryInsert.renderFolders(list, filter);
        }
        if (found === 0) {
          list.appendChild(UiQueryInsert.note(I18n.t("queries.insertNoResults", { text: filter })));
        }
        UiQueryInsert.highlight(-1);
        // The list grows and shrinks with the search and with the unfolded
        // names: it is put under the button again so it never leaves the window.
        UiQueryInsert.place();
      },

      /** Names that can be picked, in screen order. */
      picks() {
        return [...document.querySelectorAll("#insert-list .insert-pick")];
      },

      /** Marks one of them as the chosen one (Enter writes it). */
      highlight(index) {
        const picks = UiQueryInsert.picks();
        picks.forEach((pick, position) => {
          pick.classList.toggle("active", position === index);
        });
        if (picks[index]) {
          picks[index].scrollIntoView({ block: "nearest" });
        }
      },

      /** Index of the chosen name, or -1 when none is. */
      highlighted() {
        return UiQueryInsert.picks().findIndex((pick) => pick.classList.contains("active"));
      },

      /** The arrows move over the names, Enter writes the chosen one and the
       *  right and left arrows unfold and fold the name they are on. */
      onSearchKey(event) {
        const picks = UiQueryInsert.picks();
        const current = UiQueryInsert.highlighted();
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          if (picks.length === 0) {
            return;
          }
          event.preventDefault();
          const step = event.key === "ArrowDown" ? 1 : -1;
          const next = current < 0
            ? (step > 0 ? 0 : picks.length - 1)
            : (current + step + picks.length) % picks.length;
          UiQueryInsert.highlight(next);
          return;
        }
        if (event.key === "Enter") {
          if (current < 0) {
            return;
          }
          event.preventDefault();
          const pick = picks[current];
          UiQueryInsert.insert(pick.dataset.name, pick.dataset.kind, pick.dataset.field);
          return;
        }
        if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && current >= 0) {
          const arrow = picks[current].closest(".insert-row").querySelector(".insert-toggle");
          if (!arrow) {
            return;
          }
          event.preventDefault();
          const unfolded = arrow.getAttribute("aria-expanded") === "true";
          const opens = event.key === "ArrowRight" && !unfolded;
          const closes = event.key === "ArrowLeft" && unfolded;
          if (opens || closes) {
            UiQueryInsert.unfold(arrow.dataset.kind, arrow.dataset.name);
          }
        }
      },

      /** Wires the button, the tabs, the search box, the list and the ways out. */
      bind() {
        document.getElementById("btn-insert").addEventListener("click", () => {
          UiQueryInsert.target = "query";
          UiQueryInsert.toggleOpen();
        });
        document.getElementById("btn-script-insert").addEventListener("click", () => {
          UiQueryInsert.target = "script";
          UiQueryInsert.toggleOpen();
        });
        document.getElementById("insert-tabs").addEventListener("click", (event) => {
          const tab = event.target.closest(".insert-tab");
          if (tab) {
            UiQueryInsert.selectTab(tab.dataset.tab);
          }
        });
        document.getElementById("insert-tabs").addEventListener("keydown", (event) => {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
            return;
          }
          const tabs = UiQueryInsert.tabs();
          const current = tabs.findIndex((tab) => tab.dataset.tab === UiQueryInsert.tab);
          if (current < 0) {
            return;
          }
          event.preventDefault();
          const step = event.key === "ArrowRight" ? 1 : -1;
          const next = (current + step + tabs.length) % tabs.length;
          UiQueryInsert.selectTab(tabs[next].dataset.tab);
          tabs[next].focus();
        });
        document.getElementById("insert-search").addEventListener("input", () => UiQueryInsert.render());
        document.getElementById("insert-search").addEventListener("keydown", (event) => UiQueryInsert.onSearchKey(event));
        document.getElementById("insert-list").addEventListener("click", (event) => {
          const target = event.target.closest("button[data-action]");
          if (!target) {
            return;
          }
          if (target.dataset.action === "unfold") {
            UiQueryInsert.unfold(target.dataset.kind, target.dataset.name);
          } else {
            UiQueryInsert.insert(target.dataset.name, target.dataset.kind, target.dataset.field);
          }
        });
        document.addEventListener("pointerdown", (event) => {
          if (!UiQueryInsert.open || !(event.target instanceof Element)) {
            return;
          }
          if (!event.target.closest("#insert-popup, #btn-insert, #btn-script-insert")) {
            UiQueryInsert.hide();
          }
        });
        document.addEventListener("keydown", (event) => {
          if (UiQueryInsert.open && event.key === "Escape") {
            event.preventDefault();
            UiQueryInsert.hide();
            UiQueryInsert.editor().focus();
          }
        });
        window.addEventListener("resize", () => {
          if (UiQueryInsert.open) {
            UiQueryInsert.place();
          }
        });
      },
    };

    /** The two drop-downs of the editors that jump to the data sources of the
     *  open object and to the objects that read it. They are worked out from
     *  the SQL text and the literal accesses of the scripts (ProjectGraph) and
     *  stay hidden while there is none of them. */
    const UiDataLinks = {
      /** "sources" (what the open object reads) or "dependents" (what reads
       *  it), or null while the drop-down is closed. */
      direction: null,

      /** Button the drop-down hangs under. */
      button: null,

      /** Buttons of each kind of editor. The tables only have dependents. */
      BUTTONS: {
        table: { dependents: "btn-table-readers", sources: null },
        query: { dependents: "btn-query-readers", sources: "btn-query-sources" },
        script: { dependents: "btn-script-readers", sources: "btn-script-sources" },
      },

      /** Separator that goes with the buttons of each kind. */
      SEPARATORS: {
        table: "table-related-sep",
        query: "related-sep",
        script: "script-related-sep",
      },

      popup() {
        return document.getElementById("related-popup");
      },

      buttonOf(kind, direction) {
        const id = UiDataLinks.BUTTONS[kind] && UiDataLinks.BUTTONS[kind][direction];
        return id ? document.getElementById(id) : null;
      },

      /** Open table, query or script, as { kind, name }, or null. */
      current() {
        if (Ui.state.view === "table" && Ui.state.activeTable) {
          return { kind: "table", name: Ui.state.activeTable };
        }
        if (Ui.state.view === "query" && Ui.state.activeQuery) {
          return { kind: "query", name: Ui.state.activeQuery };
        }
        if (Ui.state.view === "script" && Ui.state.activeScript) {
          return { kind: "script", name: Ui.state.activeScript };
        }
        return null;
      },

      /** Nodes related to the open one in that direction. */
      names(direction, node) {
        if (!node) {
          return [];
        }
        return direction === "sources"
          ? ProjectGraph.sourcesOf(Store.project, node.kind, node.name)
          : ProjectGraph.dependentsOf(Store.project, node.kind, node.name);
      },

      /** Paints a button with its number, or hides it when there is nothing on
       *  that side. */
      paint(direction, node) {
        const button = UiDataLinks.buttonOf(node.kind, direction);
        if (!button) {
          return;
        }
        const names = UiDataLinks.names(direction, node);
        button.hidden = names.length === 0;
        const label = button.querySelector(".label");
        if (label) {
          label.textContent = I18n.t(
            direction === "sources" ? "ui.dataSourcesButton" : "ui.isSourceOfButton",
            { count: names.length },
          );
        }
        button.title = names.length === 0
          ? ""
          : I18n.t(
            direction === "sources" ? "ui.dataSourcesTip" : "ui.isSourceOfTip",
            { name: node.name },
          );
        button.setAttribute("aria-label", button.title || button.textContent);
      },

      /** Brings the buttons of the open view up to date and repaints the list
       *  when it is open. */
      update() {
        const node = UiDataLinks.current();
        ["table", "query", "script"].forEach((kind) => {
          ["sources", "dependents"].forEach((direction) => {
            const button = UiDataLinks.buttonOf(kind, direction);
            if (button) {
              button.hidden = true;
              button.setAttribute("aria-expanded", "false");
            }
          });
          const separator = document.getElementById(UiDataLinks.SEPARATORS[kind]);
          if (separator) {
            separator.hidden = true;
          }
        });
        if (!node) {
          if (UiDataLinks.direction !== null) {
            UiDataLinks.hide();
          }
          return;
        }
        ["sources", "dependents"].forEach((direction) => UiDataLinks.paint(direction, node));
        const separator = document.getElementById(UiDataLinks.SEPARATORS[node.kind]);
        if (separator) {
          const sources = UiDataLinks.buttonOf(node.kind, "sources");
          const dependents = UiDataLinks.buttonOf(node.kind, "dependents");
          separator.hidden = (!sources || sources.hidden) && (!dependents || dependents.hidden);
        }
        if (UiDataLinks.direction === null) {
          return;
        }
        if (UiDataLinks.names(UiDataLinks.direction, node).length === 0) {
          UiDataLinks.hide();
        } else {
          UiDataLinks.render();
        }
      },

      /** Opens the drop-down of that direction under its button. */
      show(direction) {
        const node = UiDataLinks.current();
        if (!node) {
          return;
        }
        UiQueryInsert.hide();
        UiDataLinks.direction = direction;
        UiDataLinks.button = UiDataLinks.buttonOf(node.kind, direction);
        if (!UiDataLinks.button) {
          return;
        }
        UiDataLinks.button.setAttribute("aria-expanded", "true");
        UiDataLinks.render();
        const popup = UiDataLinks.popup();
        popup.hidden = false;
        UiDataLinks.place();
      },

      /** Closes the drop-down; nothing happens when it is already closed. */
      hide() {
        if (UiDataLinks.direction === null) {
          return;
        }
        if (UiDataLinks.button) {
          UiDataLinks.button.setAttribute("aria-expanded", "false");
        }
        UiDataLinks.direction = null;
        UiDataLinks.button = null;
        const popup = UiDataLinks.popup();
        popup.hidden = true;
        popup.textContent = "";
      },

      /** Opens or closes the drop-down, as the button does. */
      toggle(direction) {
        if (UiDataLinks.direction === direction) {
          UiDataLinks.hide();
        } else {
          UiDataLinks.show(direction);
        }
      },

      /** Paints the list of the open drop-down, grouped by kind. */
      render() {
        const popup = UiDataLinks.popup();
        popup.textContent = "";
        const node = UiDataLinks.current();
        if (!node || UiDataLinks.direction === null) {
          return;
        }
        popup.setAttribute("aria-label", UiDataLinks.button.title);
        const names = UiDataLinks.names(UiDataLinks.direction, node);
        ["table", "query", "script"].forEach((kind) => {
          const group = names.filter((ref) => ref.kind === kind);
          if (group.length === 0) {
            return;
          }
          const title = document.createElement("div");
          title.className = "related-group";
          title.textContent = I18n.t(
            kind === "table" ? "ui.groupTables" : (kind === "query" ? "ui.groupQueries" : "ui.groupScripts"),
          );
          popup.appendChild(title);
          group.forEach((ref) => {
            const item = document.createElement("button");
            item.type = "button";
            item.className = "related-pick";
            item.dataset.name = ref.name;
            item.dataset.kind = ref.kind;
            item.textContent = ref.name;
            item.title = I18n.t("ui.relatedPickTip", { name: ref.name, kind: ProjectGraph.describeRef(ref) });
            item.setAttribute("aria-label", item.title);
            popup.appendChild(item);
          });
        });
      },

      /** Puts the drop-down under its button, inside the window. */
      place() {
        const box = UiDataLinks.button.getBoundingClientRect();
        const popup = UiDataLinks.popup();
        const width = popup.offsetWidth;
        const height = popup.offsetHeight;
        const left = Math.max(4, Math.min(box.left, window.innerWidth - width - 4));
        const top = box.bottom + 2 + height > window.innerHeight - 4
          ? Math.max(4, box.top - height - 2)
          : box.bottom + 2;
        popup.style.left = `${left}px`;
        popup.style.top = `${top}px`;
      },

      /** Opens the picked object in its editor. */
      open(kind, name) {
        UiDataLinks.hide();
        if (kind === "table") {
          Ui.selectTable(name);
        } else if (kind === "query") {
          UiQueries.select(name);
        } else if (kind === "script") {
          UiScripts.select(name);
        }
      },

      /** Wires the buttons, the list and the ways out. */
      bind() {
        ["table", "query", "script"].forEach((kind) => {
          ["sources", "dependents"].forEach((direction) => {
            const button = UiDataLinks.buttonOf(kind, direction);
            if (button) {
              button.addEventListener("click", () => {
                const current = UiDataLinks.current();
                if (current && current.kind === kind) {
                  UiDataLinks.toggle(direction);
                }
              });
            }
          });
        });
        UiDataLinks.popup().addEventListener("click", (event) => {
          const item = event.target.closest("button[data-name]");
          if (item) {
            UiDataLinks.open(item.dataset.kind, item.dataset.name);
          }
        });
        document.addEventListener("pointerdown", (event) => {
          if (UiDataLinks.direction === null || !(event.target instanceof Element)) {
            return;
          }
          if (!event.target.closest("#related-popup, #btn-query-readers, #btn-query-sources, #btn-script-readers, #btn-script-sources, #btn-table-readers")) {
            UiDataLinks.hide();
          }
        });
        document.addEventListener("keydown", (event) => {
          if (UiDataLinks.direction !== null && event.key === "Escape") {
            event.preventDefault();
            const button = UiDataLinks.button;
            UiDataLinks.hide();
            if (button) {
              button.focus();
            }
          }
        });
        window.addEventListener("resize", () => {
          if (UiDataLinks.direction !== null) {
            UiDataLinks.place();
          }
        });
      },
    };

    const UiProject = {
      /** File of the project opened or saved with «… as» (when the browser gives
       *  file access): it allows overwriting it without asking. */
      fileHandle: null,

      /** Metadata of the last file loaded (name, size, modification, load time).
       *  It belongs to the session, not to the project: it is not written. */
      fileMeta: null,

      /** Options of an open flow waiting for the classic file picker (for
       *  example, `{ runTests: false }` when the chosen file is an example). */
      pendingOpenOptions: null,

      /** Wires the project buttons (new, open, save). */
      bind() {
        document.getElementById("btn-save").addEventListener("click", () => UiProject.save(false));
        document.getElementById("btn-save-como").addEventListener("click", () => UiProject.save(true));
        document.getElementById("btn-open").addEventListener("click", () => UiProject.open());
        document.getElementById("file-open").addEventListener("change", (event) => UiProject.openFile(event.target.files[0]));
        document.getElementById("btn-new").addEventListener("click", () => UiProject.newProject());
        UiProject.bindUnload();
      },

      /** Warns before closing or reloading when there are unsaved changes. */
      bindUnload() {
        window.addEventListener("beforeunload", (event) => {
          if (!UiProject.shouldWarnOnClose()) {
            return;
          }
          event.preventDefault();
          event.returnValue = "";
        });
      },

      /** Should it warn on close? Only when there are unsaved changes. */
      shouldWarnOnClose() {
        return Store.dirty === true;
      },

      /** Marks the project as modified (unsaved changes). */
      markDirty() {
        if (!Store.dirty) {
          Store.dirty = true;
          UiProject.updateDirtyIndicator();
        }
      },

      /** Marks the project as saved (no pending changes). */
      markClean() {
        Store.dirty = false;
        UiProject.updateDirtyIndicator();
      },

      /** Reflects in the project bar whether the project is saved to a file,
       *  has pending changes or has not been saved yet, and also in the title
       *  of the window. */
      updateDirtyIndicator() {
        const marker = document.getElementById("project-dirty");
        const hasFile = Boolean(UiProject.fileMeta && (UiProject.fileMeta.path || UiProject.fileMeta.name));
        const saved = !Store.dirty && hasFile;
        const notSaved = !Store.dirty && !hasFile;
        if (saved) {
          marker.textContent = I18n.t("project.saved");
          marker.title = I18n.t("project.savedTip");
        } else if (notSaved) {
          marker.textContent = I18n.t("project.notSaved");
          marker.title = I18n.t("project.notSavedTip");
        } else {
          marker.textContent = I18n.t("project.unsavedChanges");
          marker.title = I18n.t("project.unsavedChangesTip");
        }
        marker.classList.toggle("is-saved", saved);
        marker.classList.toggle("warning", Store.dirty);
        document.title = I18n.t("project.windowTitle", { dot: Store.dirty ? "● " : "" });
      },

      /** Shows the project name and the loaded file in the bar under the
       *  header (both read-only). */
      showName() {
        UiProject.updateFileBar();
      },

      /** File name without its folder, for callers that hand in a full path. */
      baseNameOf(value) {
        const text = String(value == null ? "" : value).replace(/\\/g, "/");
        const name = text.slice(text.lastIndexOf("/") + 1);
        return name || text;
      },

      /** Whole path of a file when the environment provides one (the File
       *  System Access API only gives the name; some shells add `path` or
       *  `webkitRelativePath`). It falls back to the full name it was given. */
      pathOf(file, fileName) {
        const candidates = [];
        if (file && typeof file.path === "string" && file.path.trim() !== "") {
          candidates.push(file.path);
        }
        if (file && typeof file.webkitRelativePath === "string" && file.webkitRelativePath.trim() !== "") {
          candidates.push(file.webkitRelativePath);
        }
        if (typeof fileName === "string" && fileName.trim() !== "") {
          candidates.push(fileName);
        }
        if (file && typeof file.name === "string" && file.name.trim() !== "") {
          candidates.push(file.name);
        }
        return candidates.find((candidate) => /[\\/]/.test(candidate)) || candidates[0] || "";
      },

      /** Repaints the line under the header: the project name and the whole
       *  path and file name of the loaded file (or «No file» if none). */
      updateFileBar() {
        const name = document.getElementById("project-name");
        if (name) {
          name.textContent = Store.project.name || I18n.t("misc.untitled");
        }
        const file = document.getElementById("project-file");
        if (!file) {
          return;
        }
        const meta = UiProject.fileMeta;
        const path = meta && (meta.path || meta.name) ? (meta.path || meta.name) : "";
        file.textContent = path || I18n.t("project.noFile");
        file.title = !path
          ? I18n.t("project.noFile")
          : (/[\\/]/.test(path) ? path : `${path} — ${I18n.t("project.fileNameOnly")}`);
      },

      /** Remembers the file the project was just saved in, so the project bar
       *  shows it. */
      noteSavedFile(fileName, path) {
        const meta = UiProject.fileMeta || {};
        UiProject.fileMeta = Object.assign({}, meta, {
          name: UiProject.baseNameOf(fileName),
          path: path || fileName,
        });
        UiProject.updateFileBar();
      },

      /** Renames the project when its name is no more than the «Untitled»
       *  placeholder of any language: the name of a real project is data and
       *  is never touched. */
      relabelUntitled() {
        const placeholders = Object.keys(I18n.LANGUAGES).map((code) => I18n.messages[code]["misc.untitled"]);
        if (Store.project.name !== "" && placeholders.includes(Store.project.name)) {
          Store.project.name = I18n.t("misc.untitled");
          UiProject.showName();
        }
      },

      /** Reflects in the project bar whether the project is in test mode. */
      updateTestingIndicator() {
        const mark = document.getElementById("project-test");
        const test = Model.isTestProject(Store.project);
        mark.textContent = test ? I18n.t("project.testMode") : I18n.t("project.noTests");
        mark.classList.toggle("mode-test", test);
        mark.title = test
          ? I18n.t("project.testModeTip")
          : I18n.t("project.noTestsTip");
      },

      /** Sets the project name (from «Settings») and refreshes the header. */
      setName(name) {
        const limpio = String(name == null ? "" : name).trim();
        if (limpio !== Store.project.name) {
          Store.project.name = limpio;
          UiProject.markDirty();
        }
        UiProject.showName();
        return limpio;
      },

      /** Saves the project. Without «as», it overwrites the project file (asking
       *  for it with the system window the first time); with «as», it always
       *  asks. Without file access, it downloads the JSON. */
      async save(as) {
        if (Store.project.name.trim() === "") {
          UiProject.setName(I18n.t("misc.untitled"));
        }
        const fileName = Persistence.projectFileName(Store.project);
        // With a file handle already open, «Save» overwrites that file and the
        // path it had is kept; «Save as» or the first save asks for a new file,
        // whose folder the browser does not reveal.
        const reuseHandle = !as && Boolean(UiProject.fileHandle);
        if (typeof window.showSaveFilePicker === "function") {
          try {
            if (!reuseHandle) {
              UiProject.fileHandle = await window.showSaveFilePicker({
                suggestedName: fileName,
                types: [{ description: I18n.t("project.fileType"), accept: { "application/json": [".json"] } }],
              });
            }
            await Busy.run(I18n.t("busy.savingProject"), async () => {
              const writable = await UiProject.fileHandle.createWritable();
              try {
                await Persistence.writeProject(Store.project, (chunk) => writable.write(chunk));
                await writable.close();
              } catch (err) {
                try {
                  await writable.abort();
                } catch (ignored) {
                  // The stream may already be closed: the interesting error is the one above.
                }
                throw err;
              }
            });
            const savedName = UiProject.fileHandle.name;
            const knownPath = reuseHandle && UiProject.fileMeta && /[\\/]/.test(UiProject.fileMeta.path || "")
              ? UiProject.fileMeta.path
              : savedName;
            UiProject.noteSavedFile(savedName, knownPath);
            UiProject.markClean();
            setStatus(I18n.t("project.savedIn", { name: savedName, tables: Store.project.tables.length, queries: Store.project.queries.length }));
            return true;
          } catch (err) {
            if (err && err.name === "AbortError") {
              setStatus(I18n.t("project.saveCancelled"));
              return false;
            }
            UiProject.fileHandle = null;
          }
        }
        const savedName = await Busy.run(I18n.t("busy.savingProject"), () => Persistence.saveToFile(Store.project));
        UiProject.noteSavedFile(savedName, savedName);
        UiProject.markClean();
        setStatus(I18n.t("project.savedIn", { name: savedName, tables: Store.project.tables.length, queries: Store.project.queries.length }));
        return true;
      },

      /** When there are unsaved changes, it asks for confirmation: they will be
       *  lost. */
      async confirmDiscard(accion) {
        if (!Store.dirty) {
          return true;
        }
        return Dialogs.confirm(I18n.t("project.confirmDiscard", { action: accion }));
      },

      /** Opens a project: with the system window when possible (so «Save
       *  project» then overwrites the file); otherwise the classic picker.
       *  `options` travels to `openResult` (for example `{ runTests: false }`). */
      async open(options) {
        UiProject.pendingOpenOptions = options || null;
        if (!(await UiProject.confirmDiscard(I18n.t("project.openAnother")))) {
          UiProject.pendingOpenOptions = null;
          setStatus(I18n.t("project.openCancelled"));
          return;
        }
        if (typeof window.showOpenFilePicker === "function") {
          try {
            const [handle] = await window.showOpenFilePicker({
              multiple: false,
              types: [{ description: I18n.t("project.fileType"), accept: { "application/json": [".json"] } }],
            });
            const file = await handle.getFile();
            await Busy.run(I18n.t("busy.openingProject"), async () => {
              if (await UiProject.openStream(file, file.name, options)) {
                UiProject.fileHandle = handle;
              }
            });
            UiProject.pendingOpenOptions = null;
            return;
          } catch (err) {
            if (err && err.name === "AbortError") {
              UiProject.pendingOpenOptions = null;
              return;
            }
          }
        }
        document.getElementById("file-open").click();
      },

      /** Reads the chosen file and loads the project. */
      async openFile(file) {
        const options = UiProject.pendingOpenOptions;
        UiProject.pendingOpenOptions = null;
        if (!file) {
          return;
        }
        UiProject.fileHandle = null;
        try {
          await Busy.run(I18n.t("busy.openingProject"), () => UiProject.openStream(file, file.name, options));
        } catch (err) {
          await Dialogs.alert(I18n.t("project.readError", { name: file.name, message: err.message }));
        } finally {
          document.getElementById("file-open").value = "";
        }
      },

      /** Drops what belonged to the previous project: its test report (the query
       *  summary matches it by name) and the result of the last query run. */
      discardSessionState() {
        UiTests.lastReport = null;
        UiQueries.clearOutput();
        UiScripts.clearOutput();
      },

      /** Loads a project from a file, reading it in chunks: it does not matter
       *  how large it is. Falls back to the text path in old browsers. */
      async openStream(file, fileName, options) {
        const started = (window.performance && typeof window.performance.now === "function")
          ? window.performance.now()
          : Date.now();
        UiProject.fileMeta = {
          name: UiProject.baseNameOf(fileName) || file.name,
          path: UiProject.pathOf(file, fileName),
          size: Number.isFinite(file.size) ? file.size : null,
          lastModified: Number.isFinite(file.lastModified) ? file.lastModified : null,
          loadedAt: Date.now(),
          loadMs: null,
        };
        const result = typeof file.stream === "function"
          ? await Persistence.parseProjectStream(file.stream())
          : Persistence.parseProject(await file.text());
        const ok = UiProject.openResult(result, fileName, options);
        if (ok) {
          const finished = (window.performance && typeof window.performance.now === "function")
            ? window.performance.now()
            : Date.now();
          UiProject.fileMeta.loadMs = Math.max(0, Math.round(finished - started));
          UiDashboard.render();
        }
        return ok;
      },

      /** Loads a project from text; it reports the errors when there are any.
       *  `options.runTests` false loads a test project without running its
       *  battery on its own: the Tests button stays available to run it. */
      openText(text, fileName, options) {
        const name = UiProject.baseNameOf(fileName);
        const path = UiProject.pathOf(null, fileName);
        if (!UiProject.fileMeta || UiProject.fileMeta.name !== name || UiProject.fileMeta.path !== path) {
          UiProject.fileMeta = {
            name,
            path,
            size: null,
            lastModified: null,
            loadedAt: Date.now(),
            loadMs: null,
          };
        }
        return UiProject.openResult(Persistence.parseProject(text), fileName, options);
      },

      /** Loads a project from an already parsed result; it reports the errors
       *  when there are any. */
      openResult(result, fileName, options) {
        if (!result.ok) {
          UiProject.showLoadErrors(fileName, result.errors);
          return false;
        }
        Store.replaceProject(result.project);
        // Every folder starts folded: the sidebar opens with the list of
        // folders and their colours, not with hundreds of queries.
        UiFolders.foldEveryFolder();
        Settings.apply();
        UiProject.discardSessionState();
        UiProject.markClean();
        UiProject.showName();
        Ui.state.activeTable = null;
        Ui.state.activeQuery = null;
        Ui.state.activeScript = null;
        Ui.showView("vacio");
        App.refresh();
        const summary = I18n.t("project.loaded", { name: result.project.name, file: fileName, tables: result.project.tables.length, queries: result.project.queries.length });
        const runTests = !options || options.runTests !== false;
        if (runTests && Model.isTestProject(Store.project)) {
          // Test mode: the whole battery runs and the report opens by itself.
          UiTests.run();
          setStatus(`${summary} ${ProjectTests.summaryLine(UiTests.lastReport)}.`);
        } else {
          setStatus(summary);
        }
        return true;
      },

      /** Shows in detail the loading errors of a project. */
      async showLoadErrors(fileName, errors) {
        setStatus(I18n.t("project.loadFailed", { file: fileName, count: errors.length }));
        const MAX = 20;
        const detail = errors.slice(0, MAX).join("\n• ");
        const resto = errors.length > MAX ? I18n.t("misc.moreIssuesNewline", { count: errors.length - MAX }) : "";
        await Dialogs.alert(I18n.t("project.loadFailedDetail", { file: fileName, detail: detail, rest: resto }));
      },

      /** Drops the current project and starts an empty one. */
      async newProject() {
        if (!(await Dialogs.confirm(I18n.t("project.confirmNew")))) {
          return;
        }
        Store.replaceProject({ name: I18n.t("misc.untitled"), tables: [], queries: [], settings: Utils.cloneJson(DEFAULT_SETTINGS) });
        UiProject.fileHandle = null;
        UiProject.fileMeta = null;
        Settings.apply();
        UiProject.discardSessionState();
        UiProject.showName();
        UiProject.markClean();
        Ui.state.activeTable = null;
        Ui.state.activeQuery = null;
        Ui.state.activeScript = null;
        Ui.showView("vacio");
        App.refresh();
        Settings.open();
        setStatus(I18n.t("project.newProject"));
      },
    };

