/* datilandia · ui · 03-relations (index.html 22154-22528) */
"use strict";

    /* =====================================================================
       6c · RELATIONSHIP MATRIX
       Matrix view: the project tables across rows and columns; in the
       crossing cell, the foreign keys of the row table that point to the
       column table and the queries that cite both tables.
       ===================================================================== */

    const UiRelations = {
      /** Repaints the matrix only when it is the view on screen. */
      renderIfVisible() {
        if (Ui.state.view === "relations") {
          UiRelations.render();
        }
      },

      /** Opens the matrix view. */
      show() {
        Ui.showView("relations");
        setStatus(I18n.t("relations.status", { tables: Store.project.tables.length, keys: UiRelations.countRelations(), queries: Store.project.queries.length }));
      },

      /** Wires the sidebar link and the reminder window. */
      bind() {
        document.getElementById("btn-relations").addEventListener("click", () => UiRelations.show());
        document.getElementById("btn-ver-relations").addEventListener("click", () => UiRelations.openDialog());
        document.getElementById("btn-close-relations").addEventListener("click", () => UiRelations.closeDialog());
        document.getElementById("dlg-relations").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiRelations.closeDialog();
          }
        });
      },

      /** Key of a directed pair of tables: source → target. */
      pairKey(origin, target) {
        return `${origin}\u0000${target}`;
      },

      /** Map "source→target" → foreign keys [{field, targetField}]. */
      relationsMap() {
        const map = new Map();
        Store.project.tables.forEach((table) => {
          table.fields.forEach((field) => {
            if (!field.references) {
              return;
            }
            const key = UiRelations.pairKey(table.name, field.references.table);
            if (!map.has(key)) {
              map.set(key, []);
            }
            map.get(key).push({ field: field.name, fieldTarget: field.references.field });
          });
        });
        return map;
      },

      /** Total number of foreign keys of the project. */
      countRelations() {
        return Model.projectStats(Store.project).references;
      },

      /** The seven figures of a foreign key, counting **rows** of both tables:
       *  rows of the source whose key is null, whose key finds no target row or
       *  that find their target row, and rows of the target that no source
       *  points to, that one or more point to, that exactly one points to or
       *  that several point to. */
      statsField(origin, fieldOrigin, target, fieldTarget) {
        const total = { nullTarget: 0, orphanTarget: 0, withTarget: 0, withoutOrigin: 0, withOrigin: 0, oneOrigin: 0, severalOrigins: 0 };
        const values = new Set();
        target.rows.forEach((row) => {
          const value = row[fieldTarget];
          if (value !== null && value !== undefined) {
            values.add(value);
          }
        });
        const cuenta = new Map();
        origin.rows.forEach((row) => {
          const value = row[fieldOrigin];
          if (value === null || value === undefined) {
            // The key is missing: it points nowhere.
            total.nullTarget += 1;
          } else if (values.has(value)) {
            total.withTarget += 1;
            cuenta.set(value, (cuenta.get(value) || 0) + 1);
          } else {
            // The key has a value but no row of the target carries it.
            total.orphanTarget += 1;
          }
        });
        target.rows.forEach((row) => {
          const n = cuenta.get(row[fieldTarget]) || 0;
          if (n === 0) {
            total.withoutOrigin += 1;
          } else {
            total.withOrigin += 1;
          }
          if (n === 1) {
            total.oneOrigin += 1;
          }
          if (n > 1) {
            total.severalOrigins += 1;
          }
        });
        return total;
      },

      /** The seven figures, in order. Each one knows how to name itself in short
       *  (for the generated query name) and how to explain itself with the
       *  names of the two tables of the crossing: source = row table,
       *  target = column table. The first three count rows of the **source**
       *  (those whose key is null, whose key finds no target row, or that find
       *  their target row) and the last four rows of the **target** (which some
       *  source points to, which exactly one points to, or which several point
       *  to). */
      Figures: [
        {
          key: "nullTarget",
          name: (o) => I18n.t("relations.figureNullTargetName", { table: o }),
          text: (o, d) => I18n.t("relations.figureNullTargetText", { origin: o, target: d }),
        },
        {
          key: "orphanTarget",
          name: (o) => I18n.t("relations.figureOrphanTargetName", { table: o }),
          text: (o, d) => I18n.t("relations.figureOrphanTargetText", { origin: o, target: d }),
        },
        {
          key: "withTarget",
          name: (o) => I18n.t("relations.figureWithTargetName", { table: o }),
          text: (o, d) => I18n.t("relations.figureWithTargetText", { origin: o, target: d }),
        },
        {
          key: "withoutOrigin",
          name: (o, d) => I18n.t("relations.figureNoSourceName", { table: d }),
          text: (o, d) => I18n.t("relations.figureNoSourceText", { target: d, origin: o }),
        },
        {
          key: "withOrigin",
          name: (o, d) => I18n.t("relations.figureWithSourceName", { table: d }),
          text: (o, d) => I18n.t("relations.figureWithSourceText", { target: d, origin: o }),
        },
        {
          key: "oneOrigin",
          name: (o, d) => I18n.t("relations.figureOneSourceName", { table: d }),
          text: (o, d) => I18n.t("relations.figureOneSourceText", { target: d, origin: o }),
        },
        {
          key: "severalOrigins",
          name: (o, d) => I18n.t("relations.figureManySourcesName", { table: d }),
          text: (o, d) => I18n.t("relations.figureManySourcesText", { target: d, origin: o }),
        },
      ],

      /** SQL that proves one of the seven figures of a foreign key: it returns
       *  exactly the rows that were counted. */
      proofSql(origin, fieldOrigin, target, fieldTarget, indice) {
        const ident = Utils.sqlIdentifier;
        const on = `o.${ident(fieldOrigin)} = d.${ident(fieldTarget)}`;
        const hijo = `${ident(origin.name)} AS o`;
        const padre = `${ident(target.name)} AS d`;
        // The star of the «exactly one origin» query returns every target
        // field, so every one of them has to be a grouping key: grouping by
        // the key alone would be rejected (the other fields would be
        // arbitrary). Targets are identified by their key, so grouping by all
        // their fields keeps one row per target.
        const groupedTarget = target.fields.length > 0
          ? target.fields.map((field) => `d.${ident(field.name)}`).join(", ")
          : `d.${ident(fieldTarget)}`;
        const queries = [
          `SELECT o.* FROM ${hijo} LEFT JOIN ${padre} ON ${on} WHERE o.${ident(fieldOrigin)} IS NULL`,
          `SELECT o.* FROM ${hijo} LEFT JOIN ${padre} ON ${on} WHERE o.${ident(fieldOrigin)} IS NOT NULL AND d.${ident(fieldTarget)} IS NULL`,
          `SELECT o.* FROM ${hijo} INNER JOIN ${padre} ON ${on}`,
          `SELECT d.* FROM ${padre} LEFT JOIN ${hijo} ON ${on} WHERE o.${ident(fieldOrigin)} IS NULL`,
          `SELECT DISTINCT d.* FROM ${padre} INNER JOIN ${hijo} ON ${on}`,
          `SELECT d.* FROM ${padre} INNER JOIN ${hijo} ON ${on} GROUP BY ${groupedTarget} HAVING COUNT(*) = 1`,
          `SELECT d.${ident(fieldTarget)}, COUNT(*) AS origins FROM ${padre} INNER JOIN ${hijo} ON ${on} GROUP BY d.${ident(fieldTarget)} HAVING COUNT(*) > 1`,
        ];
        return queries[indice];
      },

      /** What each figure of the encoded line of a cell means. */
      statsLegend() {
        return I18n.t("relations.figuresLegend");
      },

      /** The figures line of a foreign key: the seven numbers separated by «|»;
       *  with links (the view), every number greater than 0 generates the query
       *  that returns those rows. */
      buildFigures(row, column, key, withEnlaces) {
        const values = UiRelations.statsField(row, key.field, column, key.fieldTarget);
        const contenedor = document.createElement("div");
        contenedor.className = "figures";
        UiRelations.Figures.forEach((item, indice) => {
          if (indice > 0) {
            contenedor.appendChild(document.createTextNode("|"));
          }
          const value = values[item.key];
          if (!withEnlaces || value === 0) {
            contenedor.appendChild(document.createTextNode(String(value)));
            return;
          }
          const link = document.createElement("button");
          link.type = "button";
          link.className = "figure";
          link.textContent = String(value);
          link.title = I18n.t("relations.figureTip", { rows: Utils.rowsText(value), figure: item.text(row.name, column.name), source: key.field, target: key.fieldTarget });
          link.addEventListener("click", () => UiRelations.explainFigure(row, key.field, column, key.fieldTarget, indice));
          contenedor.appendChild(link);
        });
        return contenedor;
      },

      /** Generates (or reuses) the query that proves a figure of a cell, selects
       *  it in the editor and runs it to see those rows. */
      explainFigure(origin, fieldOrigin, target, fieldTarget, indice) {
        const item = UiRelations.Figures[indice];
        const cuantas = UiRelations.statsField(origin, fieldOrigin, target, fieldTarget)[item.key];
        const sql = UiRelations.proofSql(origin, fieldOrigin, target, fieldTarget, indice);
        const rows = Utils.rowsText(cuantas);
        const name = `${origin.name}→${target.name} · ${item.name(origin.name, target.name)}`;
        const description = I18n.t("relations.figureDescription", { rows: rows, figure: item.text(origin.name, target.name), origin: origin.name, target: target.name, source: fieldOrigin, targetField: fieldTarget });
        UiQueries.openGenerated(name, description, sql);
        setStatus(I18n.t("relations.figureStatus", { name: name, rows: rows }));
      },

      /** Index table → names of the queries that cite it. */
      queryUsage() {
        const usage = new Map();
        Store.project.tables.forEach((table) => {
          usage.set(table.name, SqlRename.queriesUsingTable(Store.project, table.name));
        });
        return usage;
      },

      /** Queries that cite both tables at once. */
      sharedQueries(left, right, usage) {
        const otras = new Set(usage.get(right.name) || []);
        return (usage.get(left.name) || []).filter((name) => otras.has(name));
      },

      /** Does the row table come before the column table in the project? */
      isFirstPairCell(row, column) {
        const tables = Store.project.tables;
        return tables.indexOf(row) < tables.indexOf(column);
      },

      /** Opens the modal window with the relationship matrix (no queries). */
      openDialog() {
        const total = Store.project.tables.length;
        document.getElementById("dlg-relations-info").textContent = total === 0
          ? I18n.t("misc.noTablesInProject")
          : I18n.t("relations.infoDialog", { tables: total, keys: UiRelations.countRelations() });
        document.getElementById("dlg-relations-leyenda-figures").textContent = UiRelations.statsLegend();
        UiRelations.renderMatrix(document.getElementById("table-relations-dlg"), false);
        const dialog = document.getElementById("dlg-relations");
        if (!dialog.open) {
          dialog.showModal();
        }
        setStatus(I18n.t("relations.statusDialog"));
      },

      /** Closes the relationships modal window. */
      closeDialog() {
        const dialog = document.getElementById("dlg-relations");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Paints the matrix of the view, with the query count. */
      render() {
        UiRelations.renderMatrix(document.getElementById("table-relations"), true);
        const total = Store.project.tables.length;
        document.getElementById("relations-info").textContent = total === 0
          ? I18n.t("misc.noTablesInProject")
          : I18n.t("relations.infoView", { tables: total, keys: UiRelations.countRelations(), queries: Store.project.queries.length });
        document.getElementById("relations-leyenda-figures").textContent = UiRelations.statsLegend();
        document.getElementById("relations-leyenda").textContent = I18n.t("relations.legend");
      },

      /** Table name as a link: closes the reminder window, if open, and opens
       *  the table. */
      tableLink(table) {
        const link = document.createElement("button");
        link.type = "button";
        link.className = "link-table";
        link.textContent = table.name;
        link.title = I18n.t("relations.openTableTip", { name: table.name });
        link.addEventListener("click", (event) => {
          event.stopPropagation();
          UiRelations.closeDialog();
          Ui.selectTable(table.name);
        });
        return link;
      },

      /** Paints the table matrix in a <table>. With withQueries it adds the
       *  query count of each pair; without it, it is the reminder of the
       *  foreign keys (the window of the query editor). */
      renderMatrix(grid, withQueries) {
        grid.textContent = "";
        const tables = Store.project.tables;
        const relations = UiRelations.relationsMap();
        const usage = withQueries ? UiRelations.queryUsage() : new Map();

        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        const corner = document.createElement("th");
        corner.className = "esquina";
        corner.textContent = I18n.t("relations.corner");
        headRow.appendChild(corner);
        tables.forEach((table) => {
          const th = document.createElement("th");
          th.appendChild(UiRelations.tableLink(table));
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);

        const body = document.createElement("tbody");
        tables.forEach((row) => {
          const tr = document.createElement("tr");
          const rowHeader = document.createElement("th");
          rowHeader.className = "row";
          rowHeader.appendChild(UiRelations.tableLink(row));
          tr.appendChild(rowHeader);
          tables.forEach((column) => {
            tr.appendChild(UiRelations.buildCell(row, column, relations, usage, withQueries));
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
      },

      /** Crossing cell (row, column). */
      buildCell(row, column, relations, usage, withEnlaces) {
        const td = document.createElement("td");
        td.className = "cell";
        td.dataset.row = row.name;
        td.dataset.column = column.name;
        const keys = relations.get(UiRelations.pairKey(row.name, column.name)) || [];
        const queries = row === column ? [] : UiRelations.sharedQueries(row, column, usage);
        // The query count of a pair is shown once: in the cell of the table
        // that defines the foreign key (child → parent) or, when there are keys
        // in both directions or in none, in the cell of the table that comes
        // first in the project.
        const keyAqui = keys.length > 0;
        const keyAlli = (relations.get(UiRelations.pairKey(column.name, row.name)) || []).length > 0;
        const showQueries = queries.length > 0
          && (keyAqui !== keyAlli ? keyAqui : UiRelations.isFirstPairCell(row, column));
        if (!keyAqui && !showQueries) {
          td.classList.add("vacia");
          td.textContent = "·";
          return td;
        }
        if (keyAqui) {
          td.classList.add("with-relation");
          keys.forEach((key) => {
            const line = document.createElement("div");
            line.className = "rel";
            line.textContent = `${key.field} → ${key.fieldTarget}`;
            td.appendChild(line);
            td.appendChild(UiRelations.buildFigures(row, column, key, withEnlaces));
          });
        }
        if (showQueries) {
          const line = document.createElement("div");
          line.className = keyAqui ? "queries" : "queries suelta";
          line.textContent = I18n.t("relations.queriesCount", { count: queries.length });
          line.title = I18n.t("relations.queriesTip", { left: row.name, right: column.name, count: queries.length, names: queries.join("\n") });
          td.appendChild(line);
        }
        return td;
      },
    };

