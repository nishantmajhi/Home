/*
 * What search engines and link previews read: robots.txt, sitemap.xml and the
 * social card tags. The site is public and gets full SEO (the author's
 * decision, 2026-12-04); the repository behind it is private.
 *
 * Cloudflare may prepend a managed block to robots.txt when it serves it
 * (content-signal comments, and Disallow groups for AI crawlers if blocking is
 * switched on in the dashboard). Those are separate groups for named user
 * agents, and crawlers combine groups for the same agent (RFC 9309), so the
 * file here only has to be right on its own.
 */

"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const SITE = "https://manishmajhi.com.np/";
const PAGES = ["index.html", "devi/index.html"];

const read = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");
const exists = (relative) => fs.existsSync(path.join(ROOT, relative));

function meta(html, key) {
  const match = html.match(
    new RegExp('<meta\\s+(?:name|property)="' + key + '"\\s+content="([^"]*)"', "i"),
  );
  return match ? match[1] : null;
}

function canonical(html) {
  const match = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
  return match ? match[1] : null;
}

/* robots.txt as RFC 9309 groups: [{ agents, rules }], plus Sitemap lines. */
function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    assert.ok(match, "robots.txt line is not `field: value`: " + raw);
    const field = match[1].toLowerCase();
    const value = match[2].trim();
    if (field === "sitemap") {
      sitemaps.push(value);
      continue;
    }
    if (field === "user-agent") {
      if (!lastWasAgent) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    assert.ok(current, "a rule before any User-agent: " + raw);
    current.rules.push({ field, value });
    lastWasAgent = false;
  }
  return { groups, sitemaps };
}

function sitemapUrls() {
  const xml = read("sitemap.xml");
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  return [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
}

test("robots.txt lets every crawler in and points at the sitemap", () => {
  assert.ok(exists("robots.txt"), "there is no robots.txt");
  const { groups, sitemaps } = parseRobots(read("robots.txt"));
  const everyone = groups.filter((group) => group.agents.includes("*"));
  assert.equal(everyone.length, 1, "expected one User-agent: * group");
  const disallowed = everyone[0].rules.filter((rule) => rule.field === "disallow" && rule.value);
  assert.deepEqual(disallowed, [], "the public site disallows something");
  assert.deepEqual(sitemaps, [SITE + "sitemap.xml"]);
});

/*
 * Both pages, at their canonical URLs. /devi/ is listed at the author's
 * request (2026-12-04): nothing links to it but the poem's heading, and it
 * asks to be indexed.
 */
test("the sitemap lists both pages by their canonical URLs", () => {
  assert.ok(exists("sitemap.xml"), "there is no sitemap.xml");
  const listed = sitemapUrls();
  const canonicals = PAGES.map((page) => canonical(read(page)));
  assert.deepEqual(listed, canonicals);
});

test("no page the sitemap lists asks not to be indexed", () => {
  for (const page of PAGES) {
    const robots = meta(read(page), "robots");
    assert.ok(robots === null || !/noindex/i.test(robots), page + " says " + robots);
  }
});

/*
 * A link preview with no picture. The poem uses the yantra picture, at the
 * author's request (2026-12-04), so both pages carry one. twitter:image falls
 * back to og:image on X, but not on every consumer, so both are stated and
 * must agree.
 */
test("both pages have a social card with an image and its alt text", () => {
  for (const page of PAGES) {
    const html = read(page);
    const image = meta(html, "og:image");
    assert.ok(image, page + " has no og:image");
    assert.ok(image.startsWith(SITE), page + ": og:image is not on this site: " + image);
    assert.ok(exists(image.slice(SITE.length)), page + ": " + image + " is not in the repository");
    assert.ok(meta(html, "og:image:alt"), page + " has no og:image:alt");
    assert.equal(meta(html, "twitter:image"), image, page + " twitter:image");
    assert.ok(meta(html, "twitter:image:alt"), page + " has no twitter:image:alt");
    assert.ok(meta(html, "twitter:card"), page + " has no twitter:card");
    assert.ok(meta(html, "twitter:title"), page + " has no twitter:title");
    assert.ok(meta(html, "twitter:description"), page + " has no twitter:description");
  }
});
