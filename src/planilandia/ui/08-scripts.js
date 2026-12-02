/* planilandia · ui · 08-scripts (planilandia.html 22695-23439) */
"use strict";

    /* =====================================================================
       7c · JAVASCRIPT SCRIPTS
       Scripts saved in the project. Each one reads the tables, queries and
       scripts it names and returns an array that is shown in a grid, just
       like a query result.
       ===================================================================== */

    const UiScripts = {
      /** Last result run (to paint the grid and paginate it). */
      lastResult: null,

      /** Value chosen for each parameter of each script, by script object. */
      paramValues: new WeakMap(),

      /** Last analysis of the parameters of the open script. */
      lastParams: [],

      /** Index chosen for the parameters of the open script. */
      lastSelections: [],
      lastMs: null,
      page: 0,
      selectedRow: null,

      /** Wires the sidebar list, the script editor and the result grid. */
      bind() {
        document.getElementById("btn-new-script").addEventListener("click", () => UiScripts.create());
        document.getElementById("btn-run-script").addEventListener("click", () => UiScripts.runWithBusy());
        document.getElementById("btn-script-save-test").addEventListener("click", () => UiScripts.saveTestWithBusy());
        document.getElementById("btn-script-quitar-test").addEventListener("click", () => UiScripts.removeTest());
        document.getElementById("btn-script-create-table").addEventListener("click", () => UiScripts.openCreateTable());
        document.getElementById("btn-script-export-csv").addEventListener("click", () => UiScripts.openCsv());
        document.getElementById("btn-script-export-json").addEventListener("click", () => UiJsonExport.exportScript());
        document.getElementById("btn-delete-script").addEventListener("click", () => UiScripts.remove());
        document.getElementById("script-name").addEventListener("change", () => UiScripts.renameFromInput());
        document.getElementById("btn-copy-script-name").addEventListener("click", () => UiScripts.copyName());
        document.getElementById("script-description").addEventListener("change", () => UiScripts.saveDescription());
        document.getElementById("script-keywords").addEventListener("change", () => UiScripts.saveKeywords());
        document.getElementById("script-params").addEventListener("change", (event) => {
          const select = event.target.closest("select[data-param]");
          if (select) {
            UiScripts.changeParam(Number(select.dataset.param), Number(select.value));
          }
        });
        document.getElementById("script-code").addEventListener("change", () => UiScripts.saveCode());
        document.getElementById("script-code").addEventListener("keydown", (event) => {
          if (event.ctrlKey && event.code === "Space") {
            event.preventDefault();
            UiQueryInsert.target = "script";
            UiQueryInsert.toggleOpen();
            return;
          }
          if (event.ctrlKey && event.key === "Enter") {
            event.preventDefault();
            UiScripts.runWithBusy();
          }
        });
        document.getElementById("btn-script-res-pag-first").addEventListener("click", () => UiScripts.goToResultPage(0));
        document.getElementById("btn-script-res-pag-prev").addEventListener("click", () => UiScripts.changeResultPage(-1));
        document.getElementById("btn-script-res-pag-next").addEventListener("click", () => UiScripts.changeResultPage(1));
        document.getElementById("btn-script-res-pag-last").addEventListener("click", () => UiScripts.goToLastResultPage());
        document.getElementById("script-result").addEventListener("click", (event) => {
          const row = event.target.closest("tr[data-index]");
          if (row) {
            UiScripts.selectResultRow(Number(row.dataset.index));
          }
        });
        UiScripts.updateTestControls();
        UiScripts.updateCreateTableButton();
      },

      activeScriptOrNull() {
        return Ui.state.activeScript
          ? Model.findScript(Store.project, Ui.state.activeScript)
          : null;
      },

      /** Creates a script with a free name and opens it. */
      create() {
        const taken = new Set(Store.project.scripts.map((script) => script.name));
        const base = I18n.t("scripts.defaultName");
        let name = base;
        let suffix = 2;
        while (taken.has(name)) {
          name = I18n.t("scripts.suffixedName", { n: suffix });
          suffix += 1;
        }
        const script = {
          name,
          description: "",
          code: I18n.t("scripts.defaultCode"),
        };
        Store.project.scripts.push(script);
        UiProject.markDirty();
        UiScripts.select(name);
        setStatus(I18n.t("scripts.created", { name: name }));
      },

      /** Opens the scripts view: the active one, the first one, or a new one. */
      show() {
        const active = UiScripts.activeScriptOrNull();
        if (active) {
          UiScripts.select(active.name);
          return;
        }
        if (Store.project.scripts.length > 0) {
          UiScripts.select(Store.project.scripts[0].name);
          return;
        }
        UiScripts.create();
      },

      /** Parameters of the code of the editor, already analysed. */
      analyzedParams(script) {
        const editor = document.getElementById("script-code");
        const code = editor && editor.value !== undefined ? editor.value : (script ? script.code : "");
        return SqlParams.analyzeCode(code, Store.project);
      },

      /** Chosen option of each parameter of the script. */
      selectionsFor(script, analysis) {
        const stored = (script && UiScripts.paramValues.get(script)) || new Map();
        return analysis.params.map((param) => {
          const selected = stored.get(param.source || param.raw);
          return Number.isInteger(selected) && selected >= 0 && selected < param.options.length
            ? selected
            : param.defaultIndex;
        });
      },

      /** Paints the bar of parameters of the open script: one drop-down per
       *  placeholder of its code, or the reason why it cannot be offered. A
       *  script has no fields, so its controls are headed «Parameter n». */
      renderParams() {
        const bar = document.getElementById("script-params");
        if (!bar) {
          return;
        }
        const script = UiScripts.activeScriptOrNull();
        bar.textContent = "";
        if (!script) {
          bar.hidden = true;
          return;
        }
        const analysis = UiScripts.analyzedParams(script);
        if (!analysis.ok || analysis.params.length === 0) {
          bar.hidden = true;
          return;
        }
        const selections = UiScripts.selectionsFor(script, analysis);
        UiScripts.lastParams = analysis.params;
        UiScripts.lastSelections = selections;
        bar.hidden = false;
        analysis.params.forEach((param, index) => {
          const item = document.createElement("span");
          item.className = "param";
          const header = document.createElement("span");
          header.className = "param-head";
          header.textContent = param.header || I18n.t("params.parameter", { n: index + 1 });
          header.title = I18n.t("params.chooseTip", { raw: param.raw });
          item.appendChild(header);
          if (param.error) {
            const error = document.createElement("span");
            error.className = "param-error";
            error.textContent = param.error;
            error.title = param.hint || param.error;
            item.appendChild(error);
          } else {
            const select = document.createElement("select");
            select.dataset.param = String(index);
            select.title = I18n.t("params.chooseTip", { raw: param.raw });
            select.setAttribute("aria-label", I18n.t("params.parameter", { n: index + 1 }));
            param.options.forEach((option, optionIndex) => {
              const choice = document.createElement("option");
              choice.value = String(optionIndex);
              choice.textContent = option.label;
              if (optionIndex === selections[index]) {
                choice.selected = true;
              }
              select.appendChild(choice);
            });
            select.value = String(selections[index]);
            item.appendChild(select);
          }
          bar.appendChild(item);
        });
      },

      /** Empties and hides the bar: it is only shown after running the script. */
      hideParams() {
        const bar = document.getElementById("script-params");
        if (!bar) {
          return;
        }
        bar.textContent = "";
        bar.hidden = true;
        UiScripts.lastParams = [];
        UiScripts.lastSelections = [];
      },

      /** Repaints the bar only when it is on screen (a language change). */
      refreshParams() {
        const bar = document.getElementById("script-params");
        if (!bar || bar.hidden) {
          return;
        }
        UiScripts.renderParams();
      },

      /** Remembers the value chosen in one drop-down of the bar and runs the
       *  script again. */
      async changeParam(index, selected) {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          return;
        }
        const param = UiScripts.lastParams[index];
        if (!param) {
          return;
        }
        const stored = new Map(UiScripts.paramValues.get(script) || []);
        stored.set(param.source || param.raw, selected);
        UiScripts.paramValues.set(script, stored);
        UiScripts.lastSelections[index] = selected;
        const result = await Busy.run(UiScripts.busyMessage(), () => UiScripts.run());
        if (result) {
          setStatus(I18n.t("params.changed", { name: script.name }));
        }
      },

      /** Selects a script and loads it into the editor. */
      select(name) {
        const script = Model.findScript(Store.project, name);
        if (!script) {
          return;
        }
        // Queries and scripts share one list: only one of them is ever open.
        Ui.state.activeQuery = null;
        Ui.state.activeScript = name;
        Ui.renderSidebarScripts();
        UiFolders.reveal("scripts", name);
        Ui.showView("script");
        document.getElementById("script-name").value = script.name;
        document.getElementById("script-description").value = script.description || "";
        document.getElementById("script-keywords").value = Ui.keywordsText(script.keywords);
        document.getElementById("script-code").value = script.code;
        UiFolders.fillEditorOptions("scripts");
        UiScripts.renderHelp();
        UiScripts.clearOutput();
        UiScripts.updateTestControls();
        setStatus(I18n.t("scripts.selected", { name: name }));
      },

      /** Paints the tip with the variables the script receives. */
      renderHelp() {
        document.getElementById("script-help").textContent = I18n.t("scripts.help");
      },

      /** Repaints the help of the open script, when that view is on screen. */
      renderIfVisible() {
        if (Ui.state.view === "script") {
          UiScripts.renderHelp();
        }
      },

      /** Renames the open script and rewrites the SQL and the literal accesses
       *  of the scripts that depend on it. */
      async renameFromInput() {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          return;
        }
        const input = document.getElementById("script-name");
        const name = input.value.trim();
        if (name === script.name) {
          input.value = script.name;
          return;
        }
        if (!name) {
          await Dialogs.alert(I18n.t("scripts.nameEmpty"));
          input.value = script.name;
          return;
        }
        if (Store.project.scripts.some((candidate) => candidate !== script && candidate.name === name)) {
          await Dialogs.alert(I18n.t("scripts.nameExists", { name: name }));
          input.value = script.name;
          return;
        }
        const oldName = script.name;
        const oldResolved = ProjectGraph.resolveSqlSource(Store.project, oldName);
        const newResolved = ProjectGraph.resolveSqlSource(Store.project, name);
        const canRewriteSql = oldResolved && oldResolved.kind === "script"
          && (!newResolved || newResolved.kind === "script");
        script.name = name;
        const changed = canRewriteSql
          ? SqlRename.renameTableInProject(Store.project, oldName, name)
          : 0;
        const scriptsChanged = ProjectGraph.renameScriptRefs(Store.project, "script", oldName, name);
        UiProject.markDirty();
        Model.renameObjectOrder(Store.project, "script", oldName, name);
        Ui.state.activeQuery = null;
        Ui.state.activeScript = name;
        Ui.renderAll();
        const note = changed === 0 && scriptsChanged === 0
          ? ""
          : I18n.t("scripts.renamedDependents", { queries: changed, scripts: scriptsChanged });
        setStatus(I18n.t("scripts.renamed", { name: name, note: note }));
      },

      /** Copies the name of the open script to the clipboard. */
      copyName() {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          return;
        }
        Ui.copyToClipboard(script.name, document.getElementById("script-name"), "scripts.nameCopied", script.name);
      },

      /** Copies the name of a script from its row of the sidebar. */
      copyNamed(name) {
        const script = Model.findScript(Store.project, name);
        if (!script) {
          return;
        }
        Ui.copyToClipboard(
          script.name,
          Ui.sidebarNameLabel("list-queries", script.name, "script"),
          "scripts.nameCopied",
          script.name,
        );
      },

      saveDescription() {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          return;
        }
        const value = document.getElementById("script-description").value.trim();
        if (value !== script.description) {
          script.description = value;
          UiProject.markDirty();
          Ui.renderSidebarScripts();
          setStatus(I18n.t("scripts.descriptionUpdated", { name: script.name }));
        }
      },

      /** Saves the keywords written in the editor (comma-separated). They are
       *  metadata: the script behaves the same, but they show in its tip. */
      saveKeywords() {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          return;
        }
        const input = document.getElementById("script-keywords");
        const keywords = Ui.parseKeywords(input.value);
        const current = script.keywords || [];
        if (keywords.join("\u0000") === current.join("\u0000")) {
          input.value = Ui.keywordsText(current);
          return;
        }
        if (keywords.length > 0) {
          script.keywords = keywords;
        } else {
          delete script.keywords;
        }
        input.value = Ui.keywordsText(keywords);
        UiProject.markDirty();
        Ui.renderSidebarScripts();
        setStatus(I18n.t("scripts.keywordsUpdated", { name: script.name }));
      },

      saveCode() {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          return;
        }
        const value = document.getElementById("script-code").value;
        if (value !== script.code) {
          script.code = value;
          UiProject.markDirty();
          Ui.renderSidebarScripts();
          UiDataLinks.update();
          UiScripts.hideParams();
        }
      },

      /** Deletes the open script after asking for confirmation. */
      async remove() {
        const script = UiScripts.activeScriptOrNull();
        if (script) {
          await UiScripts.removeScript(script.name);
        } else {
          setStatus(I18n.t("scripts.noScript"));
        }
      },

      /** Deletes the script with that name, with its bin icon. */
      async removeScript(name) {
        const script = Model.findScript(Store.project, name);
        if (!script) {
          return;
        }
        const dependents = ProjectGraph.dependentsOf(Store.project, "script", name);
        const warning = dependents.length === 0
          ? ""
          : I18n.t("scripts.dependentsWarning", {
            count: dependents.length,
            names: SqlRename.listNames(dependents.map((ref) => ref.name)),
          });
        if (!(await Dialogs.confirm(I18n.t("scripts.deleteConfirm", { name: name, warning: warning })))) {
          return;
        }
        const wasActive = Ui.state.activeScript === name;
        Store.project.scripts = Store.project.scripts.filter((candidate) => candidate !== script);
        if (wasActive) {
          Ui.state.activeScript = null;
        }
        UiProject.markDirty();
        Ui.renderAll();
        if (wasActive) {
          UiScripts.updateTestControls();
          Ui.showView("vacio");
        }
        const orphans = dependents.length === 0
          ? ""
          : I18n.t("scripts.orphans", { count: dependents.length, names: SqlRename.listNames(dependents.map((ref) => ref.name)) });
        setStatus(I18n.t("scripts.removed", { name: name, orphans: orphans }));
      },

      /** Moves a script one place up or down inside its folder, mixed with the
       *  queries that share the folder. */
      move(name, step) {
        const result = Model.moveObject(Store.project, "script", name, step);
        if (!result.ok) {
          if (result.error) {
            setStatus(result.error);
          }
          return;
        }
        UiProject.markDirty();
        Ui.renderSidebarScripts();
        setStatus(I18n.t(step < 0 ? "scripts.movedUp" : "scripts.movedDown", { name: name }));
      },

      /** Duplicates a script right after it and opens the copy. */
      duplicate(name) {
        const result = Model.duplicateItem(Store.project, name, "scripts");
        if (!result.ok) {
          setStatus(result.error);
          return;
        }
        UiProject.markDirty();
        UiScripts.select(result.item.name);
        setStatus(I18n.t("scripts.duplicated", { name: name, copy: result.item.name }));
      },

      /** Saves the current result as the asserted result of the script. */
      async saveTestWithBusy() {
        await Busy.run(UiScripts.busyMessage(), () => UiScripts.saveAsTest());
      },

      /** Runs the script and stores its result as its assert. */
      async saveAsTest() {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          setStatus(I18n.t("scripts.noScript"));
          return false;
        }
        UiScripts.paramValues.delete(script);
        const result = await UiScripts.run(true);
        if (!result) {
          return false;
        }
        const rows = result.rows.length;
        if (script.assert && !(await Dialogs.confirm(
          I18n.t("queries.confirmReplaceAssert", { name: script.name, assert: UiSummary.assertText(script), rows: ProjectTests.rowsText(rows) }),
        ))) {
          setStatus(I18n.t("queries.keptPreviousAssert", { name: script.name }));
          return false;
        }
        script.assert = Persistence.assertFromResult(result);
        UiProject.markDirty();
        Ui.renderAll();
        UiScripts.updateTestControls();
        setStatus(I18n.t("scripts.convertedToTest", { name: script.name, assert: UiSummary.assertText(script) }));
        return true;
      },

      /** Removes the asserted result of the open script. */
      async removeTest() {
        const script = UiScripts.activeScriptOrNull();
        if (!script || !script.assert) {
          return false;
        }
        if (!(await Dialogs.confirm(I18n.t("scripts.confirmRemoveTest", { name: script.name })))) {
          return false;
        }
        delete script.assert;
        UiProject.markDirty();
        Ui.renderAll();
        UiScripts.updateTestControls();
        setStatus(I18n.t("scripts.testRemoved", { name: script.name }));
        return true;
      },

      /** Enables “Remove test” only when the open script checks something. */
      updateTestControls() {
        const script = UiScripts.activeScriptOrNull();
        document.getElementById("btn-script-quitar-test").disabled = !(script && script.assert);
      },

      /** Enables “Create table…” only when the script has a result with rows. */
      updateCreateTableButton() {
        const result = UiScripts.lastResult;
        document.getElementById("btn-script-create-table").disabled = !(result && result.rows.length > 0);
      },

      /** Opens the shared create-table window with the script result. */
      openCreateTable() {
        const script = UiScripts.activeScriptOrNull();
        UiQueries.openCreateTable(UiScripts.lastResult, script ? script.name : "");
      },

      /** Opens the shared CSV window with the script result. */
      openCsv() {
        const script = UiScripts.activeScriptOrNull();
        UiQueries.openCsv(UiScripts.lastResult, script ? script.name : "", "scripts");
      },

      /** Message of the waiting window while the script runs. */
      busyMessage() {
        const script = UiScripts.activeScriptOrNull();
        return script
          ? I18n.t("busy.runningScript", { name: script.name })
          : I18n.t("busy.working");
      },

      /** Runs the script with the waiting window on screen. */
      async runWithBusy() {
        await Busy.run(UiScripts.busyMessage(), () => UiScripts.run());
      },

      /** The engine lives in ScriptRunner; these wrappers keep the public
       *  surface of the script view (and its tests) stable. */
      tablesForScript() {
        return ScriptRunner.tablesForScript(Store.project);
      },

      queriesForScript() {
        return ScriptRunner.queriesForScript(Store.project);
      },

      isPlainObject(value) {
        return ScriptRunner.isPlainObject(value);
      },

      cell(value) {
        return ScriptRunner.cell(value);
      },

      normalizeResult(value) {
        return ScriptRunner.normalizeResult(value);
      },

      describeError(error, code) {
        return ScriptRunner.describeError(error, code);
      },

      /** Runs the open script and paints its result or its error. */
      async run(defaultParams) {
        const script = UiScripts.activeScriptOrNull();
        if (!script) {
          setStatus(I18n.t("scripts.noScript"));
          return null;
        }
        UiScripts.saveCode();
        const analysis = UiScripts.analyzedParams(script);
        const selections = defaultParams || !analysis.ok
          ? null
          : UiScripts.selectionsFor(script, analysis);
        const outcome = await ScriptRunner.execute(script, Store.project, null, selections);
        UiScripts.clearOutput();
        if (!outcome.ok) {
          UiScripts.showError(outcome.error);
          UiScripts.renderParams();
          setStatus(outcome.error.message);
          return null;
        }
        UiScripts.showResult(outcome.result, outcome.ms);
        UiScripts.renderParams();
        const msText = outcome.ms < 0.05 ? "<0.05" : outcome.ms.toFixed(1);
        setStatus(I18n.t("scripts.executed", {
          name: script.name,
          rows: outcome.result.rows.length,
          ms: msText,
        }));
        return outcome.result;
      },

      /** Error panel with the message and, when known, the position. */
      showError(info) {
        const panel = document.getElementById("script-error");
        panel.textContent = "";
        const title = document.createElement("b");
        title.textContent = info.title || I18n.t("scripts.errorTitle");
        panel.appendChild(title);
        const message = document.createElement("div");
        message.textContent = info.message;
        panel.appendChild(message);
        if (info.line !== undefined && info.col !== undefined) {
          const position = document.createElement("div");
          position.className = "muted";
          position.textContent = I18n.t("queries.errorPosition", { line: info.line, col: info.col });
          panel.appendChild(position);
        }
        if (info.hint) {
          const hint = document.createElement("div");
          hint.textContent = I18n.t("misc.hint", { hint: info.hint });
          panel.appendChild(hint);
        }
        panel.hidden = false;
      },

      /** Empties the plan, the error, the result and the pagination. */
      clearOutput() {
        document.getElementById("script-plan").textContent = "";
        const panel = document.getElementById("script-error");
        panel.hidden = true;
        panel.textContent = "";
        document.getElementById("script-result").textContent = "";
        document.getElementById("script-paginacion").hidden = true;
        UiScripts.lastResult = null;
        UiScripts.lastMs = null;
        UiScripts.page = 0;
        UiScripts.selectedRow = null;
        UiScripts.updateCreateTableButton();
        UiScripts.hideParams();
      },

      /** Shows the result and its summary line. */
      showResult(result, ms) {
        UiScripts.lastResult = result;
        UiScripts.lastMs = ms;
        UiScripts.page = 0;
        UiScripts.selectedRow = null;
        UiScripts.updateCreateTableButton();
        UiScripts.renderResult();
        const msText = ms < 0.05 ? "<0.05" : ms.toFixed(1);
        document.getElementById("script-plan").textContent = I18n.t("scripts.resultSummary", {
          rows: result.rows.length,
          ms: msText,
        });
      },

      /** Paints the current page of the result and its pagination bar. */
      renderResult() {
        const container = document.getElementById("script-result");
        const paginacion = document.getElementById("script-paginacion");
        container.textContent = "";
        const result = UiScripts.lastResult;
        if (!result) {
          paginacion.hidden = true;
          return;
        }
        paginacion.hidden = false;
        const info = Utils.pageInfo(result.rows.length, UiScripts.page, Viewer.pageSize);
        UiScripts.page = info.page;
        document.getElementById("script-res-pag-info").textContent = info.text;
        document.getElementById("btn-script-res-pag-first").disabled = info.page === 0;
        document.getElementById("btn-script-res-pag-prev").disabled = info.page === 0;
        document.getElementById("btn-script-res-pag-next").disabled = info.page >= info.pages - 1;
        document.getElementById("btn-script-res-pag-last").disabled = info.page >= info.pages - 1;

        const box = document.createElement("div");
        box.className = "box-table";
        const grid = document.createElement("table");
        grid.className = "grid";
        const head = document.createElement("thead");
        const headRow = document.createElement("tr");
        result.columns.forEach((name) => {
          const th = document.createElement("th");
          th.textContent = name;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        grid.appendChild(head);

        const body = document.createElement("tbody");
        result.rows.slice(info.startIndex, info.endIndex).forEach((values, offset) => {
          const index = info.startIndex + offset;
          const tr = document.createElement("tr");
          tr.dataset.index = String(index);
          if (UiScripts.selectedRow === index) {
            tr.classList.add("row-selected");
          }
          values.forEach((value) => {
            const td = document.createElement("td");
            if (value === null) {
              td.className = "cell-null";
            } else if (typeof value === "number") {
              td.className = "count";
            }
            td.textContent = Utils.formatValue(value);
            tr.appendChild(td);
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
        box.appendChild(grid);
        container.appendChild(box);
        Viewer.updateScriptMeta();
      },

      changeResultPage(delta) {
        UiScripts.goToResultPage(UiScripts.page + delta);
      },

      goToLastResultPage() {
        if (!UiScripts.lastResult) {
          return;
        }
        const info = Utils.pageInfo(UiScripts.lastResult.rows.length, 0, Viewer.pageSize);
        UiScripts.goToResultPage(info.pages - 1);
      },

      goToResultPage(page) {
        if (!UiScripts.lastResult) {
          return;
        }
        UiScripts.page = page;
        UiScripts.renderResult();
      },

      selectResultRow(index) {
        if (UiScripts.selectedRow === index) {
          return;
        }
        UiScripts.selectedRow = index;
        document.querySelectorAll("#script-result tbody tr.row-selected").forEach((row) => row.classList.remove("row-selected"));
        const row = document.querySelector(`#script-result tbody tr[data-index="${index}"]`);
        if (row) {
          row.classList.add("row-selected");
        }
      },
    };

