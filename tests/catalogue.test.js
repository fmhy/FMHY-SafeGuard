const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModules, memoryStorage, cachedData, plain } = require("./helpers");

async function setup(
  overrides = {},
  fetch = async () => {
    throw new Error("Unexpected network request");
  },
) {
  const context = loadModules();
  const storage = memoryStorage(cachedData(overrides));
  const catalogue = context.SafeGuard.createCatalogue({ storage, fetch });
  await catalogue.initialize();
  return { catalogue, storage, context };
}

for (const list of ["starredSites", "safeSiteList"]) {
  test(`Neocities sites do not inherit the hosting platform's ${list} rating`, async () => {
    const { catalogue } = await setup({
      starredSites: [],
      safeSiteList: [],
      [list]: ["https://neocities.org"],
      fmhyResourceMap: {
        "https://neocities.org":
          "https://fmhy.net/developer-tools#website-hosting",
      },
    });
    for (const url of [
      "https://unlisted.neocities.org/",
      "https://unlisted.neocities.org/page",
      "http://www.unlisted.neocities.org/page?query=1#section",
    ]) {
      const result = catalogue.getSiteStatus(url);
      assert.equal(result.status, "no_data", url);
      assert.equal(result.matchedUrl, null, url);
      assert.equal(result.fmhyUrl, null, url);
    }
  });
}

test("listed Neocities sites keep their own ratings, paths and guide links", async () => {
  const { catalogue } = await setup({
    starredSites: ["https://neocities.org", "https://starred.neocities.org"],
    safeSiteList: [
      "https://safe.neocities.org",
      "https://partial.neocities.org/downloads",
    ],
    fmhyResourceMap: {
      "https://neocities.org":
        "https://fmhy.net/developer-tools#website-hosting",
      "https://safe.neocities.org": "https://fmhy.net/internet-tools#tools",
    },
  });
  for (const [url, status, matchedUrl] of [
    ["https://www.neocities.org/", "starred", "https://neocities.org"],
    ["https://neocities.org/help", "starred", "https://neocities.org"],
    [
      "https://starred.neocities.org/page",
      "starred",
      "https://starred.neocities.org",
    ],
    ["https://safe.neocities.org/page", "safe", "https://safe.neocities.org"],
    [
      "https://partial.neocities.org/downloads/tool",
      "safe",
      "https://partial.neocities.org/downloads",
    ],
    ["https://partial.neocities.org/downloads-copy", "no_data", null],
    ["https://partial.neocities.org/other", "no_data", null],
  ]) {
    const result = catalogue.getSiteStatus(url);
    assert.equal(result.status, status, url);
    assert.equal(result.matchedUrl, matchedUrl, url);
  }
  assert.equal(
    catalogue.getSiteStatus("https://safe.neocities.org/page").fmhyUrl,
    "https://fmhy.net/internet-tools#tools",
  );
});

for (const [url, status] of [
  ["https://unsafe.example/path", "unsafe"],
  ["http://sub.unsafe.example", "unsafe"],
  ["https://notunsafe.example", "no_data"],
  ["https://caution.example", "potentially_unsafe"],
  ["https://fmhy.net/tools", "fmhy"],
  ["https://safe.example/docs/chapter", "safe"],
  ["https://safe.example/other", "no_data"],
  ["https://starred.example/anything", "starred"],
  ["https://github.com/starred/repo/releases", "starred"],
  ["https://github.com/safe/repo/issues", "safe"],
  ["https://github.com/safe/repo-copy", "no_data"],
  ["https://github.com/unknown/repo", "no_data"],
  ["https://github.com/bad/repo/releases", "unsafe"],
  ["https://github.com/bad/repo-copy", "no_data"],
  ["https://github.com/", "no_data"],
  ["chrome://settings", "no_data"],
  [null, "no_data"],
  ["not a URL", "no_data"],
]) {
  test(`catalogue classifies ${url} as ${status}`, async () => {
    const { catalogue } = await setup();
    assert.equal(catalogue.getSiteStatus(url).status, status);
  });
}

test("status returns canonical guide paths, reasons and exact resource passwords", async () => {
  const { catalogue } = await setup();
  assert.deepEqual(
    plain(catalogue.getSiteStatus("https://safe.example/docs/chapter")),
    {
      status: "safe",
      matchedUrl: "https://safe.example/docs",
      isNew: false,
      fmhyUrl: "https://fmhy.net/privacy#tools",
      reason: null,
      password: null,
      inviteCode: null,
    },
  );
  assert.equal(
    catalogue.getSiteStatus("https://github.com/bad/repo/issues").reason,
    "Malicious repository",
  );
  assert.equal(
    catalogue.getSiteStatus("https://rentry.co/fmhyb64#gnarly").password,
    "gnarly",
  );
  assert.equal(
    catalogue.getSiteStatus("https://rentry.co/other").password,
    null,
  );
});

test("user overrides take priority and reload when entries are removed", async () => {
  const { catalogue, storage } = await setup({
    userTrustedDomains: ["WWW.UNSAFE.EXAMPLE"],
    userUntrustedDomains: ["safe.example"],
  });
  assert.equal(
    catalogue.getSiteStatus("https://unsafe.example").status,
    "safe",
  );
  assert.equal(
    catalogue.getSiteStatus("https://safe.example/docs").status,
    "unsafe",
  );
  delete storage.data.userTrustedDomains;
  await catalogue.loadOverrides();
  assert.equal(
    catalogue.getSiteStatus("https://unsafe.example").status,
    "unsafe",
  );
});

test("the longest path-specific reason wins without crossing path boundaries", async () => {
  const { catalogue } = await setup({
    unsafeReasons: {
      "github.com/bad/repo": "Repository",
      "github.com/bad/repo/releases": "Release",
    },
  });
  assert.equal(
    catalogue.getSiteStatus("https://github.com/BAD/REPO/releases/latest?q=1")
      .reason,
    "Release",
  );
  assert.equal(
    catalogue.getSiteStatus("https://github.com/bad/repository").reason,
    null,
  );
});

test("compact SERP indexes omit shared hosts while keeping ordinary domains", async () => {
  const { storage } = await setup({
    unsafeSites: [
      "https://unsafe.example",
      "https://github.com/bad/repo",
      "https://neocities.org",
    ],
    safeSiteList: [
      "https://safe.example/docs",
      "https://github.com/safe/repo",
      "https://listed.neocities.org",
      "https://rentry.co/fmhy",
    ],
  });
  assert.deepEqual(storage.data.unsafeDomainList, ["unsafe.example"]);
  assert.deepEqual(storage.data.safeDomainList, [
    "safe.example",
    "listed.neocities.org",
  ]);
});

test("offline startup keeps cached classifications and the last successful timestamp", async () => {
  const lastUpdated = "2020-01-01T00:00:00.000Z";
  const { catalogue, storage } = await setup({ lastUpdated }, async () => {
    throw new Error("Offline");
  });
  assert.equal(
    catalogue.getSiteStatus("https://unsafe.example").status,
    "unsafe",
  );
  assert.equal(storage.data.lastUpdated, lastUpdated);
});

test("wiki dates only annotate matched links and survive a refresh", async () => {
  const context = loadModules({ AbortSignal });
  const storage = memoryStorage(cachedData());
  const remote = remoteData(context);
  const day = new Date().toISOString().slice(0, 10);
  const pill = (url) =>
    `<a href="https://${url}" target="_blank">Link</a><button type="button" class="new-badge" aria-label="New, added ${day}">`;
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: async (url) =>
      url.startsWith("https://fmhy.net/")
        ? {
            ok: true,
            text: async () =>
              pill("new-safe.example/path") + pill("unlisted.example"),
          }
        : remote.fetch(url),
  });
  await catalogue.initialize();
  for (let i = 0; i < 2; i++) {
    await catalogue.refresh();
    assert.equal(
      catalogue.getSiteStatus("https://new-safe.example/path").wikiAdded,
      day,
    );
    assert.equal(storage.data.newDomainList["new-safe.example"], day);
    assert.equal(
      catalogue.getSiteStatus("https://mirror.example").wikiAdded,
      undefined,
    );
    assert.equal(
      catalogue.getSiteStatus("https://unlisted.example").isNew,
      false,
    );
  }
});

function remoteData(context, failedUrl) {
  const calls = [];
  const fetch = async (url) => {
    calls.push(url);
    const config = context.SafeGuard.config;
    const text =
      url === config.unsafeReasonsURL
        ? '{"new-unsafe.example":"Reason"}'
        : url === config.filterListURLUnsafe
          ? "new-unsafe.example"
          : url === config.filterListURLPotentiallyUnsafe
            ? "new-caution.example"
            : url === config.fmhyFilterListURL
              ? "fmhy.net"
              : "## Tools\n* ⭐ **[New](https://new-safe.example/path)** or [Mirror](https://mirror.example/) - Description";
    return {
      ok: url !== failedUrl,
      status: url === failedUrl ? 503 : 200,
      text: async () => text,
    };
  };
  return { calls, fetch };
}

test("1.4.7 upgrades populate missing guide metadata before the weekly refresh", async () => {
  const context = loadModules();
  const storage = memoryStorage(
    cachedData({
      updateFrequency: "weekly",
      userTrustedDomains: ["good.example"],
      starredSiteCount: 2,
      superstarCount: 0,
    }),
  );
  const remote = remoteData(context);
  const start = () =>
    context.SafeGuard.createCatalogue({
      storage,
      fetch: remote.fetch,
    }).initialize();
  await start();
  assert.ok(storage.data.guideMetadata);
  assert.deepEqual(storage.data.userTrustedDomains, ["good.example"]);
  assert.equal(storage.data.updateFrequency, "weekly");
  const requests = remote.calls.length;
  assert.ok(requests > 0);
  await start();
  assert.equal(remote.calls.length, requests);
});

test("refresh downloads each source once and atomically replaces lists, counts and indexes", async () => {
  const context = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(context);
  let notifications = 0;
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: remote.fetch,
    onUpdated: () => {
      notifications++;
    },
  });
  await catalogue.initialize();
  await Promise.all([
    catalogue.refresh(),
    catalogue.refresh(),
    catalogue.refresh(),
  ]);
  assert.equal(
    remote.calls.length,
    context.SafeGuard.config.safeListURLs.length + 5,
  );
  assert.equal(new Set(remote.calls).size, remote.calls.length);
  assert.equal(notifications, 1);
  assert.equal(
    catalogue.getSiteStatus("https://unsafe.example").status,
    "no_data",
  );
  assert.equal(
    catalogue.getSiteStatus("https://new-unsafe.example").status,
    "unsafe",
  );
  assert.equal(
    catalogue.getSiteStatus("https://new-safe.example/path").status,
    "starred",
  );
  assert.deepEqual(storage.data.safeDomainList, [
    "new-safe.example",
    "mirror.example",
  ]);
  assert.equal(storage.data.starredSiteCount, 2);
});

test("failed partial downloads retain every cached list and can be retried", async () => {
  const context = loadModules();
  const storage = memoryStorage(cachedData());
  let fail = true;
  const good = remoteData(context);
  const bad = remoteData(context, context.SafeGuard.config.safeListURLs[1]);
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: (url) => (fail ? bad : good).fetch(url),
  });
  await catalogue.initialize();
  const before = plain(storage.data);
  await assert.rejects(catalogue.refresh(), /503/);
  assert.deepEqual(storage.data, before);
  assert.equal(
    catalogue.getSiteStatus("https://safe.example/docs").status,
    "safe",
  );
  fail = false;
  await catalogue.refresh();
  assert.equal(
    catalogue.getSiteStatus("https://new-safe.example/path").status,
    "starred",
  );
});

test("a failed storage write cannot publish an in-memory snapshot", async () => {
  const { catalogue, storage, context } = await setup();
  const remote = remoteData(context);
  const second = context.SafeGuard.createCatalogue({
    storage,
    fetch: remote.fetch,
  });
  await second.initialize();
  storage.set = async () => {
    throw new Error("Quota exceeded");
  };
  await assert.rejects(second.refresh(), /Quota/);
  assert.equal(
    second.getSiteStatus("https://unsafe.example").status,
    catalogue.getSiteStatus("https://unsafe.example").status,
  );
});

test("offline notes use one local bundle, never the network", async () => {
  const ctx = loadModules();
  let reads = 0;
  const catalogue = ctx.SafeGuard.createCatalogue({
    storage: memoryStorage(cachedData()),
    fetch: async () => {
      throw Error("Unexpected remote fetch");
    },
    loadNotes: async () => {
      reads++;
      return require("../src/res/fmhy-notes.json").notes;
    },
  });
  await catalogue.initialize();
  assert.equal(reads, 0);
  const notes = await Promise.all(
    ["1337x.to", "1337x.st"].map((host) =>
      catalogue.getNoteForSite("https://" + host),
    ),
  );
  assert.equal(reads, 1);
  assert.ok(notes.every((item) => item.note));
  assert.equal(notes[1].slug, "1337x-ranks");
});

test("refresh marks listings missing from the previous snapshot as new", async () => {
  const context = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(context);
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: remote.fetch,
  });
  await catalogue.initialize();
  const before = Date.now();
  await catalogue.refresh();
  assert.deepEqual(Object.keys(storage.data.newListings).sort(), [
    "https://mirror.example",
    "https://new-safe.example/path",
  ]);
  assert.deepEqual(Object.keys(storage.data.newDomainList).sort(), [
    "mirror.example",
    "new-safe.example",
  ]);
  assert.ok(storage.data.newDomainList["mirror.example"] >= before);
  assert.equal(
    catalogue.getSiteStatus("https://new-safe.example/path/page").isNew,
    true,
  );
  assert.equal(catalogue.getSiteStatus("https://mirror.example/").isNew, true);
  assert.equal(
    catalogue.getSiteStatus("https://new-unsafe.example").isNew,
    false,
  );

  // A later refresh keeps the original first-seen time.
  const firstSeen = storage.data.newListings["https://mirror.example"];
  await catalogue.refresh();
  assert.equal(storage.data.newListings["https://mirror.example"], firstSeen);
});

test("the first download is a baseline, not a list of new sites", async () => {
  const context = loadModules();
  const storage = memoryStorage();
  const remote = remoteData(context);
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: remote.fetch,
  });
  await catalogue.initialize();
  assert.deepEqual(plain(storage.data.newListings), {});
  assert.deepEqual(plain(storage.data.newDomainList), {});
  assert.equal(
    catalogue.getSiteStatus("https://new-safe.example/path").isNew,
    false,
  );
});

test("new listings expire after the window and bulk list changes are ignored", async () => {
  const context = loadModules();
  const days = context.SafeGuard.config.newListingDays;
  const old = Date.now() - days * 86400000 - 1;
  const recent = Date.now() - 60000;
  const { catalogue } = await setup({
    newListings: {
      "https://safe.example/docs": old,
      "https://github.com/safe/repo": recent,
    },
  });
  assert.equal(
    catalogue.getSiteStatus("https://safe.example/docs").isNew,
    false,
  );
  assert.equal(
    catalogue.getSiteStatus("https://github.com/safe/repo").isNew,
    true,
  );

  // Dozens of unseen links at once (a new guide page) set a new baseline.
  const bulk = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(bulk);
  const links = Array.from(
    { length: 60 },
    (_, index) => `* [Site ${index}](https://bulk${index}.example/)`,
  ).join("\n");
  const second = bulk.SafeGuard.createCatalogue({
    storage,
    fetch: async (url) =>
      bulk.SafeGuard.config.safeListURLs.includes(url)
        ? { ok: true, status: 200, text: async () => links }
        : remote.fetch(url),
  });
  await second.initialize();
  await second.refresh();
  assert.deepEqual(plain(storage.data.newListings), {});
  assert.deepEqual(plain(storage.data.newDomainList), {});
});
test("warm restart reuses compact lists without rewriting them", async () => {
  const { storage, context } = await setup();
  storage.writes.length = 0;
  const catalogue = context.SafeGuard.createCatalogue({ storage });
  await catalogue.initialize();
  assert.equal(
    catalogue.getSiteStatus("https://unsafe.example").status,
    "unsafe",
  );
  assert.ok(
    !storage.writes.some((x) => x.safeDomainList || x.unsafeDomainList),
  );
});
test("safety changes are visible before optional wiki dates arrive", async () => {
  const context = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(context);
  let release, started;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const waiting = new Promise((resolve) => {
    started = resolve;
  });
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: (url) => {
      if (!url.startsWith("https://fmhy.net/")) return remote.fetch(url);
      started();
      return pending;
    },
  });
  await catalogue.initialize();
  const done = catalogue.refresh();
  await waiting;
  const status = catalogue.getSiteStatus("https://new-unsafe.example").status;
  release({ ok: false });
  await done;
  assert.equal(status, "unsafe");
});
test("unchanged refresh skips catalogue writes but still picks up changed reasons", async () => {
  const context = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(context);
  let changed = false;
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: (url) =>
      changed && url === context.SafeGuard.config.unsafeReasonsURL
        ? { ok: true, text: async () => '{"new-unsafe.example":"Updated"}' }
        : remote.fetch(url),
  });
  await catalogue.initialize();
  await catalogue.refresh();
  storage.writes.length = 0;
  await catalogue.refresh();
  assert.ok(storage.writes.some((write) => write.lastUpdated));
  assert.ok(
    !storage.writes.some(
      (write) => write.safeSiteList || write.fmhyResourceMap,
    ),
  );
  changed = true;
  await catalogue.refresh();
  assert.equal(storage.data.unsafeReasons["new-unsafe.example"], "Updated");
});
test("guide revalidation skips unchanged bodies across restarts and invalidates changed or absent tags", async () => {
  const context = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(context);
  const guides = context.SafeGuard.config.safeListURLs;
  let reads = 0,
    tag = "v1";
  const make = () =>
    context.SafeGuard.createCatalogue({
      storage,
      fetch: async (url, options) => {
        const response = await remote.fetch(url);
        if (!guides.includes(url)) return response;
        return {
          ...response,
          headers: { get: () => (url === guides[0] ? tag : "stable") },
          text: async () => {
            reads++;
            return (
              (await response.text()) +
              (tag === "v2" ? "\n* [Extra](https://extra.example)" : "")
            );
          },
        };
      },
    });
  const first = make();
  await first.initialize();
  await first.refresh();
  assert.equal(reads, guides.length);
  const second = make();
  await second.initialize();
  reads = 0;
  await second.refresh();
  assert.equal(reads, 0);
  assert.equal(
    second.getSiteStatus("https://new-safe.example/path").status,
    "starred",
  );
  tag = "v2";
  await second.refresh();
  assert.equal(second.getSiteStatus("https://extra.example").status, "safe");
  tag = null;
  await second.refresh();
  assert.equal(second.getSiteStatus("https://extra.example").status, "no_data");
});
test("guide metadata follows the primary resource, persists, updates, and fetches notes only on demand", async () => {
  const ctx = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(ctx);
  let notes = 0;
  let guide = [
    "* [Example](https://site.example/) - Archive / PW: `demo` / [Mirror](https://mirror.example/) / [Note](https://github.com/fmhy/edit/blob/main/docs/.vitepress/notes/demo-note.md)",
    "* [Join](https://join.example/) - Invite Code: `hello`",
    "* [File](https://rentry.co/collection#one) - PW: sample",
    "* [Other](https://rentry.co/collection#two) - No password",
    "* [Fake](https://fake.example/) - [Note](https://evil.example/docs/.vitepress/notes/other.md)",
    "* [One](https://one.example/) or [Two](https://two.example/) - PW: `ambiguous`",
    "* [Mix](https://mix.example/) - PW: `first`",
    "* [Mix](https://mix.example/) - PW: `second`",
  ].join("\n");
  const make = () =>
    ctx.SafeGuard.createCatalogue({
      storage,
      loadNotes: async () => {
        notes++;
        return { "demo-note": "A note" };
      },
      fetch: async (url) => {
        if (ctx.SafeGuard.config.safeListURLs.includes(url))
          return { ok: true, text: async () => guide };
        return remote.fetch(url);
      },
    });
  let cat = make();
  await cat.initialize();
  await cat.refresh();
  cat = make();
  await cat.initialize();
  assert.equal(notes, 0);
  assert.equal(cat.getSiteStatus("https://site.example/file").password, "demo");
  assert.equal(cat.getSiteStatus("https://join.example").inviteCode, "hello");
  assert.equal(
    cat.getSiteStatus("https://rentry.co/collection#one").password,
    "sample",
  );
  for (const host of [
    "mirror.example",
    "one.example",
    "two.example",
    "mix.example",
    "sub.site.example",
    "rentry.co/collection#two",
  ])
    assert.equal(cat.getSiteStatus("https://" + host).password, null, host);
  assert.equal((await cat.getNoteForSite("https://fake.example")).note, null);
  assert.equal(notes, 0);
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await cat.getNoteForSite("https://site.example")).note,
      "A note",
    );
  assert.equal(notes, 1);
  guide = "* [Example](https://site.example/) - Archive";
  await cat.refresh();
  assert.equal(cat.getSiteStatus("https://site.example").password, null);
  assert.equal((await cat.getNoteForSite("https://site.example")).note, null);
});
test("removed listings are local, expire, respect exact identity, and never override warnings", async () => {
  const ctx = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(ctx);
  let state = "present";
  const make = () =>
    ctx.SafeGuard.createCatalogue({
      storage,
      fetch: async (url) => {
        if (!ctx.SafeGuard.config.safeListURLs.includes(url))
          return remote.fetch(url);
        if (state === "offline") throw Error("offline");
        const extra =
          state === "present"
            ? "\n* [Gone](https://gone.example/)\n* [Repo](https://github.com/test/project)\n* [Risk](https://new-unsafe.example/)"
            : "";
        return {
          ok: true,
          text: async () => "# Tools\n* [Keep](https://keep.example/)" + extra,
        };
      },
    });
  let cat = make();
  await cat.initialize();
  await cat.refresh();
  state = "offline";
  await assert.rejects(cat.refresh());
  assert.equal(cat.getSiteStatus("https://gone.example").status, "safe");
  state = "gone";
  await cat.refresh();
  cat = make();
  await cat.initialize();
  const status = (url) => cat.getSiteStatus("https://" + url);
  assert.equal(status("gone.example/file").recentlyRemoved, true);
  assert.equal(status("gone.example").status, "no_data");
  assert.equal(status("github.com/test/project").recentlyRemoved, true);
  assert.ok(!status("github.com/test/other").recentlyRemoved);
  assert.ok(!status("new-unsafe.example").recentlyRemoved);
  assert.equal(status("new-unsafe.example").status, "unsafe");
  storage.data.removedListings["https://gone.example"] =
    Date.now() - 31 * 86400000;
  cat = make();
  await cat.initialize();
  assert.ok(!status("gone.example").recentlyRemoved);
  state = "present";
  await cat.refresh();
  assert.ok(!status("github.com/test/project").recentlyRemoved);
  assert.equal(status("github.com/test/project").status, "safe");
});
test("guide details survive a restart without decorating neighbouring resources", async () => {
  const ctx = loadModules();
  const storage = memoryStorage(cachedData());
  const remote = remoteData(ctx);
  const make = () =>
    ctx.SafeGuard.createCatalogue({
      storage,
      fetch: async (url) =>
        ctx.SafeGuard.config.safeListURLs.includes(url)
          ? {
              ok: true,
              text: async () =>
                "# ► Streaming Sites\n* 🌟 **[Sample](https://shine.example/)** - 4K / Dual Audio / External Subs / Ad-Toggle / [Chat](https://chat.example/)\n* [Other](https://plain.example/)",
            }
          : remote.fetch(url),
    });
  let cat = make();
  await cat.initialize();
  await cat.refresh();
  cat = make();
  await cat.initialize();
  const result = cat.getSiteStatus("https://shine.example/other");
  assert.equal(result.status, "starred");
  assert.equal(result.glowingStar, true);
  assert.equal(storage.data.superstarCount, 1);
  assert.equal(storage.data.starredSiteCount, 1);
  assert.match(result.guideLabel, /Streaming Sites/);
  assert.match(result.fmhyUrl, /#streaming-sites$/);
  assert.ok(result.guideTags.includes("4K"));
  assert.ok(!cat.getSiteStatus("https://chat.example").glowingStar);
  assert.ok(!cat.getSiteStatus("https://plain.example").guideTags?.length);
});
test("corrected wiki dates replace cached listing and domain dates without new links", async () => {
  const context = loadModules({ AbortSignal });
  const storage = memoryStorage(cachedData());
  const remote = remoteData(context);
  let day;
  const catalogue = context.SafeGuard.createCatalogue({
    storage,
    fetch: async (url) =>
      url.startsWith("https://fmhy.net/")
        ? {
            ok: true,
            text: async () =>
              `<a href="https://example.org/">Example</a><button class="new-badge" aria-label="New, added ${day}">`,
          }
        : context.SafeGuard.config.safeListURLs.includes(url)
          ? {
              ok: true,
              text: async () => "## Tools\n* [Example](https://example.org/)",
            }
          : remote.fetch(url),
  });
  await catalogue.initialize();
  for (const age of [2, 1, 3, 10]) {
    day = new Date(Date.now() - age * 86400000).toISOString().slice(0, 10);
    await catalogue.refresh();
    const result = catalogue.getSiteStatus("https://example.org/");
    assert.equal(result.wikiAdded, age < 7 ? day : undefined);
    assert.equal(result.isNew, age < 7);
    assert.equal(
      storage.data.newDomainList["example.org"],
      age < 7 ? day : undefined,
    );
  }
});
