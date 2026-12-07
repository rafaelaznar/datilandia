#!/usr/bin/env node
"use strict";

/* Build helper: embeds the example projects in the HTML pages, gzipped and
   encoded in base64, so the Tests window can open them even from file://.
   Usage: node embed-samples.js build/datilandia.html ... */

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = __dirname;
const SAMPLES = {
  es: {
    education: "samples/es/educacion/pruebas-sql-educacion-es.json",
    enterprise: "samples/es/empresa/pruebas-sql-empresa-es.json",
    health: "samples/es/salud/pruebas-sql-salud-es.json",
  },
  en: {
    education: "samples/en/education/tests-sql-education-en.json",
    enterprise: "samples/en/enterprise/tests-sql-enterprise-en.json",
    health: "samples/en/health/tests-sql-health-en.json",
  },
};

const payload = {};
Object.keys(SAMPLES).forEach((language) => {
  payload[language] = {};
  Object.keys(SAMPLES[language]).forEach((domain) => {
    const relative = SAMPLES[language][domain];
    const absolute = path.join(ROOT, relative);
    const bytes = fs.readFileSync(absolute);
    payload[language][domain] = {
      file: path.basename(relative),
      data: zlib.gzipSync(bytes, { level: 9 }).toString("base64"),
    };
  });
});

const tag = `<script id="samples-data" type="application/json">${JSON.stringify(payload)}</script>`;
const marker = "<!-- samples-data -->";
const targets = process.argv.slice(2);
if (targets.length === 0) {
  console.error("embed-samples: no HTML file given");
  process.exit(1);
}
targets.forEach((target) => {
  const html = fs.readFileSync(target, "utf8");
  if (!html.includes(marker)) {
    console.error(`embed-samples: marker not found in ${target}`);
    process.exit(1);
  }
  fs.writeFileSync(target, html.replace(marker, tag));
  console.log(`OK  samples embedded in ${target} (${Math.round(tag.length / 1024)} KiB)`);
});
