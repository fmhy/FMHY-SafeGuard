const test = require("node:test");
const assert = require("node:assert/strict");
const { memoryStorage, read } = require("./helpers");
const vm = require("node:vm");
function setup() {
  const storage = memoryStorage();
  const ctx = { AbortSignal, TextDecoder, console: { warn() {} } };
  vm.runInNewContext(read("src/js/notes.js"), ctx);
  const calls = [];
  let reply;
  const start = () =>
    ctx.SafeGuard.createNotes({
      storage,
      loadBundle: async () => ({ old: "offline" }),
      fetch: async (url, opts) => {
        calls.push({ url, opts });
        return reply();
      },
    });
  return {
    storage,
    start,
    calls,
    respond: (notes, tag = "a") => {
      reply = () =>
        new Response(
          JSON.stringify({
            source: require("../src/res/fmhy-notes.json").source,
            notes,
          }),
          { headers: { etag: tag } },
        );
    },
    use: (r) => {
      reply = r;
    },
  };
}
test("one conditional refresh, local popup reads, restart and removals", async () => {
  const x = setup(),
    n = x.start();
  assert.equal((await n.load()).old, "offline");
  assert.equal(x.calls.length, 0);
  x.respond({ a: "updated" });
  await Promise.all([n.refresh(), n.refresh()]);
  assert.equal(x.calls.length, 1);
  assert.equal((await n.load()).old, undefined);
  const warm = x.start();
  assert.equal((await warm.load()).a, "updated");
  x.use(() => new Response(null, { status: 304 }));
  await warm.refresh();
  assert.equal(x.calls[1].opts.headers["If-None-Match"], "a");
  assert.equal(x.storage.writes.length, 1);
  x.respond({ b: "new" }, "b");
  await warm.refresh();
  assert.equal((await warm.load()).a, undefined);
  assert.equal((await warm.load()).b, "new");
});
test("disabled skips network; invalid, offline and failed writes keep last good copy", async () => {
  const x = setup(),
    n = x.start();
  x.storage.data.showNotes = false;
  await n.refresh();
  assert.equal(x.calls.length, 0);
  x.storage.data.showNotes = true;
  x.respond({ ok: "saved" });
  await n.refresh();
  for (const bad of [
    {},
    { ok: 42 },
    { "../bad": "x" },
    null,
    { ok: " ".repeat(8) },
  ]) {
    x.respond(bad, "bad");
    await n.refresh();
  }
  x.use(() => {
    throw Error("offline");
  });
  await n.refresh();
  x.storage.set = async () => {
    throw Error("quota");
  };
  x.respond({ ok: "lost" }, "new");
  await n.refresh();
  assert.equal((await n.load()).ok, "saved");
  assert.equal((await x.start().load()).ok, "saved");
});
