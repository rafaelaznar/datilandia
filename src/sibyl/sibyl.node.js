#!/usr/bin/env node
// SIBYL - Node runner for sibyl.test.js.
//
// Usage:
//   node sibyl.node.js                 run every test
//   node sibyl.node.js --json          machine-readable report
//   node sibyl.node.js --quiet         only the final summary
//   node sibyl.node.js --filter=join   run the tests whose name contains "join"
//
// The runner only loads the two classic scripts; it does not eval, compile or
// interpret test code. Exit code: 0 when every selected test passes, 1 when any
// test fails or the runner cannot start.

"use strict";

const path = require("path");

require(path.join(__dirname, "sibyl.js"));
const suite = require(path.join(__dirname, "sibyl.test.js"));

const args = process.argv.slice(2);
const json = args.includes("--json");
const quiet = args.includes("--quiet");
const filterArg = args.find((arg) => arg.startsWith("--filter="));
const filter = filterArg ? filterArg.slice("--filter=".length).toLowerCase() : "";

const selected = filter
  ? suite.tests.filter((item) => item.name.toLowerCase().includes(filter))
  : suite.tests;

const line = "=".repeat(72);

(async () => {
  if (selected.length === 0) {
    console.error(`No test matches "${filter}".`);
    process.exitCode = 1;
    return;
  }

  if (!quiet && !json) {
    console.log(line);
    console.log(`Sibyl test runner · ${selected.length} test(s)${filter ? ` matching "${filter}"` : ""}`);
    console.log(line);
  }

  const started = Date.now();
  const results = [];

  for (const { name, category, fn } of selected) {
    try {
      await fn();
      results.push({ name, category: category ?? "Core", ok: true });
    } catch (error) {
      results.push({
        name,
        category: category ?? "Core",
        ok: false,
        error: error instanceof Error ? error.stack || error.message : String(error),
      });
    }
  }

  const failed = results.filter((item) => !item.ok);
  const passed = results.length - failed.length;
  const durationMs = Date.now() - started;

  if (json) {
    console.log(JSON.stringify({
      total: results.length,
      passed,
      failed: failed.length,
      durationMs,
      categories: [...new Set(results.map((item) => item.category))],
      results,
    }, null, 2));
  } else {
    const categories = new Map();
    for (const result of results) {
      const count = categories.get(result.category) ?? { total: 0, passed: 0, failed: 0 };
      count.total += 1;
      if (result.ok) count.passed += 1;
      else count.failed += 1;
      categories.set(result.category, count);
    }

    if (!quiet) {
      for (const [category, count] of categories) {
        console.log(
          `${category.padEnd(28)} ${String(count.total).padStart(4)} tests · ` +
          `${String(count.passed).padStart(4)} passed · ${String(count.failed).padStart(3)} failed`,
        );
      }
      console.log(line);
    }

    for (const result of failed) {
      console.log(`FAIL  ${result.name}`);
      console.log(String(result.error).split("\n").map((text) => `      ${text}`).join("\n"));
    }

    console.log(
      `${failed.length === 0 ? "PASS" : "FAIL"}  ${passed}/${results.length} tests · ` +
      `${durationMs} ms`,
    );
  }

  process.exitCode = failed.length === 0 ? 0 : 1;
})().catch((error) => {
  console.error("Sibyl runner failed:", error);
  process.exitCode = 1;
});
