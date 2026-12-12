/*
 * What a deploy publishes.
 *
 * Cloudflare Workers Builds deploys this repository with wrangler.jsonc, whose
 * assets directory is the whole checkout. Until 2026-12-04 there was no
 * .assetsignore, so the live site served README.md, review.md, LICENSE, the
 * tests, the CI workflow, js/age.js (with a date of birth in it) and the
 * generated wrangler.jsonc, from a repository the author keeps private.
 *
 * These tests work out the upload list the way Wrangler does and check it
 * against what the pages actually need. Wrangler matches .assetsignore with
 * the `ignore` npm package (gitignore semantics) and always leaves out
 * /.assetsignore, /_headers and /_redirects. Rather than reimplement gitignore,
 * the file is held to one shape that is easy to read exactly: `/*` to ignore
 * everything at the top level, then `!/name` or `!/name/` lines letting the
 * site's own files and folders back in. A line of any other shape fails the
 * test, so the reading below cannot silently disagree with Wrangler's.
 * (Checked once against `ignore` 5.3.2 and 7.0.10 and against git: all three
 * agree with this reading for every file in the tree.)
 */

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const SITE = "https://manishmajhi.com.np/";

const read = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

/* Always left out by Wrangler, whatever .assetsignore says. */
const WRANGLER_SKIPS = [".assetsignore", "_headers", "_redirects"];

/* JSONC with whole-line // comments only, which is all wrangler.jsonc uses. */
function readJsonc(relative) {
  const lines = read(relative).split(/\r?\n/).filter((line) => !/^\s*\/\//.test(line));
  return JSON.parse(lines.join("\n"));
}

/*
 * The top-level names .assetsignore lets through, or null when there is no
 * .assetsignore and everything goes (bar .git, which the live site answered
 * 404 for even then).
 */
function allowlist() {
  if (!fs.existsSync(path.join(ROOT, ".assetsignore"))) return null;
  const rules = read(".assetsignore")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  assert.equal(rules[0], "/*", ".assetsignore must start by ignoring everything with /*");
  const allowed = [];
  for (const rule of rules.slice(1)) {
    const match = rule.match(/^!\/([A-Za-z0-9._-]+)\/?$/);
    assert.ok(match, "this test only reads `!/name` allowlist lines, not: " + rule);
    allowed.push(match[1]);
  }
  return allowed;
}

function walk(relative, into) {
  const absolute = path.join(ROOT, relative);
  if (fs.statSync(absolute).isDirectory()) {
    for (const entry of fs.readdirSync(absolute)) walk(path.posix.join(relative, entry), into);
  } else {
    into.push(relative);
  }
  return into;
}

/* Every file under the assets directory that a deploy would upload. */
function uploads() {
  const config = readJsonc("wrangler.jsonc");
  assert.equal(config.assets.directory, ".", "the assets directory moved; update this test");
  const allowed = allowlist();
  const files = [];
  for (const entry of fs.readdirSync(ROOT)) {
    if (WRANGLER_SKIPS.includes(entry)) continue;
    if (allowed ? !allowed.includes(entry) : entry === ".git") continue;
    walk(entry, files);
  }
  return files.sort();
}

/* The local files the pages ask for: href/src, and this site's absolute URLs. */
function referencedFiles() {
  const pages = uploads().filter((file) => file.endsWith(".html"));
  const wanted = new Set();
  for (const page of pages) {
    const html = read(page);
    for (const match of html.matchAll(/\b(href|src|content)="([^"]*)"/g)) {
      let target = match[2].split(/[?#]/)[0];
      /* content= is a URL only in og:image and its kind; anything else is text. */
      if (match[1] === "content" && !target.startsWith(SITE)) continue;
      if (target.startsWith(SITE)) {
        target = target.slice(SITE.length);
      } else if (/^([a-z]+:|\/\/|#)/i.test(target) || !/\.[a-z0-9]+$/i.test(target)) {
        continue;
      } else {
        target = path.posix.join(path.posix.dirname(page), target);
      }
      if (target === "" || target.endsWith("/")) target += "index.html";
      wanted.add(path.posix.normalize(target));
    }
  }
  /* A stylesheet a page loads uses what its url()s name: the font files. */
  for (const sheet of [...wanted].filter((file) => file.endsWith(".css"))) {
    if (!fs.existsSync(path.join(ROOT, sheet))) continue;
    for (const match of read(sheet).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      const target = match[1].split(/[?#]/)[0];
      if (/^([a-z]+:|\/\/|#)/i.test(target)) continue;
      wanted.add(path.posix.normalize(path.posix.join(path.posix.dirname(sheet), target)));
    }
  }
  return wanted;
}

test("wrangler.jsonc is the configuration Workers Builds generated", () => {
  const config = readJsonc("wrangler.jsonc");
  assert.deepEqual(config, {
    $schema: "node_modules/wrangler/config-schema.json",
    name: "home",
    compatibility_date: "2026-11-18",
    observability: { enabled: true },
    assets: { directory: "." },
  });
});

/*
 * The live consequence this file exists for: every one of these returned 200
 * on manishmajhi.com.np on 2026-12-04.
 */
test("nothing private is uploaded", () => {
  const published = uploads();
  const leaks = published.filter((file) =>
    /^(README\.md|review\.md|LICENSE|wrangler\.jsonc|\.assetsignore|SECRETS-TODO\.md)$/.test(file) ||
    /^(tests|\.github|\.git|js|node_modules)\//.test(file),
  );
  assert.deepEqual(leaks, []);
});

/*
 * The general rule: what is uploaded is a page, robots.txt, sitemap.xml, or
 * something a page refers to. Anything else is a file nobody asked to publish.
 */
test("everything uploaded is a page or something a page uses", () => {
  const wanted = referencedFiles();
  const extra = uploads().filter(
    (file) => !file.endsWith(".html") && !["robots.txt", "sitemap.xml"].includes(file) && !wanted.has(file),
  );
  assert.deepEqual(extra, []);
});

/* And the other direction: the allowlist must not leave out what a page needs. */
test("everything a page uses is uploaded", () => {
  const published = new Set(uploads());
  const missing = [...referencedFiles()].filter((file) => !published.has(file));
  assert.deepEqual(missing, []);
});

test("both pages, robots.txt and sitemap.xml are uploaded", () => {
  const published = uploads();
  for (const file of ["index.html", "devi/index.html", "robots.txt", "sitemap.xml"]) {
    assert.ok(published.includes(file), file + " would not be deployed");
  }
});
