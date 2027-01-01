const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { readFileSync } = require("node:fs");
const { loadModules, memoryStorage, cachedData } = require("./helpers");

test("legacy conflicts default to untrusted", async () => {
  const storage = memoryStorage(
    cachedData({
      userTrustedDomains: ["WWW.EXAMPLE.org"],
      userUntrustedDomains: ["example.org"],
    }),
  );
  const catalogue = loadModules().SafeGuard.createCatalogue({ storage });
  await catalogue.initialize();
  assert.equal(catalogue.getSiteStatus("https://example.org").status, "unsafe");
});

function editor(t) {
  const { window } = new JSDOM(
    `<form id="domainForm"><input id="domain"><select id="rating"><option>trustedDomains</option></select></form>
 <textarea id="trustedDomains"></textarea><textarea id="untrustedDomains"></textarea>
 <input id="domainSearch"><select id="domainFilter"><option>all</option><option>untrustedDomains</option></select>
 <div id="domainCounts"></div><div id="domainList"></div><button id="moreDomains"></button><div id="domainFeedback"></div>`,
    { runScripts: "outside-only" },
  );
  t.after(() => window.close());
  for (const name of ["settings", "domain-editor"])
    window.eval(readFileSync(`src/js/${name}.js`, "utf8"));
  const element = (id) => window.document.getElementById(id);
  const markDirty = t.mock.fn();
  const api = window.SafeGuard.domainEditor.init({
    element,
    tr: (key) =>
      ({ removeDomain: "Eliminar", trustedLabel: "Fiable" })[key] || key,
    markDirty,
  });
  api.renderList();
  return {
    ...api,
    el: element,
    fire: (id, type) =>
      element(id).dispatchEvent(new window.Event(type, { cancelable: true })),
    markDirty,
  };
}
test("bulk validation blocks invalid lines and normalized conflicts", (t) => {
  const { el, validate } = editor(t);
  el("trustedDomains").value = "# ok\nhttps://WWW.Example.org/path\nbad host";
  assert.equal(validate(), false);
  assert.match(el("domainFeedback").textContent, /invalidDomain/);
  el("trustedDomains").value = "https://WWW.Example.org/path";
  el("untrustedDomains").value = "example.org";
  assert.equal(validate(), false);
  assert.match(el("domainFeedback").textContent, /domainConflict/);
  el("untrustedDomains").value = "";
  assert.equal(validate(), true);
});
test("add, search, filter, reclassify and remove", (t) => {
  const { el, fire, markDirty } = editor(t);
  const list = el("domainList");
  assert.equal(list.textContent, "emptyDomains");
  el("domain").value = "WWW.Example.org";
  fire("domainForm", "submit");
  assert.match(el("domainCounts").textContent, /Fiable.*1/);
  el("domainSearch").value = "xyz";
  fire("domainSearch", "input");
  assert.equal(list.textContent, "noMatches");
  el("domainSearch").value = "EXAM";
  fire("domainSearch", "input");
  const select = list.querySelector("select");
  select.value = "untrustedDomains";
  select.dispatchEvent(new select.ownerDocument.defaultView.Event("change"));
  assert.equal(el("trustedDomains").value, "");
  assert.equal(el("untrustedDomains").value, "example.org");
  el("domainFilter").value = "untrustedDomains";
  fire("domainFilter", "change");
  const remove = list.querySelector("button");
  assert.equal(remove.getAttribute("aria-label"), "Eliminar: example.org");
  remove.click();
  assert.equal(el("untrustedDomains").value, "");
  assert.equal(markDirty.mock.callCount(), 3);
});
test("large lists show batches, reuse matching rows and search beyond the first batch", (t) => {
  const { el, fire, renderList } = editor(t);
  const list = el("domainList");
  el("trustedDomains").value = Array.from(
    { length: 1000 },
    (_, i) => `library${i}.example`,
  ).join("\n");
  renderList();
  const first = list.firstChild;
  assert.equal(list.children.length, 50);
  el("moreDomains").click();
  assert.equal(list.children.length, 100);
  el("domainSearch").value = "library";
  fire("domainSearch", "input");
  assert.equal(list.firstChild, first);
  el("domainSearch").value = "library999";
  fire("domainSearch", "input");
  assert.ok(list.textContent.includes("library999.example"));
  assert.ok(el("moreDomains").hidden);
  list.querySelector("button").click();
  assert.ok(!el("trustedDomains").value.includes("library999.example"));
});
