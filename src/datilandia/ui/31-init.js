/* datilandia · ui · 31-init (index.html 43664-43746) */
"use strict";

    /* =====================================================================
       12 · INITIALISATION
       ===================================================================== */
    const App = {
      init() {
        Theme.load();
        Dialogs.bind();
        Busy.bind();
        UiProject.bind();
        UiPartialFiles.bind();
        Ui.bind();
        UiSearch.bind();
        UiSummary.bind();
        UiRelations.bind();
        UiSidebar.bind();
        UiSplit.bind();
        UiFolders.bind();
        UiKeywordSearch.bind();
        UiDescriptionPreview.bind();
        UiQueries.bind();
        UiScripts.bind();
        UiFormat.bind();
        UiQueryInsert.bind();
        UiDataLinks.bind();
        UiDependencies.bind();
        UiTableCsv.bind();
        UiJsonExport.bind();
        UiImport.bind();
        UiImportTypes.bind();
        UiUpdateTable.bind();
        UiMergeTables.bind();
        UiGlobal.bind();
        Settings.bind();
        Theme.bind();
        UiTests.bind();
        UiAutoTests.bind();
        UiSibylTests.bind();
        UiHeaderMenus.bind();
        UiSamples.bind();
        UiLanguage.bind();
        Settings.apply();
        // The name of a project that has none is a label, so it is written in
        // the language the interface starts in (and the project bar shows it).
        Store.project.name = I18n.t("misc.untitled");
        UiProject.showName();
        Ui.showView("vacio");
        Ui.renderAll();
        setStatus(I18n.t("misc.readyToImport"));
      },

      /** Repaints the sidebar lists and the active view. */
      refresh() {
        Ui.renderAll();
      },
    };

    /** Public API for self-tests and external automation. */
    window.datilandia.api = {
      Utils,
      Model,
      Persistence,
      PartialProject,
      Importer,
      Search,
      Settings,
      SqlLexer,
      SqlParser,
      SqlValidator,
      SqlViews,
      SqlPlanner,
      SqlExecutor,
      SqlEngine,
      PivotEngine,
      PivotParser,
      SqlParams,
      SqlRename,
      SqlFormatter,
      JsFormatter,
      ProjectGraph,
      ProjectTests,
      ScriptRunner,
      Sibyl: globalThis.Sibyl,
      sibyl: globalThis.sibyl,
      SibylTests: globalThis.SibylTests,
      runSibylTests: globalThis.runSibylTests,
      UiSibylTests,
      UiFormat,
      UiScripts,
      UiDataLinks,
      UiDependencies,
      Dialogs,
      Theme,
    };

    document.addEventListener("DOMContentLoaded", () => App.init());
