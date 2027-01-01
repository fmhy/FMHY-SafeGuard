const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModules, plain } = require("./helpers");
const { extractFmhyResourceMap, extractStarredUrlsFromMarkdown } =
  loadModules().SafeGuard.guideParser;
const guide = "https://fmhy.net/video";
const listing =
  "* 🌟 **[Site](https://www.site.test/)**, [2](https://mirror.test/) or [Other](https://other.test/) - 4K / Dual Audio / External Subs / Ad-Toggle / [Discord](https://chat.test/)";

test("glowing stars use the same resource group as regular stars", () => {
  assert.deepEqual(plain(extractStarredUrlsFromMarkdown(listing)), [
    "https://www.site.test/",
    "https://mirror.test/",
    "https://other.test/",
  ]);
});

test("only primary links get explicit badges, not mirrors or prose", () => {
  const entries = {};
  const markdown = [
    listing,
    "* ⭐ **[Regular](https://regular.test/)** - 4K / PW: `open`",
    "* [Plain](https://plain.test/) - No Dual Audio / up to 4K / 🌟",
    "* 🌟 **[Solo](https://solo.test/)**",
  ].join("\n");
  extractFmhyResourceMap(markdown, guide, entries);
  assert.deepEqual(entries, {
    "glow:https://site.test": "1",
    "tags:https://site.test": "4K|Dual Audio|External Subs|Ad-Toggle",
    "tags:https://regular.test": "4K",
    "password:https://regular.test": "open",
    "glow:https://solo.test": "1",
  });
});

test("section labels follow the guide slug and current heading", () => {
  const sections = {};
  const markdown = [
    "# ► Streaming Sites",
    listing,
    "## ▷ Stream Aggregators",
    "* [Next](https://next.test/)",
    "# ► Smart TV",
    "<https://tv.test/>",
  ].join("\n");
  const map = extractFmhyResourceMap(markdown, guide, {}, sections);
  assert.equal(
    sections[map["https://www.site.test/"]],
    "Video › Streaming Sites",
  );
  assert.equal(
    sections[map["https://next.test/"]],
    "Video › Stream Aggregators",
  );
  assert.equal(map["https://tv.test/"], guide + "#smart-tv");
  assert.equal(Object.keys(map).length, 6);
  assert.deepEqual(plain(extractFmhyResourceMap(markdown, guide)), plain(map));
});
test("plain Superstar link needs neither bold nor a description", () => {
  const text =
    "* 🌟 [Example](https://example.org) / [Chat](https://chat.example)";
  assert.deepEqual(plain(extractStarredUrlsFromMarkdown(text)), [
    "https://example.org",
  ]);
});
