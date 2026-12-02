/* datilandia · ui · 24-dashboard (index.html 29098-29359) */
"use strict";

    /* =====================================================================
       9d · WELCOME DASHBOARD
       The figures of the open project in the cards at the top of the home
       page: every card carries a data-dato with the key Model counts.
       ===================================================================== */

    const UiDashboard = {
      /** Writes in every card the figure of the open project that belongs to it
       *  and fills the detail panels: the largest tables, the test coverage and
       *  how the fields are typed. */
      render() {
        const project = Store.project;
        const figures = Model.projectStats(project);
        const projectName = document.getElementById("dashboard-project-name");
        if (projectName) {
          projectName.textContent = project.name || I18n.t("misc.untitled");
        }
        const version = document.getElementById("dashboard-app-version");
        if (version) {
          version.textContent = APP_VERSION;
        }
        document.querySelectorAll("#view-vacio .dashboard [data-data]").forEach((nodo) => {
          const value = figures[nodo.dataset.data];
          const text = value === null || value === undefined ? "—" : String(value);
          nodo.textContent = `${text}${nodo.dataset.suffix || ""}`;
        });
        UiDashboard.renderFile();
        UiDashboard.renderTopTables(project);
        UiDashboard.renderFieldTypes(project);
        UiDashboard.renderTestCoverage(project, figures);
        UiDashboard.renderStructure(figures);
        UiDashboard.renderUsage(figures);
        UiDashboard.renderParamsAndPivot(figures);
        const qualityNote = document.getElementById("dashboard-quality-note");
        if (qualityNote) {
          qualityNote.hidden = !figures.qualityLimited;
          qualityNote.textContent = figures.qualityLimited
            ? I18n.t("dashboard.qualityLimited", { cells: Model.QUALITY_CELL_LIMIT })
            : "";
        }
      },

      /** File strip: name, size, modification, format, language and load time. */
      renderFile() {
        const list = document.getElementById("dashboard-file");
        if (!list) {
          return;
        }
        list.textContent = "";
        const meta = UiProject.fileMeta;
        const rows = [
          ["dashboard.fileName", meta && meta.name ? meta.name : I18n.t("dashboard.noFile")],
          ["dashboard.fileSize", meta && Number.isFinite(meta.size) ? UiDashboard.formatBytes(meta.size) : "—"],
          ["dashboard.fileModified", meta && Number.isFinite(meta.lastModified) ? UiDashboard.formatDate(meta.lastModified) : "—"],
          ["dashboard.formatVersion", `JSON v${Persistence.VERSION}/v${Persistence.NESTED_VERSION}`],
          ["dashboard.language", I18n.LANGUAGES[I18n.current] || I18n.current],
          ["dashboard.loadTime", meta && Number.isFinite(meta.loadMs) ? `${meta.loadMs} ms` : "—"],
        ];
        rows.forEach(([key, value]) => {
          const item = document.createElement("div");
          item.className = "file-item";
          const name = document.createElement("dt");
          name.textContent = I18n.t(key);
          const detail = document.createElement("dd");
          detail.textContent = value;
          detail.title = value;
          item.appendChild(name);
          item.appendChild(detail);
          list.appendChild(item);
        });
      },

      /** Structure panel: averages and the two extremes of the tables. */
      renderStructure(figures) {
        const list = document.getElementById("dashboard-structure");
        if (!list) {
          return;
        }
        list.textContent = "";
        const largest = figures.largestTable
          ? `${figures.largestTable.name} · ${figures.largestTable.rows}`
          : "—";
        const widest = figures.widestTable
          ? `${figures.widestTable.name} · ${figures.widestTable.fields}`
          : "—";
        [
          ["dashboard.averageRows", String(figures.averageRows)],
          ["dashboard.averageFields", String(figures.averageFields)],
          ["dashboard.largestTable", largest],
          ["dashboard.widestTable", widest],
          ["dashboard.folders", String(figures.folders)],
          ["dashboard.maxDepth", String(figures.maxDependencyDepth)],
        ].forEach(([key, value]) => UiDashboard.metric(list, key, value));
      },

      /** Maintenance panel: what is empty, isolated or has no test or reader. */
      renderUsage(figures) {
        const list = document.getElementById("dashboard-usage");
        if (!list) {
          return;
        }
        list.textContent = "";
        [
          ["dashboard.objectsWithoutTest", String(figures.objectsWithoutTest)],
          ["dashboard.objectsWithoutUse", String(figures.objectsWithoutUse)],
          ["dashboard.emptyFolders", String(figures.emptyFolders)],
          ["dashboard.emptyTablesCard", String(figures.emptyTables)],
          ["dashboard.isolatedTables", String(figures.isolatedTables)],
        ].forEach(([key, value]) => UiDashboard.metric(list, key, value));
      },

      /** Parameters and PIVOT panel: how many queries and scripts carry
       *  {{ … }} parameters and how many queries are PIVOT statements. */
      renderParamsAndPivot(figures) {
        const list = document.getElementById("dashboard-params");
        if (!list) {
          return;
        }
        list.textContent = "";
        [
          ["dashboard.parameterizedQueries", String(figures.parameterizedQueries)],
          ["dashboard.parameterizedScripts", String(figures.parameterizedScripts)],
          ["dashboard.pivotQueries", String(figures.pivotQueries)],
        ].forEach(([key, value]) => UiDashboard.metric(list, key, value));
      },

      /** One label/value row of the structure and maintenance panels. */
      metric(list, key, value) {
        const item = document.createElement("li");
        const name = document.createElement("span");
        name.className = "metric-name";
        name.textContent = I18n.t(key);
        const detail = document.createElement("span");
        detail.className = "metric-value";
        detail.textContent = value;
        detail.title = value;
        item.appendChild(name);
        item.appendChild(detail);
        list.appendChild(item);
      },

      /** Human size of the loaded file. */
      formatBytes(bytes) {
        if (!Number.isFinite(bytes)) {
          return "—";
        }
        const units = ["B", "KB", "MB", "GB", "TB"];
        let value = bytes;
        let index = 0;
        while (value >= 1024 && index < units.length - 1) {
          value /= 1024;
          index += 1;
        }
        const digits = index === 0 || value >= 10 ? 0 : 1;
        return `${value.toFixed(digits)} ${units[index]}`;
      },

      /** Date and time of the file modification, in the interface locale. */
      formatDate(milliseconds) {
        try {
          return new Intl.DateTimeFormat(I18n.current, {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(milliseconds));
        } catch (error) {
          return new Date(milliseconds).toLocaleString();
        }
      },

      /** Largest tables, with a bar relative to the one that has more rows. */
      renderTopTables(project) {
        const list = document.getElementById("dashboard-top-tables");
        if (!list) {
          return;
        }
        list.textContent = "";
        const tables = [...(project.tables || [])]
          .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name))
          .slice(0, 6);
        if (tables.length === 0) {
          const empty = document.createElement("li");
          empty.className = "dashboard-empty";
          empty.textContent = I18n.t("dashboard.emptyTables");
          list.appendChild(empty);
          return;
        }
        const max = Math.max(...tables.map((table) => table.rows.length), 1);
        tables.forEach((table) => {
          const item = document.createElement("li");
          const name = document.createElement("span");
          name.className = "bar-name";
          name.textContent = table.name;
          name.title = table.name;
          const bar = document.createElement("span");
          bar.className = "bar";
          const fill = document.createElement("span");
          fill.style.width = `${Math.round((table.rows.length / max) * 100)}%`;
          bar.appendChild(fill);
          const value = document.createElement("span");
          value.className = "bar-value";
          value.textContent = String(table.rows.length);
          value.title = I18n.t("misc.rowCount", { count: table.rows.length });
          item.appendChild(name);
          item.appendChild(bar);
          item.appendChild(value);
          list.appendChild(item);
        });
      },

      /** How many fields there are of each type, with a bar per type. */
      renderFieldTypes(project) {
        const list = document.getElementById("dashboard-field-types");
        if (!list) {
          return;
        }
        list.textContent = "";
        const counts = { string: 0, number: 0, boolean: 0 };
        (project.tables || []).forEach((table) => {
          (table.fields || []).forEach((field) => {
            const type = counts[field.type] === undefined ? "string" : field.type;
            counts[type] += 1;
          });
        });
        const max = Math.max(counts.string, counts.number, counts.boolean, 1);
        [["string", "dashboard.typeString"], ["number", "dashboard.typeNumber"], ["boolean", "dashboard.typeBoolean"]]
          .forEach(([type, key]) => {
            const item = document.createElement("li");
            const name = document.createElement("span");
            name.className = "bar-name";
            name.textContent = I18n.t(key);
            const bar = document.createElement("span");
            bar.className = "bar";
            const fill = document.createElement("span");
            fill.style.width = `${Math.round((counts[type] / max) * 100)}%`;
            bar.appendChild(fill);
            const value = document.createElement("span");
            value.className = "bar-value";
            value.textContent = String(counts[type]);
            item.appendChild(name);
            item.appendChild(bar);
            item.appendChild(value);
            list.appendChild(item);
          });
      },

      /** Green meter with the share of queries and scripts that carry an assert. */
      renderTestCoverage(project, figures) {
        const fill = document.getElementById("dashboard-test-fill");
        const meter = document.getElementById("dashboard-test-meter");
        const note = document.getElementById("dashboard-test-note");
        if (!fill || !meter || !note) {
          return;
        }
        const percent = figures.testCoverage || 0;
        fill.style.width = `${percent}%`;
        meter.setAttribute("aria-valuenow", String(percent));
        const tested = figures.queriesWithTest + figures.scriptsWithTest;
        const total = figures.queries + figures.scripts;
        note.textContent = I18n.t("dashboard.testCoverageNote", { tested, total });
      },
    };

