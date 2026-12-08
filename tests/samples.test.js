#!/usr/bin/env node
"use strict";

/* External checks of the sample projects: their folder tree must be valid and
   deep enough, and their Markdown documents must follow the same hierarchy.
   Run with `node tests/samples.test.js`. */

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const ROOT = path.join(__dirname, "..");
const SAMPLES = [
  ["es", "educacion", "samples/es/educacion/pruebas-sql-educacion-es.json"],
  ["es", "empresa", "samples/es/empresa/pruebas-sql-empresa-es.json"],
  ["es", "salud", "samples/es/salud/pruebas-sql-salud-es.json"],
  ["en", "education", "samples/en/education/tests-sql-education-en.json"],
  ["en", "enterprise", "samples/en/enterprise/tests-sql-enterprise-en.json"],
  ["en", "health", "samples/en/health/tests-sql-health-en.json"],
];

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

function depthOf(parents, name) {
  let depth = 0;
  const seen = new Set([name]);
  let parent = parents[name];
  while (parent && !seen.has(parent)) {
    depth += 1;
    seen.add(parent);
    parent = parents[parent];
  }
  return depth;
}

function pathOf(parents, name) {
  const chain = [];
  const seen = new Set();
  let current = name;
  while (current && !seen.has(current)) {
    seen.add(current);
    chain.unshift(current);
    current = parents[current];
  }
  return chain.join(" / ");
}

function readSample(relative) {
  const project = JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));
  const markdown = fs.readFileSync(path.join(ROOT, relative.replace(/\.json$/, ".md")), "utf8");
  return { project, markdown };
}

function assertProject(label, project) {
  const folders = project.folders;
  const parents = project.folderParents || {};
  const known = new Set(folders);
  assert.equal(known.size, folders.length, `${label}: folder names are unique`);
  assert.ok(folders.length > 0, `${label}: declares folders`);

  const children = new Map(folders.map((name) => [name, []]));
  folders.forEach((name) => {
    const parent = parents[name];
    if (parent) {
      assert.ok(known.has(parent), `${label}: the parent «${parent}» of «${name}» exists`);
      children.get(parent).push(name);
    }
    const seen = new Set([name]);
    let current = parent;
    while (current) {
      assert.ok(!seen.has(current), `${label}: no cycles at «${name}»`);
      seen.add(current);
      current = parents[current];
    }
  });

  const preorder = [];
  folders.filter((name) => !parents[name]).forEach(function visit(name) {
    preorder.push(name);
    children.get(name).forEach(visit);
  });
  assert.deepEqual(preorder, folders, `${label}: folders are in preorder`);

  const depths = folders.map((name) => depthOf(parents, name));
  assert.ok(depths.some((depth) => depth >= 2), `${label}: has folders at three levels`);
  assert.ok(folders.some((name) => pathOf(parents, name).split(" / ").length >= 3), `${label}: builds deep paths`);

  project.queries.forEach((query) => {
    assert.ok(known.has(query.folder), `${label}: the folder of query «${query.name}» exists`);
  });
  (project.scripts || []).forEach((script) => {
    assert.ok(known.has(script.folder), `${label}: the folder of script «${script.name}» exists`);
  });
  return { folders, parents };
}

function assertMarkdown(label, project, markdown) {
  const folders = new Set(project.folders);
  const parents = project.folderParents || {};
  const lines = markdown.split("\n");
  const seenFolders = new Set();
  let section = null;
  let current = null;
  let inFence = false;
  let deepFolders = 0;

  lines.forEach((line, index) => {
    if (/^```/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) {
      return;
    }
    const match = /^(#{1,6}) (.*)$/.exec(line);
    if (!match) {
      return;
    }
    const level = match[1].length;
    const text = match[2];
    if (level === 1) {
      return;
    }
    if (level === 2) {
      section = text;
      current = null;
      return;
    }
    assert.ok(section !== null, `${label}:${index + 1}: heading inside a section`);
    if (folders.has(text)) {
      const expected = 3 + depthOf(parents, text);
      assert.equal(level, expected, `${label}:${index + 1}: folder «${text}» has level ${expected}`);
      seenFolders.add(text);
      current = text;
      if (expected === 5) {
        deepFolders += 1;
      }
      return;
    }
    assert.ok(current !== null, `${label}:${index + 1}: item «${text}» hangs from a folder`);
    const expected = 4 + depthOf(parents, current);
    assert.equal(level, expected, `${label}:${index + 1}: item «${text}» has level ${expected}`);
  });

  assert.ok(deepFolders > 0, `${label}: the document paints a third level of folders`);
  project.folders.forEach((folder) => {
    assert.ok(seenFolders.has(folder), `${label}: the folder «${folder}» is in the document`);
  });
  project.queries.forEach((query) => {
    assert.ok(markdown.includes(`{{query:${query.name}}}`), `${label}: query «${query.name}» is embedded`);
  });
  (project.scripts || []).forEach((script) => {
    assert.ok(markdown.includes(`{{script:${script.name}}}`), `${label}: script «${script.name}» is embedded`);
  });
}

SAMPLES.forEach(([language, domain, relative]) => {
  test(`${language}/${domain}: project`, () => {
    const { project } = readSample(relative);
    assertProject(`${language}/${domain}`, project);
  });
  test(`${language}/${domain}: markdown`, () => {
    const { project, markdown } = readSample(relative);
    assertProject(`${language}/${domain}`, project);
    assertMarkdown(`${language}/${domain}`, project, markdown);
  });
});

let failed = 0;
tests.forEach(({ name, fn }) => {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(`     ${String(error.message || error).split("\n")[0]}`);
  }
});
console.log(`\n${tests.length - failed}/${tests.length} sample checks passed`);
if (failed > 0) {
  process.exitCode = 1;
}
