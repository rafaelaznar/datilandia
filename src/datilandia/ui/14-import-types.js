/* datilandia · ui · 14-import-types (index.html 26665-26830) */
"use strict";

    /* =====================================================================
       8b · IMPORT COLUMN TYPES
       Window with the type of each column of the data being imported: it
       holds the operation waiting for that choice and finishes it on «Apply».
       ===================================================================== */

    const UiImportTypes = {
      /** Operation waiting for the types of its columns (null when closed). */
      pending: null,

      /** Wires the window controls. */
      bind() {
        document.getElementById("btn-apply-types").addEventListener("click", () => UiImportTypes.apply());
        document.getElementById("btn-cancel-types").addEventListener("click", () => UiImportTypes.cancel());
        document.getElementById("btn-close-types").addEventListener("click", () => UiImportTypes.cancel());
        document.getElementById("dlg-import-types").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiImportTypes.cancel();
          }
        });
      },

      /** Opens the window for a pending operation:
       *  { fileName, parsed, types, current, note, onApply, onCancel }.
       *  With `current` (the types of the fields of the table) the data is
       *  replacing the rows of that table; without it, it creates a new one. */
      open(pending) {
        UiImportTypes.pending = pending;
        document.getElementById("import-types-file").textContent = pending.fileName;
        const notes = [];
        if (pending.current) {
          notes.push(I18n.t("importTypes.updateNote"));
        }
        if (pending.note) {
          notes.push(pending.note);
        }
        document.getElementById("import-types-note").textContent = notes.join(" ");
        UiImportTypes.render(pending);
        const dialog = document.getElementById("dlg-import-types");
        if (!dialog.open) {
          dialog.showModal();
        }
        const first = document.querySelector("#table-import-types select.column-type");
        if (first) {
          first.focus();
        }
      },

      /** Paints a row per column: its detected type, the type of the field
       *  (when updating), some examples and the type chosen for it. */
      render(pending) {
        const grid = document.getElementById("table-import-types");
        grid.textContent = "";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        const labels = [I18n.t("importTypes.colColumn"), I18n.t("importTypes.colDetected")];
        if (pending.current) {
          labels.push(I18n.t("importTypes.colCurrent"));
        }
        labels.push(I18n.t("importTypes.colSamples"), I18n.t("importTypes.colUse"));
        labels.forEach((label) => {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);

        const body = document.createElement("tbody");
        pending.parsed.fields.forEach((field, index) => {
          const detected = pending.types[index];
          const current = pending.current ? pending.current[index] : null;
          const tr = document.createElement("tr");
          if (current !== null && current !== detected) {
            tr.className = "type-changed";
          }
          const nameCell = document.createElement("td");
          nameCell.className = "column-name mono";
          nameCell.textContent = field.name;
          tr.appendChild(nameCell);
          const detectedCell = document.createElement("td");
          detectedCell.textContent = detected;
          tr.appendChild(detectedCell);
          if (current !== null) {
            const currentCell = document.createElement("td");
            currentCell.textContent = current;
            tr.appendChild(currentCell);
          }
          const samplesCell = document.createElement("td");
          samplesCell.className = "samples";
          samplesCell.textContent = UiImportTypes.samples(pending.parsed, index);
          tr.appendChild(samplesCell);
          const useCell = document.createElement("td");
          const select = document.createElement("select");
          select.className = "column-type";
          select.dataset.index = String(index);
          select.title = I18n.t("importTypes.useTip");
          Model.FIELD_TYPES.forEach((type) => {
            const option = document.createElement("option");
            option.value = type;
            option.textContent = type;
            select.appendChild(option);
          });
          select.value = current === null ? detected : current;
          useCell.appendChild(select);
          tr.appendChild(useCell);
          body.appendChild(tr);
        });
        grid.appendChild(body);
      },

      /** Up to three different values of a column, exactly as they are read. */
      samples(parsed, index) {
        const rawText = parsed.format !== "JSON";
        const field = parsed.fields[index];
        const seen = [];
        parsed.rows.forEach((values) => {
          if (seen.length === 3) {
            return;
          }
          const raw = Array.isArray(values) ? values[index] : values[field.name];
          const text = rawText ? String(raw).trim() : Utils.formatValue(raw);
          const label = text === "" ? "null" : text;
          if (!seen.includes(label)) {
            seen.push(label);
          }
        });
        return seen.join(" · ");
      },

      /** Types chosen in the window, in the order of the columns. */
      chosen() {
        return Array.from(document.querySelectorAll("#table-import-types select.column-type")).map((select) => select.value);
      },

      /** Closes the window. */
      close() {
        const dialog = document.getElementById("dlg-import-types");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Finishes the pending operation with the chosen types. */
      async apply() {
        const pending = UiImportTypes.pending;
        if (!pending) {
          return;
        }
        const types = UiImportTypes.chosen();
        UiImportTypes.pending = null;
        UiImportTypes.close();
        await pending.onApply(types);
      },

      /** Closes the window without touching anything. */
      cancel() {
        const pending = UiImportTypes.pending;
        UiImportTypes.pending = null;
        UiImportTypes.close();
        if (pending && pending.onCancel) {
          pending.onCancel();
        }
      },
    };

