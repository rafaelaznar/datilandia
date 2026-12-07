/* datilandia · engine · 12-script-runner (index.html 25521-25877) */
"use strict";

    /* =====================================================================
       7c · SCRIPT RUNNER
       The engine of the JavaScript scripts, shared by the script view and by
       the project tests. It exposes the tables, queries and scripts, turns the
       returned value into { columns, rows } and materialises a script when a
       query reads it as a table.
       ===================================================================== */

    const ScriptRunner = {
      /** Runs a script as a SQL source: its result becomes a synthetic table,
       *  cached in the shared state and guarded against cycles. */
      materialize(script, project, state) {
        const ejecucion = state || SqlViews.newState();
        if (!ejecucion.scriptCache) {
          ejecucion.scriptCache = new Map();
        }
        const key = `script:${script.name.toLowerCase()}`;
        if (ejecucion.scriptCache.has(key)) {
          return ejecucion.scriptCache.get(key);
        }
        const outcome = ScriptRunner.executeSync(script, project, ejecucion);
        if (!outcome.ok) {
          const error = new SqlValidationError(
            I18n.t("scripts.sourceError", { name: script.name, message: outcome.error.message }),
            { hint: outcome.error.hint || I18n.t("scripts.sourceErrorHint") },
          );
          error.scriptViewError = true;
          error.sqlViewError = true;
          throw error;
        }
        const table = SqlViews.resultTable(script, outcome.result);
        ejecucion.scriptCache.set(key, table);
        return table;
      },

      /** Every table of the project by name, cloned the first time it is read
       *  so the script can change its copy without touching the project. */
      tablesForScript(project) {
        const tables = {};
        (project.tables || []).forEach((table) => {
          let value;
          let copied = false;
          Object.defineProperty(tables, table.name, {
            enumerable: true,
            get() {
              if (!copied) {
                value = Utils.cloneJson(table.rows);
                copied = true;
              }
              return value;
            },
          });
        });
        return tables;
      },

      /** Every query of the project by name: reading one runs it and returns
       *  its rows as objects. */
      queriesForScript(project, state) {
        const queries = {};
        (project.queries || []).forEach((query) => {
          Object.defineProperty(queries, query.name, {
            enumerable: true,
            value() {
              const outcome = SqlEngine.runSafe(query.sql, project, state);
              if (!outcome.ok) {
                throw new Error(I18n.t("scripts.queryError", { message: outcome.error.message }));
              }
              return Utils.resultToJsonObjects(outcome.result);
            },
          });
        });
        return queries;
      },

      /** Every script of the project by name: reading one runs it and returns
       *  its rows as objects. The shared state detects cycles between queries
       *  and scripts. */
      scriptsForScript(project, state) {
        const scripts = {};
        (project.scripts || []).forEach((script) => {
          Object.defineProperty(scripts, script.name, {
            enumerable: true,
            value() {
              const outcome = ScriptRunner.executeSync(script, project, state);
              if (!outcome.ok) {
                throw new Error(outcome.error.message);
              }
              return Utils.resultToJsonObjects(outcome.result);
            },
          });
        });
        return scripts;
      },

      /** Is it a plain object (and not an array, a date or a class instance)? */
      isPlainObject(value) {
        if (value === null || typeof value !== "object" || Array.isArray(value)) {
          return false;
        }
        const prototype = Object.getPrototypeOf(value);
        return prototype === Object.prototype || prototype === null;
      },

      /** A cell of the result: scalars as they are and objects/arrays as JSON
       *  text, so the grid can show them. */
      cell(value) {
        if (value === null || value === undefined) {
          return null;
        }
        const kind = typeof value;
        if (kind === "string" || kind === "number" || kind === "boolean") {
          return value;
        }
        try {
          const text = JSON.stringify(value);
          return text === undefined ? String(value) : text;
        } catch (err) {
          return String(value);
        }
      },

      /** Turns the value returned by the script into { columns, rows }:
       *  an array of objects, an array of arrays, one object, an array of
       *  scalars or a single scalar. */
      normalizeResult(value) {
        if (value === undefined) {
          return { ok: false };
        }
        if (Array.isArray(value)) {
          if (value.length === 0) {
            return { ok: true, result: { columns: [], rows: [] } };
          }
          if (value.every((item) => ScriptRunner.isPlainObject(item))) {
            const columns = [];
            const seen = new Set();
            value.forEach((item) => {
              Object.keys(item).forEach((key) => {
                if (!seen.has(key)) {
                  seen.add(key);
                  columns.push(key);
                }
              });
            });
            return {
              ok: true,
              result: {
                columns,
                rows: value.map((item) => columns.map((column) => ScriptRunner.cell(item[column]))),
              },
            };
          }
          if (value.every((item) => Array.isArray(item))) {
            const width = value.reduce((max, row) => Math.max(max, row.length), 0);
            const columns = Array.from({ length: width }, (ignored, index) => `c${index + 1}`);
            return {
              ok: true,
              result: {
                columns,
                rows: value.map((row) => columns.map((ignored, index) => ScriptRunner.cell(row[index]))),
              },
            };
          }
          return {
            ok: true,
            result: { columns: ["valor"], rows: value.map((item) => [ScriptRunner.cell(item)]) },
          };
        }
        if (ScriptRunner.isPlainObject(value)) {
          const columns = Object.keys(value);
          return {
            ok: true,
            result: { columns, rows: [columns.map((column) => ScriptRunner.cell(value[column]))] },
          };
        }
        return { ok: true, result: { columns: ["valor"], rows: [[ScriptRunner.cell(value)]] } };
      },

      /** Turns a JavaScript error into data for the error panel, with the line
       *  of the editor when the stack says it. The body starts with three lines
       *  of ours («"use strict";», «var resultado;» and «{») and V8 numbers the
       *  body two lines below its real position: hence the five. A line that
       *  falls outside the user code (an error raised inside a helper of ours)
       *  is not shown. */
      describeError(error, code) {
        const info = {
          title: I18n.t("scripts.errorTitle"),
          message: error && error.message ? error.message : String(error),
        };
        const match = String(error && error.stack ? error.stack : "").match(/<anonymous>:(\d+):(\d+)/);
        if (match) {
          const userLine = Number(match[1]) - 5;
          const codeLines = String(code || "").split("\n").length;
          if (userLine >= 1 && userLine <= codeLines + 1) {
            info.line = userLine;
            info.col = Number(match[2]);
          }
        }
        return info;
      },

      /** The body of the function that wraps the user code. */
      body(code) {
        return `"use strict";\nvar resultado;\n{\n${code}\n}\nreturn resultado;`;
      },

      /** Error for an empty script. */
      emptyCodeError() {
        return {
          ok: false,
          error: {
            title: I18n.t("scripts.emptyCodeTitle"),
            message: I18n.t("scripts.emptyCode"),
            hint: I18n.t("scripts.emptyCodeHint"),
          },
        };
      },

      /** Error of a script read in a circle, with the chain that shows it. */
      cycleOutcome(script, state) {
        const error = SqlViews.cycleError(state.stack, script.name);
        return {
          ok: false,
          error: {
            title: I18n.t("scripts.errorTitle"),
            message: error.message,
            hint: error.hint,
          },
        };
      },

      /** Data and helpers the user code receives: tables, queries and scripts,
       *  each one by its name, and Sibyl. Sibyl is a classic script loaded
       *  before the engine, so it lives in the global scope; it is passed
       *  explicitly as well, so the user code does not depend on the global
       *  names and the same script works in every application. */
      context(project, state) {
        const sibyl = globalThis.sibyl || globalThis.Sibyl;
        return {
          tables: ScriptRunner.tablesForScript(project),
          queries: ScriptRunner.queriesForScript(project, state),
          scripts: ScriptRunner.scriptsForScript(project, state),
          sibyl: sibyl,
          Sibyl: globalThis.Sibyl || sibyl,
          from: globalThis.from || sibyl,
        };
      },

      /** The code of the script with its {{ … }} parameters replaced by the
       *  chosen value (the first option when there is no choice yet). */
      codeWithParams(script, project, state, selections) {
        if (!String(script.code || "").includes("{{")) {
          return script.code;
        }
        const analysis = SqlParams.analyzeCode(script.code, project, state);
        return SqlParams.applyCode(script.code, analysis, selections);
      },

      /** Error of a script whose parameters cannot be read, with the shape the
       *  panel of the script view expects. */
      paramError(error) {
        return {
          title: I18n.t("scripts.errorTitle"),
          message: error && error.message ? error.message : String(error),
          hint: (error && error.hint) || "",
        };
      },

      /** Runs the script with the full JavaScript support (including await). */
      async execute(script, project, state, selections) {
        if (!script.code || script.code.trim() === "") {
          return ScriptRunner.emptyCodeError();
        }
        const ejecucion = state || SqlViews.newState();
        const key = `script:${script.name.toLowerCase()}`;
        if (ejecucion.stack.some((item) => item.key === key)) {
          return ScriptRunner.cycleOutcome(script, ejecucion);
        }
        let code;
        try {
          code = ScriptRunner.codeWithParams(script, project, ejecucion, selections);
        } catch (err) {
          return { ok: false, error: ScriptRunner.paramError(err) };
        }
        ejecucion.stack.push({ key, name: script.name });
        const started = window.performance.now();
        let value;
        try {
          const context = ScriptRunner.context(project, ejecucion);
          const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
          const fn = new AsyncFunction(
            "tables", "queries", "scripts", "sibyl", "Sibyl", "from",
            ScriptRunner.body(code),
          );
          value = await fn(
            context.tables, context.queries, context.scripts,
            context.sibyl, context.Sibyl, context.from,
          );
        } catch (err) {
          return { ok: false, error: ScriptRunner.describeError(err, script.code) };
        } finally {
          ejecucion.stack.pop();
        }
        const ms = window.performance.now() - started;
        const normalized = ScriptRunner.normalizeResult(value);
        if (!normalized.ok) {
          return {
            ok: false,
            error: {
              title: I18n.t("scripts.noResultTitle"),
              message: I18n.t("scripts.noResult"),
            },
          };
        }
        return { ok: true, result: normalized.result, ms: ms };
      },

      /** Runs the script synchronously, for the project tests and for a script
       *  read as a table: an asynchronous script is reported as an error. */
      executeSync(script, project, state, selections) {
        if (!script.code || script.code.trim() === "") {
          return ScriptRunner.emptyCodeError();
        }
        const ejecucion = state || SqlViews.newState();
        const key = `script:${script.name.toLowerCase()}`;
        if (ejecucion.stack.some((item) => item.key === key)) {
          return ScriptRunner.cycleOutcome(script, ejecucion);
        }
        let code;
        try {
          code = ScriptRunner.codeWithParams(script, project, ejecucion, selections);
        } catch (err) {
          return { ok: false, error: ScriptRunner.paramError(err) };
        }
        ejecucion.stack.push({ key, name: script.name });
        const started = window.performance.now();
        let value;
        try {
          const context = ScriptRunner.context(project, ejecucion);
          const fn = new Function(
            "tables", "queries", "scripts", "sibyl", "Sibyl", "from",
            ScriptRunner.body(code),
          );
          value = fn(
            context.tables, context.queries, context.scripts,
            context.sibyl, context.Sibyl, context.from,
          );
        } catch (err) {
          return { ok: false, error: ScriptRunner.describeError(err, script.code) };
        } finally {
          ejecucion.stack.pop();
        }
        if (value && typeof value.then === "function") {
          return {
            ok: false,
            error: {
              title: I18n.t("scripts.errorTitle"),
              message: I18n.t("scripts.asyncInTests"),
            },
          };
        }
        const ms = window.performance.now() - started;
        const normalized = ScriptRunner.normalizeResult(value);
        if (!normalized.ok) {
          return {
            ok: false,
            error: {
              title: I18n.t("scripts.noResultTitle"),
              message: I18n.t("scripts.noResult"),
            },
          };
        }
        return { ok: true, result: normalized.result, ms: ms };
      },
    };

