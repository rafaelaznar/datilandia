/* datilandia · ui · 25-folders (index.html 29360-30312) */
"use strict";

    /* =====================================================================
       9e · FOLDERS OF THE LISTS
       Groups the items of the sidebar (the tables and the queries) in folders
       nested at any depth, creates, renames and deletes them and moves an
       item into one of them with the pointer. Each list keeps its own folders
       in the project: the queries and scripts in `folders` and the tables in
       `tableFolders`.
       ===================================================================== */
    const UiFolders = {
      /** The two lists that are grouped in folders, with the element of the
       *  sidebar, the buttons and the texts that change from one to the other. */
      KIND: {
        tables: {
          list: "list-tables",
          foldAll: "btn-fold-all-tables",
          newFolder: "btn-new-table-folder",
          field: "table-folder",
          active: "activeTable",
          items: "tables",
          count: "folders.tablesCount",
          moved: "folders.tableMoved",
          unfolder: "folders.tableUnfoldered",
          deleted: "folders.deletedTables",
          confirmDelete: "folders.confirmDeleteTables",
        },
        queries: {
          list: "list-queries",
          foldAll: "btn-fold-all",
          newFolder: "btn-new-folder",
          field: "query-folder",
          active: "activeQuery",
          items: "queries",
          count: "folders.queriesCount",
          moved: "folders.queryMoved",
          unfolder: "folders.queryUnfoldered",
          deleted: "folders.deleted",
          confirmDelete: "folders.confirmDelete",
        },
        scripts: {
          list: "list-queries",
          foldAll: "btn-fold-all",
          newFolder: "btn-new-folder",
          field: "script-folder",
          active: "activeScript",
          items: "scripts",
          count: "folders.scriptsCount",
          moved: "folders.scriptMoved",
          unfolder: "folders.scriptUnfoldered",
          deleted: "folders.deletedScripts",
          confirmDelete: "folders.confirmDeleteScripts",
        },
        objects: {
          list: "list-queries",
          foldAll: "btn-fold-all",
          newFolder: "btn-new-folder",
          field: null,
          active: null,
          items: null,
          count: "folders.objectsCount",
          moved: "folders.objectMoved",
          unfolder: "folders.objectUnfoldered",
          deleted: "folders.deletedObjects",
          confirmDelete: "folders.confirmDeleteObjects",
        },
      },

      /** The kinds of list, so the loops over them are short. Queries and
       *  scripts share one list, bound as «objects». */
      KINDS: ["tables", "objects"],

      /** Element of the sidebar of that kind. */
      listOf(kind) {
        return document.getElementById(UiFolders.KIND[kind].list);
      },

      /** Item of that list with that name, as painted, or null. Queries and
       *  scripts share a list, so the kind of the row tells them apart. */
      itemOf(kind, name) {
        const wantedKind = kind === "queries" ? "query" : (kind === "scripts" ? "script" : null);
        return [...UiFolders.listOf(kind).querySelectorAll("li[data-name]")]
          .find((item) => item.dataset.name === name
            && (wantedKind === null || item.dataset.kind === wantedKind)) || null;
      },

      /** Brings a jumped-to item into sight: it opens the list of tables and the
       *  folder that hold it when they are folded (the state travels in the
       *  project, as when folding by hand) and scrolls the sidebar until the
       *  item shows. */
      reveal(kind, name) {
        const item = UiFolders.itemOf(kind, name);
        if (!item) {
          return;
        }
        let changed = false;
        if (kind === "tables" && Model.tablesFolded(Store.project)) {
          Model.unfoldTableList(Store.project);
          Ui.applyTablesFold();
          changed = true;
        }
        const folder = item.dataset.folder || "";
        const chain = [];
        const seen = new Set();
        let current = folder;
        while (current && !seen.has(current)) {
          seen.add(current);
          chain.push(current);
          current = Model.parentOf(Store.project, current, kind);
        }
        const names = folder === "" ? [""] : chain;
        let unfolded = false;
        names.forEach((folderName) => {
          if (Model.isFolded(Store.project, folderName, kind)) {
            Model.unfoldFolder(Store.project, folderName, kind);
            unfolded = true;
          }
        });
        if (unfolded) {
          UiFolders.applyCollapsed(kind);
          changed = true;
        }
        if (changed) {
          UiProject.markDirty();
        }
        item.scrollIntoView({ block: "nearest" });
      },

      /** Repaints the list of that kind. */
      repaint(kind) {
        if (kind === "tables") {
          Ui.renderSidebarTables();
          return;
        }
        Ui.renderSidebarObjects();
      },

      /** Repaints the list of that kind and refreshes the folder field of its
       *  editor, so a folder that was just created, renamed or deleted shows up
       *  (or disappears) without having to reopen the item. */
      refresh(kind) {
        UiFolders.repaint(kind);
        if (kind === "objects") {
          UiFolders.fillEditorOptions("queries");
          UiFolders.fillEditorOptions("scripts");
          return;
        }
        UiFolders.fillEditorOptions(kind);
      },

      /** Folds every folder of both lists: the project is opened with its
       *  folders closed, so the whole list of folders fits in the sidebar at
       *  once. The «no folder» group is a group, not a folder, and is left as
       *  it is. */
      foldEveryFolder() {
        UiFolders.KINDS.forEach((kind) => {
          const folders = Model.foldersOf(Store.project, kind);
          if (folders.length === 0) {
            return;
          }
          // The «no folder» group is folded too when it has anything, so the
          // file opens with every group closed, as if it were one more folder.
          const groups = Model.folderCounts(Store.project, kind).none > 0
            ? folders.concat([""])
            : folders;
          groups.forEach((name) => Model.foldFolder(Store.project, name, kind));
        });
      },

      /** Item of that kind that is open in its editor (null when there is none). */
      activeItem(kind) {
        const spec = UiFolders.KIND[kind];
        const name = Ui.state[spec.active];
        return Store.project[spec.items].find((item) => item.name === name) || null;
      },

      bind() {
        UiFolders.KINDS.forEach((kind) => {
          const spec = UiFolders.KIND[kind];
          document.getElementById(spec.newFolder).addEventListener("click", () => UiFolders.add(kind));
          document.getElementById(spec.foldAll).addEventListener("click", () => UiFolders.toggleAll(kind));
          UiFolders.listOf(kind).addEventListener("click", (event) => UiFolders.headerClick(kind, event));
          UiFolders.bindDrag(kind);
          if (spec.field) {
            document.getElementById(spec.field)
              .addEventListener("change", () => UiFolders.commitEditorFolder(kind));
          }
        });
        // The folder drop-downs of the two editors keep their own bindings:
        // the lists they move items in are the two halves of the shared list.
        ["queries", "scripts"].forEach((kind) => {
          const spec = UiFolders.KIND[kind];
          document.getElementById(spec.field)
            .addEventListener("change", () => UiFolders.commitEditorFolder(kind));
        });
        // The dialog that moves a folder to another place.
        const close = document.getElementById("btn-close-move-folder");
        if (close) {
          close.addEventListener("click", () => UiFolders.closeMoveDialog());
        }
        const cancel = document.getElementById("btn-move-folder-cancel");
        if (cancel) {
          cancel.addEventListener("click", () => UiFolders.closeMoveDialog());
        }
        const confirm = document.getElementById("btn-move-folder-ok");
        if (confirm) {
          confirm.addEventListener("click", () => UiFolders.confirmMoveDialog());
        }
      },

      /** Handles a click on a header of that list: the arrow folds it, the two
       *  buttons rename and delete it and anywhere else in the header folds it
       *  as well. Returns true when the click belonged to a folder (the «all
       *  tables» group, which has no name of its own, is left to the list). */
      headerClick(kind, event) {
        if (UiFolders.suppressClick) {
          UiFolders.suppressClick = false;
          return true;
        }
        const header = event.target.closest("li.folder");
        if (!header || header.dataset.folder === undefined) {
          return false;
        }
        const toggle = event.target.closest("button.folder-toggle");
        if (toggle) {
          UiFolders.toggle(kind, toggle.dataset.folder);
          return true;
        }
        const subfolder = event.target.closest("button.add-subfolder");
        if (subfolder) {
          UiFolders.addSubfolder(kind, subfolder.dataset.folder);
          return true;
        }
        const moveTo = event.target.closest("button.move-folder-to");
        if (moveTo) {
          UiFolders.openMoveDialog(kind, moveTo.dataset.folder);
          return true;
        }
        const move = event.target.closest("button.move-folder");
        if (move) {
          UiFolders.move(kind, move.dataset.folder, Number(move.dataset.step));
          return true;
        }
        const rename = event.target.closest("button.rename-folder");
        if (rename) {
          UiFolders.rename(kind, rename.dataset.folder);
          return true;
        }
        const duplicate = event.target.closest("button.duplicate-folder");
        if (duplicate) {
          UiFolders.duplicate(kind, duplicate.dataset.folder);
          return true;
        }
        const remove = event.target.closest("button.delete-folder");
        if (remove) {
          UiFolders.remove(kind, remove.dataset.folder);
          return true;
        }
        // Anywhere else in the header folds (or unfolds) the folder, but never
        // while renaming it: the name is an input then.
        if (!event.target.closest("input")) {
          UiFolders.toggle(kind, header.dataset.folder);
          return true;
        }
        return false;
      },

      /** Folds every folder of that kind, or unfolds them all when they are
       *  every one folded already. */
      toggleAll(kind) {
        const names = Model.foldersOf(Store.project, kind);
        if (names.length === 0) {
          return;
        }
        const all = names.concat([""]);
        const everythingFolded = all.every((name) => Model.isFolded(Store.project, name, kind));
        all.forEach((name) => {
          if (everythingFolded) {
            Model.unfoldFolder(Store.project, name, kind);
          } else {
            Model.foldFolder(Store.project, name, kind);
          }
        });
        UiProject.markDirty();
        UiFolders.applyCollapsed(kind);
        setStatus(I18n.t(everythingFolded ? "folders.unfoldedAll" : "folders.foldedAll"));
      },

      /** Folds an unfolded folder and the other way round. The state travels in
       *  the project, so the file remembers which folders are folded. */
      toggle(kind, name) {
        const result = Model.isFolded(Store.project, name, kind)
          ? Model.unfoldFolder(Store.project, name, kind)
          : Model.foldFolder(Store.project, name, kind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiFolders.applyCollapsed(kind);
      },

      /** Paints the folded state on the list on screen: the items of a folded
       *  folder are hidden and its header shows the arrow and the label of the
       *  action it offers. */
      applyCollapsed(kind) {
        const spec = UiFolders.KIND[kind];
        const list = UiFolders.listOf(kind);
        const folded = new Set(Model.foldedOf(Store.project, kind));
        const parents = Model.folderParentsOf(Store.project, kind);
        const hiddenByAncestor = (name) => {
          const seen = new Set();
          let parent = parents[name];
          while (parent && !seen.has(parent)) {
            if (folded.has(parent)) {
              return true;
            }
            seen.add(parent);
            parent = parents[parent];
          }
          return false;
        };
        list.querySelectorAll("li[data-name]").forEach((item) => {
          const folder = item.dataset.folder || "";
          item.hidden = folded.has(folder) || hiddenByAncestor(folder);
        });
        list.querySelectorAll("li.folder").forEach((header) => {
          const name = header.dataset.folder;
          if (name === undefined) {
            return;
          }
          const isFolded = folded.has(name);
          header.hidden = hiddenByAncestor(name);
          header.classList.toggle("folder-collapsed", isFolded);
          const toggle = header.querySelector("button.folder-toggle");
          if (!toggle) {
            return;
          }
          const label = I18n.t(isFolded ? "folders.expand" : "folders.collapse",
            { name: name || I18n.t("folders.noFolder") });
          toggle.replaceChildren(Ui.icon(isFolded ? "chevron-right" : "chevron-down"));
          toggle.title = label;
          toggle.setAttribute("aria-label", label);
          toggle.setAttribute("aria-expanded", isFolded ? "false" : "true");
        });
        // The panel header offers to fold everything, and to unfold it again
        // when there is nothing left to fold.
        const button = document.getElementById(spec.foldAll);
        const names = Model.foldersOf(Store.project, kind);
        const everythingFolded = names.length > 0 && names.concat([""]).every((name) => folded.has(name));
        const allLabel = I18n.t(everythingFolded ? "folders.unfoldAll" : "folders.foldAll");
        button.hidden = names.length === 0;
        button.replaceChildren(Ui.icon(everythingFolded ? "chevron-double-down" : "chevron-double-up"));
        button.title = allLabel;
        button.setAttribute("aria-label", allLabel);
      },

      /** Paints a list of the sidebar: a header per folder of that kind, its
       *  items under it and, at the end, the ones that are in no folder (which
       *  is also the place to drop one to take it out of its folder). */
      render(kind, list, itemFactory) {
        const folders = Model.foldersOf(Store.project, kind);
        const tree = Model.foldersInDisplayOrder(Store.project, kind);
        const counts = Model.folderCounts(Store.project, kind);
        const totals = Model.folderTotals(Store.project, kind);
        // One pass over the list fills the group of every folder and the group
        // without folder. The previous version filtered the whole list once per
        // folder and once more for the items without one, which was quadratic
        // on the number of queries; the item of an unknown folder is left out,
        // exactly as before.
        const groups = new Map(folders.map((name) => [name, []]));
        const none = [];
        Store.project[Model.groupOf(kind).items].forEach((item) => {
          const folder = item.folder || null;
          if (!folder) {
            none.push(item);
          } else if (groups.has(folder)) {
            groups.get(folder).push(item);
          }
        });
        // The list is built off-screen and attached once: appending every row
        // of a long list to the page forces a style and layout pass per row.
        const fragment = document.createDocumentFragment();
        const paint = (items, folder, depth) => {
          items.forEach((item, index) => {
            const row = itemFactory(item, folder, { position: index, total: items.length });
            row.dataset.depth = String(depth);
            row.style.setProperty("--folder-depth", String(depth));
            fragment.appendChild(row);
          });
        };
        tree.forEach((node) => {
          const items = groups.get(node.name) || [];
          const hasChildren = Model.childFoldersOf(Store.project, node.name, kind).length > 0;
          const count = hasChildren ? (totals.get(node.name) || 0) : (counts.counts.get(node.name) || 0);
          const direct = counts.counts.get(node.name) || 0;
          fragment.appendChild(UiFolders.header(kind, node.name, count, node.depth, direct));
          paint(items, node.name, node.depth);
        });
        // Without any folder the items are listed as they always were, with no
        // «no folder» group; with folders, that header is also the target to
        // drop an item out of its folder.
        if (folders.length > 0) {
          fragment.appendChild(UiFolders.header(kind, "", counts.none, 0, counts.none));
        }
        paint(none, "", 0);
        list.textContent = "";
        list.appendChild(fragment);
        UiFolders.applyCollapsed(kind);
      },

      /** Drag and drop of an item or a folder of that list onto a folder.
       *  Pointer events, like the sidebar handle: it works with mouse, pen and
       *  touch. */
      bindDrag(kind) {
        const list = UiFolders.listOf(kind);
        const THRESHOLD = 4;
        let pending = null;
        const clearMarks = () => {
          list.querySelectorAll("li.folder.drop-target").forEach((item) => item.classList.remove("drop-target"));
        };
        const stop = () => {
          if (pending) {
            pending.item.classList.remove("dragging");
          }
          clearMarks();
          pending = null;
        };
        list.addEventListener("pointerdown", (event) => {
          const row = event.target.closest("li[data-name]");
          const header = event.target.closest("li.folder");
          const source = row || header;
          if (!source || event.button !== 0) {
            return;
          }
          // A button or the name input of a header keeps its own action.
          if (!row && event.target.closest("button, input")) {
            return;
          }
          const isFolder = !row && header !== null && header.dataset.folder !== undefined
            && header.dataset.folder !== "";
          pending = {
            item: source,
            folderDrag: isFolder,
            name: isFolder ? header.dataset.folder : row.dataset.name,
            x: event.clientX,
            y: event.clientY,
            dragging: false,
            target: null,
          };
        });
        document.addEventListener("pointermove", (event) => {
          if (!pending) {
            return;
          }
          if (!pending.dragging) {
            // A short movement is still a click: only past the threshold does
            // the drag start (so selecting an item keeps working).
            if (Math.abs(event.clientX - pending.x) < THRESHOLD && Math.abs(event.clientY - pending.y) < THRESHOLD) {
              return;
            }
            pending.dragging = true;
            pending.item.classList.add("dragging");
          }
          let target = UiFolders.folderAt(kind, event.clientX, event.clientY);
          if (target) {
            const current = pending.folderDrag
              ? pending.name
              : (pending.item.dataset.folder || "");
            if (target.dataset.folder === current) {
              target = null;
            } else if (pending.folderDrag) {
              const check = Model.canSetFolderParent(
                Store.project, pending.name, target.dataset.folder || null, kind,
              );
              if (!check.ok || Model.parentOf(Store.project, pending.name, kind) === (target.dataset.folder || null)) {
                target = null;
              }
            }
          }
          clearMarks();
          pending.target = target;
          if (pending.target) {
            pending.target.classList.add("drop-target");
          }
        });
        document.addEventListener("pointerup", () => {
          if (!pending) {
            return;
          }
          const target = pending.target;
          const dragging = pending.dragging;
          const folderDrag = pending.folderDrag;
          const sourceName = pending.name;
          const itemName = folderDrag ? "" : pending.item.dataset.name;
          const dataKind = folderDrag ? "" : pending.item.dataset.kind;
          const itemKind = dataKind === "query" ? "queries" : (dataKind === "script" ? "scripts" : kind);
          stop();
          if (!dragging || !target) {
            return;
          }
          if (folderDrag) {
            // The click that follows the pointer is the one of the drag, not a
            // request to fold the header.
            UiFolders.suppressClick = true;
            setTimeout(() => { UiFolders.suppressClick = false; }, 0);
            UiFolders.dropFolderTo(kind, target.dataset.folder, sourceName);
            return;
          }
          UiFolders.dropItemTo(kind, target.dataset.folder, itemName, itemKind);
        });
        document.addEventListener("pointercancel", stop);
        document.addEventListener("keydown", (event) => {
          if (event.key === "Escape" && pending) {
            stop();
          }
        });
      },

      /** Folder of that list under a point of the screen (null when there is
       *  none: dropping outside a folder changes nothing). */
      folderAt(kind, x, y) {
        const element = document.elementFromPoint(x, y);
        if (!element) {
          return null;
        }
        const header = element.closest("li.folder");
        if (!header || header.dataset.folder === undefined || !UiFolders.listOf(kind).contains(header)) {
          return null;
        }
        return header;
      },

      /** Moves an item into the folder it was dropped on; "" takes it out of
       *  every folder. */
      dropItemTo(kind, folder, itemName, itemKind) {
        const targetKind = itemKind || kind;
        const result = Model.moveToFolder(Store.project, itemName, folder || null, targetKind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(kind);
        setStatus(folder
          ? I18n.t(UiFolders.KIND[kind].moved, { name: itemName, folder: folder })
          : I18n.t(UiFolders.KIND[kind].unfolder, { name: itemName }));
      },

      /** Moves a folder into the folder it was dropped on; "" promotes it to
       *  the top level. */
      dropFolderTo(kind, folder, folderName) {
        const result = Model.setFolderParent(Store.project, folderName, folder || null, kind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(kind);
        setStatus(folder
          ? I18n.t("folders.movedTo", { name: folderName, parent: folder })
          : I18n.t("folders.movedToTop", { name: folderName }));
      },

      /** Fills the drop-down of the folders of that list for the item of that
       *  kind that is open in its editor. */
      fillEditorOptions(kind) {
        const spec = UiFolders.KIND[kind];
        const item = UiFolders.activeItem(kind);
        UiFolders.fillFolderSelect(spec, item, kind);
      },

      /** Fills the drop-down of the folders of that list: «no folder» first and
       *  then every folder, so the item can be moved by choosing one. */
      fillFolderSelect(spec, item, kind) {
        const select = document.getElementById(spec.field);
        select.textContent = "";
        const none = document.createElement("option");
        none.value = "";
        none.textContent = I18n.t("folders.noFolder");
        select.appendChild(none);
        Model.foldersInDisplayOrder(Store.project, kind).forEach((node) => {
          const option = document.createElement("option");
          option.value = node.name;
          option.textContent = node.depth === 0
            ? node.name
            : `${"\u00A0\u00A0".repeat(node.depth)}${Model.folderPath(Store.project, node.name, kind)}`;
          select.appendChild(option);
        });
        select.value = item && item.folder ? item.folder : "";
      },

      /** Saves the folder chosen in the editor: an empty value takes the item
       *  out of every folder. New folders are created with the add folder button. */
      commitEditorFolder(kind) {
        const spec = UiFolders.KIND[kind];
        const input = document.getElementById(spec.field);
        const item = UiFolders.activeItem(kind);
        const name = input.value.trim();
        if (!item || (item.folder || "") === name) {
          UiFolders.fillEditorOptions(kind);
          return;
        }
        const result = Model.moveToFolder(Store.project, item.name, name, kind);
        if (!result.ok) {
          setStatus(result.error);
          UiFolders.fillEditorOptions(kind);
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(kind);
        setStatus(name === ""
          ? I18n.t(spec.unfolder, { name: item.name })
          : I18n.t(spec.moved, { name: item.name, folder: Model.folderPath(Store.project, name, kind) }));
      },

      /** Creates a folder of that kind with a free default name and repaints
       *  the list. */
      add(kind) {
        const taken = Model.foldersOf(Store.project, kind);
        const base = I18n.t("folders.new");
        let name = base;
        let suffix = 2;
        while (taken.includes(name)) {
          name = `${base} ${suffix}`;
          suffix += 1;
        }
        const result = Model.addFolder(Store.project, name, kind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(kind);
        setStatus(I18n.t("folders.created", { name: name }));
      },

      /** Moves a folder of that list one place up (-1) or down (1), so the
       *  order of the sidebar is the order of the project. */
      move(kind, name, step) {
        const result = Model.moveFolder(Store.project, name, step, kind);
        if (!result.ok) {
          if (result.error) {
            setStatus(result.error);
          }
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(kind);
        setStatus(I18n.t("folders.movedMessage", { name: name }));
      },

      /** Duplicates a folder of queries with all its queries (the copy icon). */
      duplicate(kind, name) {
        const result = Model.duplicateFolder(Store.project, name, kind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(kind);
        const message = kind === "objects"
          ? "folders.duplicatedObjects"
          : (kind === "scripts" ? "folders.duplicatedScripts" : "folders.duplicated");
        setStatus(I18n.t(message, {
          name: name, copy: result.folder, count: result.count,
          queries: result.queries || 0, scripts: result.scripts || 0,
        }));
      },

      /** Header of a folder of that list (null when it is not there). */
      headerOf(kind, name) {
        return [...UiFolders.listOf(kind).querySelectorAll("li.folder")]
          .find((item) => item.dataset.folder === name) || null;
      },

      /** Turns the name of a folder into an input: Enter renames it, Escape
       *  leaves it as it was, and a name that is not accepted keeps the old one. */
      rename(kind, name) {
        const header = UiFolders.headerOf(kind, name);
        if (!header) {
          return;
        }
        const input = document.createElement("input");
        input.type = "text";
        input.className = "folder-name";
        input.value = name;
        input.setAttribute("aria-label", I18n.t("folders.rename"));
        header.querySelector(".name").replaceWith(input);
        input.focus();
        input.select();
        let done = false;
        const finish = (commit) => {
          if (done) {
            return;
          }
          done = true;
          if (commit) {
            const clean = input.value.trim();
            const result = Model.renameFolder(Store.project, name, clean, kind);
            if (!result.ok) {
              setStatus(result.error);
            } else if (clean !== name) {
              UiProject.markDirty();
              UiFolders.refresh(kind);
              setStatus(I18n.t("folders.renamedMessage", { name: clean }));
              return;
            }
          }
          UiFolders.refresh(kind);
        };
        input.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            finish(true);
          } else if (event.key === "Escape") {
            event.preventDefault();
            finish(false);
          }
        });
        input.addEventListener("blur", () => finish(true));
      },

      /** Deletes a folder: its items are kept, without a folder. */
      async remove(kind, name) {
        const spec = UiFolders.KIND[kind];
        const total = Model.itemsInFolder(Store.project, name, kind).length;
        const children = Model.childFoldersOf(Store.project, name, kind);
        const message = children.length > 0
          ? I18n.t("folders.confirmDeleteParent", { name: name, count: total, folders: children.length })
          : I18n.t(spec.confirmDelete, { name: name });
        if (!(await Dialogs.confirm(message))) {
          return;
        }
        const result = Model.deleteFolder(Store.project, name, kind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        Ui.renderAll();
        if (kind === "objects") {
          UiFolders.fillEditorOptions("queries");
          UiFolders.fillEditorOptions("scripts");
        } else {
          UiFolders.fillEditorOptions(kind);
        }
        setStatus(I18n.t(spec.deleted, { name: name, count: total }));
      },

      /** Destinations offered by the «move folder» dialog: the top level for
       *  a folder that is not a root and every other folder that accepts it,
       *  at any depth. */
      moveTargets(kind, name) {
        const project = Store.project;
        const targets = [];
        if (Model.parentOf(project, name, kind)) {
          targets.push({ value: "", label: I18n.t("folders.moveToTop") });
        }
        Model.foldersOf(project, kind).forEach((candidate) => {
          if (candidate === name || candidate === Model.parentOf(project, name, kind)) {
            return;
          }
          if (!Model.canSetFolderParent(project, name, candidate, kind).ok) {
            return;
          }
          targets.push({ value: candidate, label: Model.folderPath(project, candidate, kind) });
        });
        return targets;
      },

      /** Creates a subfolder under a folder of any depth with a free default
       *  name. */
      addSubfolder(kind, parent) {
        const taken = new Set(Model.foldersOf(Store.project, kind));
        const base = I18n.t("folders.newSubfolder");
        let name = base;
        let suffix = 2;
        while (taken.has(name)) {
          name = `${base} ${suffix}`;
          suffix += 1;
        }
        const result = Model.addSubfolder(Store.project, parent, name, kind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(kind);
        setStatus(I18n.t("folders.subfolderCreated", { name: name, parent: parent }));
      },

      /** Opens the dialog that moves a folder to the top level or into another
       *  root folder. */
      openMoveDialog(kind, name) {
        const targets = UiFolders.moveTargets(kind, name);
        if (targets.length === 0) {
          return;
        }
        UiFolders.moveDialogState = { kind: kind, name: name };
        const text = document.getElementById("move-folder-text");
        if (text) {
          text.textContent = I18n.t("folders.moveToTip", { name: name });
        }
        const select = document.getElementById("move-folder-target");
        select.textContent = "";
        targets.forEach((target) => {
          const option = document.createElement("option");
          option.value = target.value;
          option.textContent = target.label;
          select.appendChild(option);
        });
        const dialog = document.getElementById("dlg-move-folder");
        if (!dialog.open) {
          dialog.showModal();
        }
      },

      closeMoveDialog() {
        const dialog = document.getElementById("dlg-move-folder");
        if (dialog.open) {
          dialog.close();
        }
        UiFolders.moveDialogState = null;
      },

      confirmMoveDialog() {
        const state = UiFolders.moveDialogState;
        if (!state) {
          return;
        }
        const select = document.getElementById("move-folder-target");
        const target = select.value;
        const result = Model.setFolderParent(Store.project, state.name, target, state.kind);
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiFolders.refresh(state.kind);
        UiFolders.closeMoveDialog();
        setStatus(target === ""
          ? I18n.t("folders.movedToTop", { name: state.name })
          : I18n.t("folders.movedTo", { name: state.name, parent: target }));
      },

      /** Header of a folder: the arrow that folds it, its name, how many items
       *  it holds and its actions. The empty name is the «no folder» group,
       *  which has no name of its own. */
      header(kind, name, count, depth = 0, direct = count) {
        const spec = UiFolders.KIND[kind];
        const item = document.createElement("li");
        item.className = depth > 0 ? "folder subfolder" : "folder";
        item.dataset.folder = name;
        item.dataset.depth = String(depth);
        item.style.setProperty("--folder-depth", String(depth));
        item.setAttribute("aria-level", String(depth + 1));
        const parent = Model.parentOf(Store.project, name, kind);
        if (parent) {
          item.dataset.parent = parent;
        }
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "folder-toggle";
        toggle.dataset.folder = name;
        toggle.setAttribute("aria-expanded", "true");
        item.appendChild(toggle);
        const label = document.createElement("span");
        label.className = "name";
        label.textContent = name || I18n.t("folders.noFolder");
        item.appendChild(label);
        const number = document.createElement("span");
        number.className = "count";
        number.textContent = String(count);
        const hasChildren = name !== "" && Model.childFoldersOf(Store.project, name, kind).length > 0;
        number.title = hasChildren
          ? I18n.t("folders.totalCount", { total: count, direct: direct })
          : I18n.t(spec.count, { count: count });
        item.appendChild(number);
        if (name !== "") {
          // The arrows change the place of the folder among its siblings: the
          // first one cannot go up and the last one cannot go down.
          const siblings = Model.siblingFoldersOf(Store.project, name, kind);
          const position = siblings.indexOf(name);
          if (kind === "queries" || kind === "scripts" || kind === "objects") {
            const subfolder = document.createElement("button");
            subfolder.type = "button";
            subfolder.className = "panel-action add-subfolder";
            subfolder.appendChild(Ui.icon("folder-add"));
            subfolder.dataset.folder = name;
            subfolder.title = I18n.t("folders.addSubfolderTip", { name: name });
            subfolder.setAttribute("aria-label", subfolder.title);
            item.appendChild(subfolder);
          }
          const targets = UiFolders.moveTargets(kind, name);
          if (targets.length > 0) {
            const moveTo = document.createElement("button");
            moveTo.type = "button";
            moveTo.className = "panel-action move-folder-to";
            moveTo.appendChild(Ui.icon("exchange"));
            moveTo.dataset.folder = name;
            moveTo.title = I18n.t("folders.moveToTip", { name: name });
            moveTo.setAttribute("aria-label", moveTo.title);
            item.appendChild(moveTo);
          }
          const up = document.createElement("button");
          up.type = "button";
          up.className = "panel-action move-folder";
          up.appendChild(Ui.icon("chevron-up"));
          up.dataset.folder = name;
          up.dataset.step = "-1";
          up.title = I18n.t("folders.moveUpTip", { name: name });
          up.setAttribute("aria-label", up.title);
          up.disabled = position <= 0;
          item.appendChild(up);
          const down = document.createElement("button");
          down.type = "button";
          down.className = "panel-action move-folder";
          down.appendChild(Ui.icon("chevron-down"));
          down.dataset.folder = name;
          down.dataset.step = "1";
          down.title = I18n.t("folders.moveDownTip", { name: name });
          down.setAttribute("aria-label", down.title);
          down.disabled = position < 0 || position >= siblings.length - 1;
          item.appendChild(down);
          if (kind === "queries" || kind === "scripts" || kind === "objects") {
            const duplicate = document.createElement("button");
            duplicate.type = "button";
            duplicate.className = "panel-action duplicate-folder";
            duplicate.appendChild(Ui.icon("copy"));
            duplicate.title = I18n.t(
              kind === "objects"
                ? "folders.duplicateObjectsTip"
                : (kind === "scripts" ? "folders.duplicateScriptsTip" : "folders.duplicateTip"),
              { name: name },
            );
            duplicate.setAttribute("aria-label", duplicate.title);
            duplicate.dataset.folder = name;
            item.appendChild(duplicate);
          }
          const rename = document.createElement("button");
          rename.type = "button";
          rename.className = "panel-action rename-folder";
          rename.appendChild(Ui.icon("edit"));
          rename.title = I18n.t("folders.renameTip", { name: name });
          rename.setAttribute("aria-label", rename.title);
          rename.dataset.folder = name;
          item.appendChild(rename);
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "panel-action delete-folder";
          remove.appendChild(Ui.icon("trash"));
          remove.title = I18n.t("folders.deleteTip", { name: name });
          remove.setAttribute("aria-label", remove.title);
          remove.dataset.folder = name;
          item.appendChild(remove);
        }
        return item;
      },
    };

