/* datilandia · ui · 12-tests-ui (index.html 26174-26480) */
"use strict";

    const UiTests = {
      /** Last report run (to repeat or copy). */
      lastReport: null,

      /** Shows the header button only when the open project is in test mode
       *  (some query with an asserted result). */
      updateButton() {
        document.getElementById("btn-tests").hidden = !Model.isTestProject(Store.project);
      },

      /** Wires the header button and the controls of the report. */
      bind() {
        document.getElementById("btn-tests").addEventListener("click", () => UiTests.runWithBusy());
        document.getElementById("btn-close-tests").addEventListener("click", () => UiTests.close());
        document.getElementById("btn-repetir-tests").addEventListener("click", () => UiTests.runWithBusy());
        document.getElementById("btn-copiar-tests").addEventListener("click", () => UiTests.copy());
        document.getElementById("dlg-tests").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiTests.close();
          }
        });
        document.getElementById("tests-table").addEventListener("click", (event) => {
          const row = event.target.closest("tr[data-name]");
          if (row) {
            UiTests.openItem(row.dataset.kind, row.dataset.name);
          }
        });
      },

      /** Runs the battery, paints the report and opens it. Returns the report. */
      run() {
        const report = ProjectTests.run(Store.project);
        UiTests.lastReport = report;
        UiTests.render(report);
        const dialog = document.getElementById("dlg-tests");
        if (!dialog.open) {
          dialog.showModal();
        }
        setStatus(`${ProjectTests.summaryLine(report)}.`);
        return report;
      },

      /** Runs the battery with the waiting window on screen and opens the
       *  report: with many queries the spinner shows up until it ends. */
      async runWithBusy() {
        await Busy.run(I18n.t("busy.runningTests"), () => UiTests.run());
      },

      /** Closes the report when it is open. */
      close() {
        const dialog = document.getElementById("dlg-tests");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Opens the query or the script chosen in the report in its editor. */
      openItem(kind, name) {
        UiTests.close();
        if (kind === "script") {
          UiScripts.select(name);
        } else {
          UiQueries.select(name);
        }
      },

      /** Paints the summary, the table per query and the failure detail. */
      render(report) {
        document.getElementById("tests-summary").textContent = ProjectTests.summaryLine(report);
        document.getElementById("tests-mode").textContent = Model.isTestProject(Store.project)
          ? I18n.t("testsReport.modeTest")
          : I18n.t("testsReport.modeManual");
        const grid = document.getElementById("tests-table");
        grid.textContent = "";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        ["#", I18n.t("selfTestsReport.columnCase"), I18n.t("summary.folder"), I18n.t("misc.rows"), "Assert", I18n.t("misc.result"), I18n.t("misc.detail")].forEach((label) => {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);
        const body = document.createElement("tbody");
        report.results.forEach((item, index) => {
          const tr = document.createElement("tr");
          tr.dataset.kind = item.kind || "query";
          tr.dataset.name = item.name;
          tr.title = I18n.t(item.kind === "script" ? "testsReport.openScript" : "testsReport.openQuery", { name: item.name });
          const detail = item.status === "fail"
            ? (item.differences[0] || I18n.t("misc.noDetail"))
            : (item.status === "skip" ? I18n.t("testsReport.noAssertInFile") : I18n.t("testsReport.matchesAssert"));
          const values = [
            { text: String(index + 1) },
            { text: item.name, className: "mono" },
            { text: item.folderPath || item.folder || "—" },
            { text: item.rows === null ? "—" : String(item.rows) },
            { text: item.asserted ? (item.expectedRows === null ? I18n.t("misc.yes") : I18n.t("testsReport.matchesAssertRows", { count: item.expectedRows })) : "no" },
            {
              text: ProjectTests.statusLabel(item.status),
              className: item.status === "ok" ? "test-ok" : (item.status === "fail" ? "test-fail" : "test-skip"),
            },
            { text: detail },
          ];
          values.forEach((cell) => {
            const td = document.createElement("td");
            td.textContent = cell.text;
            if (cell.className) {
              td.className = cell.className;
            }
            tr.appendChild(td);
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
        document.getElementById("tests-detail").textContent = ProjectTests.failureText(report);
      },

      /** Copies the full report to the clipboard (or leaves it selected). */
      async copy() {
        if (!UiTests.lastReport) {
          setStatus(I18n.t("testsReport.noReport"));
          return;
        }
        const text = ProjectTests.detailText(UiTests.lastReport);
        try {
          await navigator.clipboard.writeText(text);
          setStatus(I18n.t("testsReport.copied"));
          return;
        } catch (err) {
          // Without clipboard permission: the report is left selected.
        }
        const detail = document.getElementById("tests-detail");
        detail.textContent = text;
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(detail);
        selection.removeAllRanges();
        selection.addRange(range);
        setStatus(I18n.t("testsReport.copyManual"));
      },
    };

    /** Interface of the self-test report: summary, list of cases and failures. */
    const UiAutoTests = {
      /** Last report run (to repeat or copy). */
      lastReport: null,

      /** Wires the header button and the controls of the report. */
      bind() {
        document.getElementById("btn-auto-test").addEventListener("click", () => UiAutoTests.runWithBusy());
        document.getElementById("btn-close-auto-test").addEventListener("click", () => UiAutoTests.close());
        document.getElementById("btn-repetir-auto-test").addEventListener("click", () => UiAutoTests.runWithBusy());
        document.getElementById("btn-copiar-auto-test").addEventListener("click", () => UiAutoTests.copy());
        document.getElementById("dlg-auto-test").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiAutoTests.close();
          }
        });
      },

      /** The self-tests run with no project loaded: with one open it warns and,
       *  when accepted, leaves an empty project (with unsaved changes it says
       *  they will be lost). Returns true when it is OK to run the battery. */
      async prepareForRun() {
        const hasProject = Store.project.tables.length > 0 || Store.project.queries.length > 0;
        if (!hasProject) {
          return true;
        }
        const message = Store.dirty
          ? I18n.t("selfTests.projectLoadedUnsaved")
          : I18n.t("selfTests.projectLoaded");
        if (!(await Dialogs.confirm(message))) {
          setStatus(I18n.t("selfTests.runCancelled"));
          return false;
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
        Ui.showView("vacio");
        App.refresh();
        return true;
      },

      /** Runs the internal battery, paints the report and opens it. Returns the
       *  report. Do not call it from a case of the battery itself: it would loop.
       *  With a project open it warns first (see prepareForRun). */
      async run() {
        if (!(await UiAutoTests.prepareForRun())) {
          return null;
        }
        const report = await SelfTests.run();
        setStatus(`${SelfTests.summaryLine(report)}.`);
        return UiAutoTests.show(report);
      },

      /** Runs the internal battery with the waiting window on screen and opens
       *  the report: the whole program takes a moment to check itself. The
       *  window does not block the page, as the battery looks at it while it
       *  runs. */
      async runWithBusy() {
        if (!(await UiAutoTests.prepareForRun())) {
          return null;
        }
        const report = await Busy.run(
          I18n.t("busy.runningSelfTests"),
          () => SelfTests.run(),
          { modal: false },
        );
        setStatus(`${SelfTests.summaryLine(report)}.`);
        return UiAutoTests.show(report);
      },

      /** Paints an already computed report and opens the window. Returns the report. */
      show(report) {
        UiAutoTests.lastReport = report;
        UiAutoTests.render(report);
        const dialog = document.getElementById("dlg-auto-test");
        if (!dialog.open) {
          dialog.showModal();
        }
        return report;
      },

      /** Closes the report when it is open. */
      close() {
        const dialog = document.getElementById("dlg-auto-test");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** Leaves the window empty (used by the self-tests when they finish). */
      clear() {
        document.getElementById("auto-test-table").textContent = "";
        document.getElementById("auto-test-summary").textContent = "";
        document.getElementById("auto-test-detail").textContent = "";
      },

      /** Paints the summary, the table of cases and the failure detail. */
      render(report) {
        document.getElementById("auto-test-summary").textContent = SelfTests.summaryLine(report);
        const grid = document.getElementById("auto-test-table");
        grid.textContent = "";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        ["#", I18n.t("selfTestsReport.columnCase"), I18n.t("misc.result"), I18n.t("misc.detail")].forEach((label) => {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);
        const body = document.createElement("tbody");
        report.results.forEach((item, index) => {
          const tr = document.createElement("tr");
          const values = [
            { text: String(index + 1) },
            { text: item.name, className: "mono" },
            { text: SelfTests.statusLabel(item.ok), className: item.ok ? "test-ok" : "test-fail" },
            { text: item.ok ? "" : item.detail },
          ];
          values.forEach((cell) => {
            const td = document.createElement("td");
            td.textContent = cell.text;
            if (cell.className) {
              td.className = cell.className;
            }
            tr.appendChild(td);
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
        document.getElementById("auto-test-detail").textContent = SelfTests.failureText(report);
      },

      /** Copies the full report to the clipboard (or leaves it selected). */
      async copy() {
        if (!UiAutoTests.lastReport) {
          setStatus(I18n.t("testsReport.noReport"));
          return;
        }
        const text = SelfTests.detailText(UiAutoTests.lastReport);
        try {
          await navigator.clipboard.writeText(text);
          setStatus(I18n.t("selfTestsReport.copied"));
          return;
        } catch (err) {
          // Without clipboard permission: the report is left selected.
        }
        const detail = document.getElementById("auto-test-detail");
        detail.textContent = text;
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(detail);
        selection.removeAllRanges();
        selection.addRange(range);
        setStatus(I18n.t("testsReport.copyManual"));
      },
    };


    /* =====================================================================
       7e · SIBYL TESTS (sibyl.test.js)
       The suite is embedded only in datilandia. The button in the header runs
       it, paints the report and lets it be repeated or copied like the
       self-tests. The suite never touches the open project.
       ===================================================================== */
    const UiSibylTests = {
      /** Last report run (to repeat or copy). */
      lastReport: null,

      /** Wires the header button and the controls of the report. */
      bind() {
        document.getElementById("btn-sibyl-test").addEventListener("click", () => UiSibylTests.runWithBusy());
        document.getElementById("btn-close-sibyl-test").addEventListener("click", () => UiSibylTests.close());
        document.getElementById("btn-repetir-sibyl-test").addEventListener("click", () => UiSibylTests.runWithBusy());
        document.getElementById("btn-copiar-sibyl-test").addEventListener("click", () => UiSibylTests.copy());
        document.getElementById("dlg-sibyl-test").addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            UiSibylTests.close();
          }
        });
      },

      /** Is sibyl.test.js loaded in this build? */
      available() {
        return Boolean(globalThis.SibylTests)
          && typeof globalThis.SibylTests.run === "function"
          && Array.isArray(globalThis.SibylTests.tests);
      },

      /** Turns the array returned by SibylTests.run() into the report shape of
       *  the dialog: { total, passed, failed, results }. */
      reportFrom(results) {
        const items = (results || []).map((item) => ({
          name: item.name,
          category: item.category || "Core",
          ok: Boolean(item.ok),
          detail: item.ok
            ? ""
            : String((item.error && (item.error.stack || item.error.message)) || item.error || ""),
        }));
        const failed = items.filter((item) => !item.ok).length;
        return {
          total: items.length,
          passed: items.length - failed,
          failed: failed,
          results: items,
        };
      },

      /** Runs the suite, paints the report and opens it. Returns the report. */
      async run() {
        if (!UiSibylTests.available()) {
          setStatus(I18n.t("sibylTests.unavailable"));
          return null;
        }
        const results = await globalThis.SibylTests.run();
        const report = UiSibylTests.reportFrom(results);
        UiSibylTests.lastReport = report;
        setStatus(`${UiSibylTests.summaryText(report)}.`);
        return UiSibylTests.show(report);
      },

      /** Runs the suite with the waiting window on screen and opens it. */
      async runWithBusy() {
        if (!UiSibylTests.available()) {
          setStatus(I18n.t("sibylTests.unavailable"));
          return null;
        }
        return Busy.run(
          I18n.t("busy.runningSibylTests"),
          () => UiSibylTests.run(),
          { modal: false },
        );
      },

      /** Paints an already computed report and opens the window. */
      show(report) {
        UiSibylTests.lastReport = report;
        UiSibylTests.render(report);
        const dialog = document.getElementById("dlg-sibyl-test");
        if (!dialog.open) {
          dialog.showModal();
        }
        return report;
      },

      /** Closes the report when it is open. */
      close() {
        const dialog = document.getElementById("dlg-sibyl-test");
        if (dialog.open) {
          dialog.close();
        }
      },

      /** “485 tests · 485 passed · 0 failed”. */
      summaryText(report) {
        return I18n.t("sibylTests.summary", {
          total: report.total,
          passed: report.passed,
          failed: report.failed,
        });
      },

      /** Paints the summary, the table of cases and the failure detail. */
      render(report) {
        document.getElementById("sibyl-test-summary").textContent = UiSibylTests.summaryText(report);
        const grid = document.getElementById("sibyl-test-table");
        grid.textContent = "";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        [
          "#",
          I18n.t("selfTestsReport.columnCase"),
          I18n.t("sibylTests.category"),
          I18n.t("misc.result"),
          I18n.t("misc.detail"),
        ].forEach((label) => {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);
        const body = document.createElement("tbody");
        report.results.forEach((item, index) => {
          const tr = document.createElement("tr");
          const values = [
            { text: String(index + 1) },
            { text: item.name, className: "mono" },
            { text: item.category },
            {
              text: I18n.t(item.ok ? "sibylTests.passed" : "sibylTests.failed"),
              className: item.ok ? "test-ok" : "test-fail",
            },
            { text: item.ok ? "" : item.detail },
          ];
          values.forEach((cell) => {
            const td = document.createElement("td");
            td.textContent = cell.text;
            if (cell.className) {
              td.className = cell.className;
            }
            tr.appendChild(td);
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
        document.getElementById("sibyl-test-detail").textContent = UiSibylTests.failureText(report);
      },

      /** Detail of the failing cases. */
      failureText(report) {
        const lines = [];
        report.results.forEach((item, index) => {
          if (item.ok) {
            return;
          }
          lines.push(`${index + 1}. ${item.name}`);
          lines.push(`   · ${item.detail}`);
          lines.push("");
        });
        if (lines.length === 0) {
          return I18n.t("sibylTests.noFailures", { total: report.total });
        }
        return lines.join("\n").trimEnd();
      },

      /** Full report as text (to copy). */
      detailText(report) {
        const lines = [UiSibylTests.summaryText(report), ""];
        report.results.forEach((item, index) => {
          lines.push(
            `${index + 1}. [${I18n.t(item.ok ? "sibylTests.passed" : "sibylTests.failed")}] ` +
            `${item.name} (${item.category})`,
          );
          if (!item.ok) {
            lines.push(`   · ${item.detail}`);
          }
        });
        return lines.join("\n");
      },

      /** Copies the full report to the clipboard (or leaves it selected). */
      async copy() {
        if (!UiSibylTests.lastReport) {
          setStatus(I18n.t("sibylTests.noReport"));
          return;
        }
        const text = UiSibylTests.detailText(UiSibylTests.lastReport);
        try {
          await navigator.clipboard.writeText(text);
          setStatus(I18n.t("sibylTests.copied"));
          return;
        } catch (err) {
          // Without clipboard permission: the report is left selected.
        }
        const detail = document.getElementById("sibyl-test-detail");
        detail.textContent = text;
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(detail);
        selection.removeAllRanges();
        selection.addRange(range);
        setStatus(I18n.t("testsReport.copyManual"));
      },
    };
