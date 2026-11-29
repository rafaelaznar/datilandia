# datilandia

https://rafaelaznar.github.io/datilandia/

**DATILANDIA** is a single-file data analysis notebook: you **import** files or paste text, **JSON or CSV**, you **edit them as tables**, and you process them with the **SQL dialect** and with **JavaScript scripts**. Results are easily exportable to other programs in **CSV** format. Tables, queries, scripts and settings are saved together in **a project file in JSON format**. Everything runs entirely in the browser **without using local storage** and **without accessing the Internet**. Queries and scripts can also be **exported and imported separately**. A project can also contain **tests** (test mode): datilandia runs them when it is opened and shows you the report. The project also includes a **viewer** to see the marked queries and scripts and a **Markdown editor** to easily generate documents with the data. The project comes with **example files** that serve as tests. Press **Help** to open the complete help in another tab.

## Philosophy

* Keep the files as monolithic blocks, without splitting them, so they can run from any browser without Internet, from a directory, or even from a virtual environment where linked files cannot be loaded through URLs.
* Never access the Internet under any circumstances.
* Do not use local storage: operate everything in the browser's memory.
* Simplify processes and the interface.
* Offer the widest possible SQL dialect, and also JavaScript for scripts.
* Simplify type management to three types: string, number and boolean. Dates and other complex types are for the user to handle.
* For any change, always include tests, both internal and external, in the test files.
* Continue with the MIT license forever.

## License

* This project uses marked v12.0.2 Copyright (c) 2011-2024, Christopher Jeffrey. (MIT Licensed)
* This project is licensed under the MIT License

## Final thoughts

* " You can't fence in the sea: if someone blocks your processing tools, use your knowledge to work around it."
