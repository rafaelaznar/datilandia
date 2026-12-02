/* datilandia · engine · 13-project-tests (index.html 25878-26173) */
"use strict";

    /* =====================================================================
       7b · PROJECT TESTS (TEST MODE)
       Runs every query and compares each result with the one the file brings
       as its asserted result ("assert"), query by query.
       ===================================================================== */

    const ProjectTests = {
      /** Cap of differences detailed per query. */
      MAX_DIFFERENCES: 8,

      /** Are the expected and the obtained value the same? They are compared by
       *  value and without conversions: null, booleans, numbers and texts. */
      sameValue(expected, actual) {
        if (expected === null || expected === undefined) {
          return actual === null || actual === undefined;
        }
        if (actual === null || actual === undefined) {
          return false;
        }
        if (typeof expected !== typeof actual) {
          return false;
        }
        return expected === actual;
      },

      /** Do two rows agree value by value? */
      sameRow(expected, actual) {
        return expected.length === actual.length && expected.every((value, index) => ProjectTests.sameValue(value, actual[index]));
      },

      /** Compact text of a row (or list) for the difference messages. */
      showRow(row) {
        return JSON.stringify(row);
      },

      /** Compares the real result of a query with its assert.
       *  Returns { ok, differences } (differences empty when everything fits). */
      compare(expected, result) {
        const differences = [];
        const columns = result ? result.columns : [];
        const rows = result ? result.rows : [];
        if (expected.columns) {
          const sameColumns = columns.length === expected.columns.length
            && expected.columns.every((name, index) => name === columns[index]);
          if (!sameColumns) {
            differences.push(I18n.t("projectTests.columnsMismatch", { expected: ProjectTests.showRow(expected.columns), actual: ProjectTests.showRow(columns) }));
          }
        }
        if (expected.rowCount !== null && rows.length !== expected.rowCount) {
          differences.push(I18n.t("projectTests.rowCountMismatch", { expected: expected.rowCount, actual: rows.length }));
        }
        if (expected.rows) {
          if (expected.ignoreOrder) {
            ProjectTests.compareUnordered(expected.rows, rows, differences);
          } else {
            ProjectTests.compareOrdered(expected.rows, rows, differences);
          }
        }
        return { ok: differences.length === 0, differences: ProjectTests.cap(differences) };
      },

      /** Compares row by row and in the same order. */
      compareOrdered(rowsExpected, rowsActual, differences) {
        const total = Math.max(rowsExpected.length, rowsActual.length);
        for (let index = 0; index < total; index += 1) {
          const expected = rowsExpected[index];
          const actual = rowsActual[index];
          if (expected === undefined) {
            differences.push(I18n.t("projectTests.unexpectedRow", { n: index + 1, row: ProjectTests.showRow(actual) }));
          } else if (actual === undefined) {
            differences.push(I18n.t("projectTests.missingRow", { n: index + 1, row: ProjectTests.showRow(expected) }));
          } else if (!ProjectTests.sameRow(expected, actual)) {
            differences.push(I18n.t("projectTests.rowMismatch", { n: index + 1, expected: ProjectTests.showRow(expected), actual: ProjectTests.showRow(actual) }));
          }
        }
      },

      /** Compares the rows as a set (same content, whatever the order;
       *  repeated rows count). */
      compareUnordered(rowsExpected, rowsActual, differences) {
        const pending = new Map();
        rowsActual.forEach((row) => {
          const key = ProjectTests.showRow(row);
          pending.set(key, (pending.get(key) || 0) + 1);
        });
        const missing = [];
        rowsExpected.forEach((row) => {
          const key = ProjectTests.showRow(row);
          const available = pending.get(key) || 0;
          if (available > 0) {
            pending.set(key, available - 1);
          } else {
            missing.push(row);
          }
        });
        const extra = [];
        pending.forEach((count, key) => {
          for (let index = 0; index < count; index += 1) {
            extra.push(key);
          }
        });
        if (missing.length > 0) {
          differences.push(I18n.t("projectTests.missingRows", { count: missing.length, rows: missing.map((row) => ProjectTests.showRow(row)).join(", ") }));
        }
        if (extra.length > 0) {
          differences.push(I18n.t("projectTests.extraRows", { count: extra.length, rows: extra.join(", ") }));
        }
      },

      /** Trims the list of differences so the report does not blow up. */
      cap(differences) {
        if (differences.length <= ProjectTests.MAX_DIFFERENCES) {
          return differences;
        }
        const hidden = differences.length - ProjectTests.MAX_DIFFERENCES;
        return [...differences.slice(0, ProjectTests.MAX_DIFFERENCES), I18n.t("projectTests.moreDifferences", { count: hidden })];
      },

      /** Runs a query of the project and compares it with its assert.
       *  status: "ok" (it matches), "fail" (it does not match or a SQL error)
       *  or "skip" (the query brings no asserted result). */
      runQuery(query, project) {
        const outcome = SqlEngine.runSafe(query.sql, project);
        const item = {
          kind: "query",
          name: query.name,
          description: query.description || "",
          folder: query.folder || "",
          folderPath: query.folder ? Model.folderPath(project, query.folder, "queries") : "",
          sql: query.sql,
          asserted: Boolean(query.assert),
          expectedRows: query.assert && query.assert.rows ? query.assert.rows.length : null,
          rows: null,
          ms: 0,
          status: "skip",
          error: "",
          differences: [],
        };
        if (!outcome.ok) {
          item.status = "fail";
          item.error = outcome.error.message;
          item.differences = [I18n.t("projectTests.sqlError", { message: outcome.error.message })];
          return item;
        }
        item.rows = outcome.result.rows.length;
        item.ms = outcome.result.ms;
        if (!query.assert) {
          return item;
        }
        const verdict = ProjectTests.compare(query.assert, outcome.result);
        item.status = verdict.ok ? "ok" : "fail";
        item.differences = verdict.differences;
        return item;
      },

      /** Runs a script and compares it with its assert, synchronously. */
      runScript(script, project) {
        const item = {
          kind: "script",
          name: script.name,
          description: script.description || "",
          folder: script.folder || "",
          folderPath: script.folder ? Model.folderPath(project, script.folder, "queries") : "",
          sql: script.code,
          asserted: Boolean(script.assert),
          expectedRows: script.assert && script.assert.rows ? script.assert.rows.length : null,
          rows: null,
          ms: 0,
          status: "skip",
          error: "",
          differences: [],
        };
        const outcome = ScriptRunner.executeSync(script, project);
        if (!outcome.ok) {
          item.status = "fail";
          item.error = outcome.error.message;
          item.differences = [I18n.t("projectTests.scriptError", { message: outcome.error.message })];
          return item;
        }
        item.rows = outcome.result.rows.length;
        item.ms = outcome.ms;
        if (!script.assert) {
          return item;
        }
        const verdict = ProjectTests.compare(script.assert, outcome.result);
        item.status = verdict.ok ? "ok" : "fail";
        item.differences = verdict.differences;
        return item;
      },

      /** Runs every query and every script of the project.
       *  Returns { total, passed, failed, skipped, durationMs, results }. */
      run(project) {
        const startedAt = performance.now();
        const results = (project.queries || []).map((query) => ProjectTests.runQuery(query, project))
          .concat((project.scripts || []).map((script) => ProjectTests.runScript(script, project)));
        const failed = results.filter((item) => item.status === "fail").length;
        const passed = results.filter((item) => item.status === "ok").length;
        return {
          total: results.length,
          passed,
          failed,
          skipped: results.length - failed - passed,
          durationMs: Math.round((performance.now() - startedAt) * 1000) / 1000,
          results,
        };
      },

      /** “1 row” / “4 rows”, with the wording of the current language. */
      rowsText(value) {
        return I18n.t("misc.rowCount", { count: value });
      },

      /** “1 query” / “4 queries”. */
      queriesText(value) {
        return I18n.t("projectTests.queriesCount", { count: value });
      },

      /** “1 test case” / “4 test cases”. */
      casesText(value) {
        return I18n.t("projectTests.casesCount", { count: value });
      },

      /** “1 self-test” / “4 self-tests”. */
      testCaseText(value) {
        return I18n.t("projectTests.selfTestsCount", { count: value });
      },

      /** Report summary in one line (for the status bar). */
      summaryLine(report) {
        const ms = report.durationMs < 0.01 ? "<0.01" : report.durationMs.toFixed(2);
        const partes = [
          ProjectTests.casesText(report.total),
          I18n.t("projectTests.passedCount", { count: report.passed }),
        ];
        if (report.failed > 0) {
          partes.push(I18n.t("projectTests.failedCount", { count: report.failed }));
        }
        if (report.skipped > 0) {
          partes.push(I18n.t("projectTests.skippedCount", { count: report.skipped }));
        }
        partes.push(`${ms} ms`);
        return I18n.t("projectTests.summaryLine", { parts: partes.join(" · ") });
      },

      /** Status label of a query in the report. */
      statusLabel(status) {
        if (status === "ok") {
          return I18n.t("projectTests.statusOk");
        }
        if (status === "fail") {
          return I18n.t("projectTests.statusFail");
        }
        return I18n.t("projectTests.statusSkipped");
      },

      /** The line of the case (SQL or script code) for the reports. */
      caseLine(item) {
        const text = String(item.sql || "").trim().replace(/\s+/g, " ");
        return I18n.t(item.kind === "script" ? "projectTests.scriptLine" : "projectTests.sqlLine", { code: text, sql: text });
      },

      /** Detail of the failures (SQL and differences). Empty when everything fits. */
      failureText(report) {
        const lines = [];
        report.results.forEach((item, index) => {
          if (item.status !== "fail") {
            return;
          }
          lines.push(`${index + 1}. ${item.name}`);
          lines.push(ProjectTests.caseLine(item));
          item.differences.forEach((difference) => lines.push(`   · ${difference}`));
          lines.push("");
        });
        if (lines.length === 0) {
          return report.failed === 0
            ? I18n.t("projectTests.noDifferences")
            : "";
        }
        return lines.join("\n").trimEnd();
      },

      /** Full report as text (to copy or attach). */
      detailText(report) {
        const lines = [ProjectTests.summaryLine(report), ""];
        report.results.forEach((item, index) => {
          const rows = item.rows === null ? I18n.t("misc.noResult") : ProjectTests.rowsText(item.rows);
          lines.push(`${index + 1}. [${item.status.toUpperCase()}] ${item.name} · ${rows}${item.asserted ? "" : I18n.t("projectTests.withoutAssertSuffix")}`);
          lines.push(ProjectTests.caseLine(item));
          item.differences.forEach((difference) => lines.push(`   · ${difference}`));
        });
        return lines.join("\n");
      },
    };

    /** Interface of the test report: summary, table per query and failures. */
