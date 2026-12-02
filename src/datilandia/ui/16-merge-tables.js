/* datilandia · ui · 16-merge-tables (index.html 27112-27237) */
"use strict";

    /* =====================================================================
       8c · MERGE TABLES
       Creates a new table joining the fields and rows of several tables.
       ===================================================================== */

    const UiMergeTables = {
      /** Wires the button of the table view and the window controls. */
      bind() {
        document.getElementById("btn-merge-tables").addEventListener("click", () => UiMergeTables.open());
        document.getElementById("btn-close-merge").addEventListener("click", () => UiMergeTables.close());
        document.getElementById("btn-merge-cancel").addEventListener("click", () => UiMergeTables.close());
        document.getElementById("btn-merge-apply").addEventListener("click", () => UiMergeTables.apply());
        document.getElementById("merge-select-all").addEventListener("change", (event) => {
          UiMergeTables.checkboxes().forEach((box) => {
            box.checked = event.target.checked;
          });
          UiMergeTables.updateCount();
        });
        document.getElementById("merge-list").addEventListener("change", () => UiMergeTables.updateCount());
        document.getElementById("dlg-merge-tables").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiMergeTables.close();
          }
        });
      },

      /** Checkboxes of the tables, in project order. */
      checkboxes() {
        return Array.from(document.querySelectorAll("#merge-list input[type=checkbox]"));
      },

      /** Opens the window with the tables of the project. */
      open() {
        const list = document.getElementById("merge-list");
        list.textContent = "";
        const tables = Store.project.tables;
        if (tables.length === 0) {
          const empty = document.createElement("div");
          empty.className = "muted";
          empty.textContent = I18n.t("merge.noTables");
          list.appendChild(empty);
        } else {
          tables.forEach((table) => {
            const label = document.createElement("label");
            label.className = "merge-item";
            const box = document.createElement("input");
            box.type = "checkbox";
            box.value = table.name;
            const name = document.createElement("span");
            name.className = "merge-item-name mono";
            name.textContent = table.name;
            const meta = document.createElement("span");
            meta.className = "merge-item-meta";
            meta.textContent = I18n.t("merge.tableMeta", { rows: table.rows.length, fields: table.fields.length });
            label.append(box, name, meta);
            list.appendChild(label);
          });
        }
        document.getElementById("merge-name").value = "";
        document.getElementById("merge-select-all").checked = false;
        UiMergeTables.updateCount();
        const dialog = document.getElementById("dlg-merge-tables");
        if (!dialog.open) {
          dialog.showModal();
        }
        document.getElementById("merge-name").focus();
        setStatus(I18n.t("merge.status"));
      },

      /** Updates the number of selected tables and the state of the button. */
      updateCount() {
        const selected = UiMergeTables.checkboxes().filter((box) => box.checked).length;
        document.getElementById("merge-count").textContent = I18n.t("merge.selectedCount", { count: selected });
        document.getElementById("btn-merge-apply").disabled = selected < 2;
      },

      /** Closes the window when it is open. */
      close() {
        const dialog = document.getElementById("dlg-merge-tables");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Tables chosen in the list, in the order of the list. */
      chosenTables() {
        return UiMergeTables.checkboxes()
          .filter((box) => box.checked)
          .map((box) => Model.findTable(Store.project, box.value))
          .filter(Boolean);
      },

      /** Creates the merged table with the chosen tables. */
      async apply() {
        const input = document.getElementById("merge-name");
        const name = Utils.slugify(input.value);
        if (!name) {
          await Dialogs.alert(I18n.t("merge.nameRequired"));
          input.focus();
          return;
        }
        if (Model.findTable(Store.project, name)) {
          await Dialogs.alert(I18n.t("merge.tableExists", { name: name }));
          input.focus();
          return;
        }
        const chosen = UiMergeTables.chosenTables();
        if (chosen.length < 2) {
          await Dialogs.alert(I18n.t("merge.selectAtLeastTwo"));
          return;
        }
        if (!chosen.some((table) => table.fields.length > 0)) {
          await Dialogs.alert(I18n.t("merge.noFields"));
          return;
        }
        await Busy.run(I18n.t("busy.mergingTables"), () => {
          const table = Model.mergeTables(name, chosen);
          Store.project.tables.push(table);
          UiProject.markDirty();
          UiMergeTables.close();
          Ui.selectTable(name);
          setStatus(I18n.t("merge.done", { name: name, tables: chosen.length, rows: table.rows.length, fields: table.fields.length }));
        });
      },
    };

