# datilandia

https://rafaelaznar.github.io/datilandia/

**DATILANDIA** is a data analysis notebook: you **import** files or paste text, **JSON or CSV**, you **edit them as tables**, and you process them with the **SQL dialect** and with **JavaScript scripts**. Results are easily exportable to other programs in **CSV** format. Tables, queries, scripts and settings are saved together in **a project file in JSON format**. Everything runs entirely in the browser **without using local storage** and **without accessing the Internet**. Queries and scripts can also be **exported and imported separately**. A project can also contain **tests** (test mode): datilandia runs them when it is opened and shows you the report. The project also includes a **viewer** to see the marked queries and scripts and a **Markdown editor** to easily generate documents with the data. The project comes with **example files** that serve as tests. Press **Help** to open the complete help in another tab.

**Planilandia** is a viewer for the results of marked queries and scripts. It allows for **exporting** results to **SVG** format. Sample files can be opened to test the program.

**Markilandia** is a Markdown editor where you **edit** a document with the possibility of adding data from a query or a script created in a **DATILANDIA** project. It also allows you to **preview** Markdown files with the data. The project comes with **example files** that serve as tests.

## Philosophy

* Concerning the architecture, the project is designed modularly, sharing the same code between datilandia, markilandia and planilandia. The project is designed to be **easily maintainable** and **easily extendable**. The sources live in `src/` as independent modules, and bash scripts bundle the three projects into three single distributable files. The **released files** therefore remain monolithic blocks, so they can be used in any browser without Internet, from a directory, or even from a virtual environment where linked files cannot be loaded through URLs.
* Never access the Internet under any circumstances.
* Do not use local storage: operate everything in the browser's memory.
* Simplify processes and the interface.
* Offer the widest possible SQL dialect, and also JavaScript for scripts.
* Bundle the **Sibyl** functional library for the scripts: `sibyl` (also `Sibyl` and `from`) is available inside every script, so rows can be filtered, grouped, joined and sorted with a fluent API without leaving the browser. Its EBNF specification, guide and test suite live in `src/sibyl/`; run `node src/sibyl/sibyl.node.js` to execute the tests.
* The formal grammar of the SQL and PIVOT query language lives in `src/datilandia/sql.ebnf` (EBNF), next to the engine that implements it.
* Simplify type management to three types: string, number and boolean. Dates and other complex types are for the user to handle.
* For any change, always include tests, both internal and external, in the test files.
* Continue with the MIT license forever.

## Building

The sources live in `src/`:

* `src/datilandia/engine/` is the canonical engine shared by the three applications.
* `src/datilandia/ui/` is datilandia's interface.
* `src/planilandia/ui/` is planilandia's viewer-specific interface; the rest of its UI is shared with datilandia.
* `src/markilandia/` is markilandia's Markdown application.

Each build script generates a self-contained monolith in `build/`, a modular entry next to it, a modular entry under `src/`, and a small redirect at the repository root:

```bash
./build-datilandia.sh
./build-planilandia.sh
./build-markilandia.sh
```

`build-datilandia.sh` uses `node` (through `embed-samples.js`) to compress and embed the example projects in the three datilandia HTML files, so the **Tests** window can open them even from `file://`.

Outputs:

* `build/datilandia.html` — monolith, no external references.
* `build/planilandia.html` — monolith, no external references.
* `build/markilandia.html` — monolith, no external references.
* `build/<app>.modular.html` — modular entry that loads `../src/` from `build/`.
* `src/datilandia.modular.html` — real modular entry for datilandia (loads `datilandia/...`).
* `src/planilandia.modular.html` — real modular entry for planilandia.
* `src/markilandia.modular.html` — real modular entry for markilandia.
* `index.html` — small redirect to `src/datilandia.modular.html`.
* `planilandia.html` — small redirect to `src/planilandia.modular.html`.
* `markilandia.html` — small redirect to `src/markilandia.modular.html`.

### Publishing on an HTTP server

Publish the repository root, including `src/`. The server serves `index.html` by default; that file redirects to `src/datilandia.modular.html`, which loads datilandia's modules. `planilandia.html` and `markilandia.html` redirect to their respective modular entries. No build step is needed for this modular mode, but the three build scripts keep the redirects, the modular entries and the monoliths in sync.

For a single-file distribution, use `build/datilandia.html`, `build/planilandia.html` or `build/markilandia.html`. They contain everything inline, have no external references and work from `file://`. Planilandia and markilandia always use datilandia's engine, never a copy.

## Tests

* The **Tests** window of datilandia runs the in-browser battery (model, persistence, SQL, scripts and interface). Every change must add cases there.
* `node tests/samples.test.js` checks, without a browser, that the six sample projects have a valid multilevel folder tree and that their Markdown documents follow the same hierarchy.
* `node tests/format.test.js` checks, without a browser, that the SQL and JavaScript formatters keep every token, are idempotent, format the six sample projects and that the Format button and its messages are wired.

## License

* This project uses marked v12.0.2 Copyright (c) 2011-2024, Christopher Jeffrey. (MIT Licensed)
* This project is licensed under the MIT License

## Final thoughts

* " You can't fence in the sea: if someone blocks your processing tools, use your knowledge to work around it."
