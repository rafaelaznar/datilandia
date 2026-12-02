/* datilandia · ui · 04-dependencies (index.html 22529-22813) */
"use strict";

    /* =====================================================================
       6e · DEPENDENCY TREE
       Explores, in both directions, what a table, a query or a script reads
       and what reads it. A node may appear in several branches; only the
       cycles of one branch are cut.
       ===================================================================== */

    const UiDependencies = {
      /** "sources" (dependencies) or "dependents". */
      direction: "sources",

      /** Open root, as { kind, name }, or null. */
      root: null,

      /** Paths open in the tree: the key of each node joined by ">". */
      expanded: new Set(),

      pathKey(path) {
        return path.join(">");
      },

      nodeKey(kind, name) {
        return ProjectGraph.nodeKey(kind, name);
      },

      /** Current object of an editor, used as the starting point. */
      activeSelection() {
        if (Ui.state.activeTable) {
          return { kind: "table", name: Ui.state.activeTable };
        }
        if (Ui.state.activeQuery) {
          return { kind: "query", name: Ui.state.activeQuery };
        }
        if (Ui.state.activeScript) {
          return { kind: "script", name: Ui.state.activeScript };
        }
        return null;
      },

      /** Does the root still exist? */
      rootExists() {
        if (!UiDependencies.root) {
          return false;
        }
        return ProjectGraph.resolveSqlSource(Store.project, UiDependencies.root.name) !== null
          && ProjectGraph.allNodes(Store.project).some((node) => node.kind === UiDependencies.root.kind && node.name === UiDependencies.root.name);
      },

      /** Fills the selector with every node of the project, grouped by kind. */
      fillRoots() {
        const select = document.getElementById("dependencies-root");
        if (!select) {
          return;
        }
        const current = UiDependencies.root
          ? JSON.stringify([UiDependencies.root.kind, UiDependencies.root.name])
          : "";
        select.textContent = "";
        ["table", "query", "script"].forEach((kind) => {
          const nodes = ProjectGraph.nodesOfKind(Store.project, kind);
          if (nodes.length === 0) {
            return;
          }
          const group = document.createElement("optgroup");
          group.label = I18n.t(
            kind === "table" ? "ui.groupTables" : (kind === "query" ? "ui.groupQueries" : "ui.groupScripts"),
          );
          nodes.forEach((node) => {
            const option = document.createElement("option");
            option.value = JSON.stringify([kind, node.name]);
            option.textContent = node.name;
            group.appendChild(option);
          });
          select.appendChild(group);
        });
        if (current && Array.from(select.options).some((option) => option.value === current)) {
          select.value = current;
        }
      },

      /** Opens the dependency view. */
      show() {
        const active = UiDependencies.activeSelection();
        UiDependencies.fillRoots();
        if (!UiDependencies.rootExists()) {
          const first = ProjectGraph.allNodes(Store.project)[0] || null;
          UiDependencies.root = active || first;
          UiDependencies.expanded.clear();
          if (UiDependencies.root) {
            UiDependencies.expanded.add(UiDependencies.pathKey([UiDependencies.nodeKey(UiDependencies.root.kind, UiDependencies.root.name)]));
          }
        }
        Ui.showView("dependencies");
        UiDependencies.render();
      },

      renderIfVisible() {
        if (Ui.state.view === "dependencies") {
          UiDependencies.render();
        }
      },

      /** Changes the direction and repaints. */
      setDirection(direction) {
        UiDependencies.direction = direction;
        UiDependencies.render();
      },

      /** Opens a node of the tree. */
      open(kind, name) {
        UiDataLinks.open(kind, name);
      },

      /** Toggles one path of the tree. */
      toggle(path) {
        const key = UiDependencies.pathKey(path);
        if (UiDependencies.expanded.has(key)) {
          UiDependencies.expanded.delete(key);
        } else {
          UiDependencies.expanded.add(key);
        }
        UiDependencies.render();
      },

      /** Related nodes of a node in the current direction. */
      related(kind, name) {
        return UiDependencies.direction === "sources"
          ? ProjectGraph.sourcesOf(Store.project, kind, name)
          : ProjectGraph.dependentsOf(Store.project, kind, name);
      },

      /** Paints one node and, when it is open, its branch. */
      renderNode(ref, path, container) {
        const key = UiDependencies.nodeKey(ref.kind, ref.name);
        const cycle = path.slice(0, -1).includes(key);
        const children = cycle ? [] : UiDependencies.related(ref.kind, ref.name);
        const pathKey = UiDependencies.pathKey(path);
        const open = UiDependencies.expanded.has(pathKey);

        const item = document.createElement("li");
        item.className = "dep-node";
        item.dataset.kind = ref.kind;
        item.dataset.name = ref.name;

        const row = document.createElement("div");
        row.className = "dep-row";

        if (children.length > 0) {
          const toggle = document.createElement("button");
          toggle.type = "button";
          toggle.className = "dep-toggle";
          toggle.dataset.path = JSON.stringify(path);
          toggle.setAttribute("aria-expanded", open ? "true" : "false");
          toggle.title = I18n.t(open ? "dependencies.foldTip" : "dependencies.unfoldTip", { name: ref.name });
          toggle.setAttribute("aria-label", toggle.title);
          toggle.replaceChildren(Ui.icon(open ? "chevron-down" : "chevron-right"));
          row.appendChild(toggle);
        } else {
          const blank = document.createElement("span");
          blank.className = "dep-blank";
          row.appendChild(blank);
        }

        const openButton = document.createElement("button");
        openButton.type = "button";
        openButton.className = "dep-open";
        openButton.dataset.kind = ref.kind;
        openButton.dataset.name = ref.name;
        openButton.title = I18n.t("dependencies.openTip", { name: ref.name });
        const kind = document.createElement("span");
        kind.className = `dep-kind dep-kind-${ref.kind}`;
        kind.textContent = I18n.t(
          ref.kind === "table" ? "ui.kindTable" : (ref.kind === "query" ? "ui.kindQuery" : "ui.kindScript"),
        );
        const name = document.createElement("span");
        name.className = "dep-name";
        name.textContent = ref.name;
        openButton.append(kind, name);
        row.appendChild(openButton);

        if (cycle) {
          const badge = document.createElement("span");
          badge.className = "dep-cycle";
          badge.textContent = I18n.t("dependencies.cycle");
          row.appendChild(badge);
        } else if (children.length > 0) {
          const count = document.createElement("span");
          count.className = "dep-count";
          count.textContent = String(children.length);
          count.title = I18n.t("dependencies.childCount", { count: children.length });
          row.appendChild(count);
        }
        item.appendChild(row);

        if (open && children.length > 0) {
          const list = document.createElement("ul");
          list.className = "dep-children";
          children.forEach((child) => {
            UiDependencies.renderNode(
              child,
              path.concat([UiDependencies.nodeKey(child.kind, child.name)]),
              list,
            );
          });
          item.appendChild(list);
        }
        container.appendChild(item);
      },

      /** Repaints the view. */
      render() {
        const select = document.getElementById("dependencies-root");
        const tree = document.getElementById("dependencies-tree");
        const info = document.getElementById("dependencies-info");
        const direction = document.getElementById("dependencies-direction");
        if (!select || !tree || !info || !direction) {
          return;
        }
        UiDependencies.fillRoots();
        if (!UiDependencies.rootExists()) {
          UiDependencies.root = ProjectGraph.allNodes(Store.project)[0] || null;
          UiDependencies.expanded.clear();
        }
        if (!UiDependencies.root) {
          select.value = "";
          tree.textContent = "";
          info.textContent = I18n.t("dependencies.empty");
          direction.textContent = "";
          return;
        }
        select.value = JSON.stringify([UiDependencies.root.kind, UiDependencies.root.name]);
        document.getElementById("btn-dep-sources").classList.toggle("active", UiDependencies.direction === "sources");
        document.getElementById("btn-dep-dependents").classList.toggle("active", UiDependencies.direction === "dependents");
        document.getElementById("btn-dep-sources").setAttribute("aria-pressed", UiDependencies.direction === "sources" ? "true" : "false");
        document.getElementById("btn-dep-dependents").setAttribute("aria-pressed", UiDependencies.direction === "dependents" ? "true" : "false");
        direction.textContent = I18n.t(
          UiDependencies.direction === "sources" ? "dependencies.showingSources" : "dependencies.showingDependents",
          { name: UiDependencies.root.name },
        );
        const rootPath = [UiDependencies.nodeKey(UiDependencies.root.kind, UiDependencies.root.name)];
        if (!UiDependencies.expanded.has(UiDependencies.pathKey(rootPath))) {
          UiDependencies.expanded.add(UiDependencies.pathKey(rootPath));
        }
        const related = UiDependencies.related(UiDependencies.root.kind, UiDependencies.root.name);
        info.textContent = I18n.t("dependencies.info", { root: UiDependencies.root.name, count: related.length });
        tree.textContent = "";
        UiDependencies.renderNode(UiDependencies.root, rootPath, tree);
      },

      /** Wires the sidebar link and the controls of the view. */
      bind() {
        document.getElementById("btn-dependencies").addEventListener("click", () => UiDependencies.show());
        document.getElementById("dependencies-root").addEventListener("change", (event) => {
          try {
            const parsed = JSON.parse(event.target.value);
            if (Array.isArray(parsed) && (parsed[0] === "table" || parsed[0] === "query" || parsed[0] === "script")) {
              UiDependencies.root = { kind: parsed[0], name: parsed[1] };
              UiDependencies.expanded.clear();
              UiDependencies.expanded.add(UiDependencies.pathKey([UiDependencies.nodeKey(parsed[0], parsed[1])]));
              UiDependencies.render();
            }
          } catch (err) {
            // A value that is not ours: the root stays as it was.
          }
        });
        document.getElementById("btn-dep-sources").addEventListener("click", () => UiDependencies.setDirection("sources"));
        document.getElementById("btn-dep-dependents").addEventListener("click", () => UiDependencies.setDirection("dependents"));
        document.getElementById("dependencies-tree").addEventListener("click", (event) => {
          const toggle = event.target.closest("button.dep-toggle");
          if (toggle) {
            try {
              UiDependencies.toggle(JSON.parse(toggle.dataset.path));
            } catch (err) {
              // A value that is not ours: the tree stays as it is.
            }
            return;
          }
          const open = event.target.closest("button.dep-open");
          if (open) {
            UiDependencies.open(open.dataset.kind, open.dataset.name);
          }
        });
      },
    };

