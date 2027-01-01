const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const vm = require("node:vm");
const {
  createDom,
  createBrowser,
  memoryStorage,
  cachedData,
  read,
  settle,
} = require("./helpers");

async function page(name, browser = createBrowser(), query = "") {
  const env = createDom(
    read(`src/pub/${name}.html`),
    `chrome-extension://safeguard/pub/${name}.html${query}`,
    browser,
  );
  await settle();
  for (const script of env.document.querySelectorAll("script[src]")) {
    env.load(path.posix.normalize(`src/pub/${script.getAttribute("src")}`));
  }
  env.document.dispatchEvent(new env.window.Event("DOMContentLoaded"));
  await settle();
  return env;
}

test("popup renders canonical site details and sanitized notes, and opens the matching guide", async (t) => {
  const browser = createBrowser();
  let noteRequests = 0;
  browser.api.runtime.sendMessage = async (message) =>
    message.action === "getNoteForSite" && ++noteRequests
      ? {
          note: '**Note** [unsafe](javascript:alert(1)) <img src="https://example.com/image.png" onerror="alert(1)">',
          slug: "note",
        }
      : {
          status: "safe",
          matchedUrl: "https://safe.example/docs",
          fmhyUrl: "https://fmhy.net/privacy#tools",
          password: "code",
        };
  const env = await page("index", browser);
  t.after(() => env.window.close());
  assert.match(
    env.document.getElementById("status-message").textContent,
    /safe.example\/docs/,
  );
  assert.equal(env.document.getElementById("load-note"), null);
  assert.equal(noteRequests, 1);
  assert.match(env.document.getElementById("note-content").textContent, /Note/);
  assert.equal(env.document.querySelector("#note-content [onerror]"), null);
  assert.equal(
    env.document.querySelector('#note-content a[href^="javascript:"]'),
    null,
  );
  assert.equal(
    env.document.getElementById("password-text").textContent,
    "code",
  );
  const link = env.document.getElementById("fmhy-resource-link");
  assert.match(link.textContent, /View on FMHY/);
  link.click();
  await settle();
  assert.equal(
    browser.storage.data.pendingFmhyHighlight.resourceUrl,
    "https://safe.example/docs",
  );
  assert.equal(browser.navigations[0].url, "https://fmhy.net/privacy#tools");
});

test("popup links guide paths and renders tags as plain text", async (t) => {
  const browser = createBrowser();
  browser.api.runtime.sendMessage = async () => ({
    status: "starred",
    glowingStar: true,
    guideLabel: "Video › Streaming",
    guideTags: ["HD", "<b>Live</b>"],
    fmhyUrl: "https://fmhy.net/video#streaming",
  });
  const { document, window } = await page("index", browser);
  t.after(() => window.close());
  const link = document.querySelector("#fmhy-resource-link");
  assert.equal(link.textContent, "Video › Streaming");
  assert.equal(link.href, "https://fmhy.net/video#streaming");
  assert.equal(document.querySelector("#listed-in").hidden, false);
  assert.match(
    document.querySelector("#status-message").textContent,
    /Superstar/,
  );
  assert.match(document.querySelector("#status-icon").src, /glowing\.png$/);
  assert.deepEqual(
    Array.from(
      document.querySelectorAll("#guide-tags span"),
      (tag) => tag.textContent,
    ),
    ["HD", "<b>Live</b>"],
  );
});

test("recent removals stay neutral and only apply to unlisted sites", async (t) => {
  for (const status of ["no_data", "starred"]) {
    const browser = createBrowser();
    browser.api.runtime.sendMessage = async () => ({
      status,
      recentlyRemoved: true,
    });
    const { document, window } = await page("index", browser);
    t.after(() => window.close());
    const message = document.querySelector("#status-message").textContent;
    const link = document.querySelector("#removed-link");
    if (status === "no_data") {
      assert.match(message, /recently removed/i);
      assert.doesNotMatch(message, /unsafe/i);
      assert.match(document.querySelector("#status-icon").src, /default.png$/);
      assert.equal(link.href, "https://fmhy.net/recently-removed");
      assert.equal(link.hidden, false);
    } else {
      assert.doesNotMatch(message, /removed|🌟/);
      assert.equal(link.hidden, true);
    }
  }
});

test("unknown popup sites use the neutral icon", async (t) => {
  const browser = createBrowser();
  browser.api.runtime.sendMessage = async () => ({
    status: "no_data",
    matchedUrl: null,
  });
  const env = await page("index", browser);
  t.after(() => env.window.close());
  assert.match(
    env.document.getElementById("status-icon").src,
    /icons\/default.png$/,
  );
  assert.equal(
    env.document.getElementById("status-icon").alt,
    "Not listed in FMHY",
  );
});

test("popup shows the NEW pill only for new listings when the setting is on", async (t) => {
  for (const [showNewBadges, response, visible] of [
    [
      true,
      {
        status: "safe",
        isNew: true,
        wikiAdded: new Date().toISOString().slice(0, 10),
      },
      true,
    ],
    [true, { status: "starred", isNew: false }, false],
    [false, { status: "safe", isNew: true }, false],
    [true, { status: "unsafe", isNew: true }, false],
  ]) {
    const browser = createBrowser(memoryStorage({ showNewBadges }));
    browser.api.runtime.sendMessage = async (message) =>
      message.action === "getNoteForSite"
        ? { note: null }
        : { matchedUrl: "https://safe.example/docs", ...response };
    const env = await page("index", browser);
    t.after(() => env.window.close());
    if (visible) {
      const badge = env.document.getElementById("new-badge");
      badge.focus();
      const tip = env.document.querySelector(".fmhy-date-tip");
      assert.ok(tip.textContent.includes(response.wikiAdded.slice(0, 4)));
      badge.blur();
      assert.equal(tip.isConnected, false);
    }
    assert.equal(
      env.document.getElementById("new-badge").classList.contains("visible"),
      visible,
      JSON.stringify({ showNewBadges, response }),
    );
  }
});

test("settings save preferences without changing the successful update timestamp", async (t) => {
  const browser = createBrowser(
    memoryStorage(cachedData({ theme: "dark", showWarning: false })),
  );
  const lastUpdated = browser.storage.data.lastUpdated;
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  assert.equal(env.document.body.dataset.theme, "dark");
  assert.equal(env.document.getElementById("warningToggle").checked, false);
  assert.equal(
    env.document.getElementById("showNewBadgesToggle").checked,
    true,
  );
  env.document.getElementById("showNewBadgesToggle").checked = false;
  env.document.getElementById("trustedDomains").value =
    "WWW.Example.COM/path\nhttps://example.com\n# comment";
  env.document.getElementById("saveSettings").click();
  await settle();
  assert.equal(browser.storage.data.lastUpdated, lastUpdated);
  assert.deepEqual(browser.storage.data.userTrustedDomains, ["example.com"]);
  assert.equal(browser.storage.data.showNewBadges, false);
  assert.deepEqual(
    browser.messages.map((message) => message.action),
    ["updateAlarm", "refreshAllTabs"],
  );
  assert.match(
    env.document.getElementById("notification").textContent,
    /Settings saved/,
  );
});

test("settings show failed updates and always restore the update button", async (t) => {
  const browser = createBrowser();
  browser.api.runtime.sendMessage = async () => ({
    status: "error",
    error: "Offline",
  });
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  const button = env.document.getElementById("updateNowBtn");
  button.click();
  await settle();
  assert.equal(button.disabled, false);
  assert.match(
    env.document.getElementById("notification").textContent,
    /failed/i,
  );
});

test("warning pages preserve percent escapes and render reasons as text", async (t) => {
  const unsafeUrl = "https://unsafe.example/path%25name?q=a%2Fb";
  const reason =
    "100% unsafe <img src=x onerror=alert(1)> https://evidence.example/";
  const query = `?${new URLSearchParams({ url: unsafeUrl, reason })}`;
  const env = await page("warning-page", createBrowser(), query);
  t.after(() => env.window.close());
  assert.equal(env.document.getElementById("unsafeUrl").textContent, unsafeUrl);
  assert.equal(env.document.querySelector("#reasonText img"), null);
  assert.equal(env.document.getElementById("reasonText").textContent, reason);
  assert.equal(
    env.document.querySelector("#reasonText a").rel,
    "noopener noreferrer",
  );
});

for (const status of ["approved", "error"]) {
  test(`warning page waits for approval and only replaces history when ${status}`, async (t) => {
    const browser = createBrowser();
    const unsafeUrl = "https://unsafe.example/path%25name?q=a%2Fb";
    const query = `?${new URLSearchParams({ url: unsafeUrl, reason: "Malware" })}`;
    const env = createDom(read("src/pub/warning-page.html"));
    t.after(() => env.window.close());
    await settle();
    env.load("src/js/page-ui.js");
    const replacements = [];
    const requests = [];
    let respond;
    browser.api.runtime.sendMessage = (message) => {
      requests.push(message);
      return new Promise((resolve) => {
        respond = resolve;
      });
    };
    // jsdom does not implement navigation. Run the real controller with a
    // replace adapter and the actual page DOM to check the history operation.
    vm.runInNewContext(read("src/pub/warning-page.js"), {
      document: env.document,
      window: {
        location: { search: query, replace: (url) => replacements.push(url) },
      },
      chrome: browser.api,
      SafeGuard: env.window.SafeGuard,
      URLSearchParams,
      confirm: () => true,
      console: { error() {} },
    });
    env.document.dispatchEvent(new env.window.Event("DOMContentLoaded"));
    const proceed = env.document.getElementById("proceed");
    proceed.click();
    await settle();
    assert.equal(proceed.disabled, true);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].action, "approveSite");
    assert.equal(requests[0].tabId, 1);
    assert.equal(requests[0].url, unsafeUrl);
    assert.deepEqual(replacements, []);
    respond({ status });
    await settle();
    assert.deepEqual(replacements, status === "approved" ? [unsafeUrl] : []);
    assert.equal(browser.navigations.length, 0);
    assert.equal(proceed.disabled, false);
    if (status === "error") {
      assert.match(
        env.document.getElementById("reasonText").textContent,
        /Please try again/,
      );
    }
  });
}

test("welcome page loads its shared rendering and translation dependencies", async (t) => {
  const env = await page("welcome-page");
  t.after(() => env.window.close());
  await env.window.i18n.ready;
  assert.equal(env.window.i18n.getCurrentLanguage(), "en");
  assert.ok(env.document.querySelector("[data-i18n]").textContent);
});

test("popup formatting preserves repository and shared-host resource identities", (t) => {
  const env = createDom();
  t.after(() => env.window.close());
  env.load("src/js/config.js");
  env.load("src/js/page-ui.js");
  const format = env.window.SafeGuard.pageUi.formatDisplayUrl;
  assert.equal(
    format(
      { matchedUrl: "https://codeberg.org/owner/repo/issues", status: "safe" },
      "https://codeberg.org/owner/repo/issues",
    ),
    "codeberg.org/owner/repo",
  );
  for (const host of env.window.SafeGuard.config.sharedResourceHosts) {
    if (
      ["github.com", "gitlab.com", "codeberg.org", "sourceforge.net"].includes(
        host,
      )
    )
      continue;
    assert.equal(
      format(
        { matchedUrl: `https://${host}/item?id=1#part` },
        `https://${host}/item`,
      ),
      `${host}/item?id=1#part`,
    );
  }
});
test("every shipped locale includes all UI messages and substitutions", () => {
  const locales = require("node:fs").readdirSync(
    path.join(__dirname, "../src/_locales"),
  );
  const english = JSON.parse(read("src/_locales/en/messages.json"));
  for (const lang of locales) {
    const messages = JSON.parse(read(`src/_locales/${lang}/messages.json`));
    for (const [key, entry] of Object.entries(english)) {
      const value = messages[key]?.message;
      assert.ok(value?.trim(), `${lang}: missing ${key}`);
      for (const [name, placeholder] of Object.entries(
        entry.placeholders || {},
      )) {
        assert.equal(
          messages[key].placeholders?.[name]?.content,
          placeholder.content,
          `${lang}: ${key}/${name}`,
        );
        assert.ok(
          value.toLowerCase().includes(`$${name.toLowerCase()}$`),
          `${lang}: ${key} lost ${name}`,
        );
      }
    }
  }
});
test("popup honors the selected Japanese locale for recommendations, chips, dates and removals", async (t) => {
  const browser = createBrowser(memoryStorage({ language: "ja" }));
  const today = new Date().toISOString().slice(0, 10);
  browser.api.runtime.sendMessage = async () => ({
    status: "starred",
    glowingStar: true,
    guideTags: ["Dual Audio", "External Subs", "Ad-Toggle"],
    isNew: true,
    wikiAdded: today,
    guideLabel: "Video › Streaming",
    fmhyUrl: "https://fmhy.net/video",
  });
  const { document, window } = await page("index", browser);
  t.after(() => window.close());
  assert.match(
    document.querySelector("#status-message").textContent,
    /スーパースター/,
  );
  assert.match(document.querySelector("#guide-tags").textContent, /外部字幕/);
  assert.match(document.querySelector("#listed-in").textContent, /掲載/);
  const badge = document.querySelector("#new-badge");
  badge.dispatchEvent(new window.Event("mouseenter"));
  assert.match(document.querySelector(".fmhy-date-tip").textContent, /今日/);
  browser.api.runtime.sendMessage = async () => ({
    status: "no_data",
    recentlyRemoved: true,
  });
  const removed = await page("index", browser);
  t.after(() => removed.window.close());
  assert.match(
    removed.document.querySelector("#status-message").textContent,
    /削除/,
  );
});
test("Japanese status icon labels cover unlisted and ordinary sites", async (t) => {
  for (const [status, label] of [
    ["no_data", "FMHY に未掲載"],
    ["safe", "サイトの状態"],
  ]) {
    const browser = createBrowser(memoryStorage({ language: "ja" }));
    browser.api.runtime.sendMessage = async () => ({
      status,
      recentlyRemoved: status === "no_data",
    });
    const { document, window } = await page("index", browser);
    t.after(() => window.close());
    assert.equal(document.querySelector("#status-icon").alt, label);
  }
});
test("NEW tooltip uses popup theme and opens below the badge away from the verdict", async (t) => {
  for (const [theme, color] of [
    ["light", "rgb(255, 255, 255)"],
    ["dark", "rgb(43, 43, 47)"],
    ["amoled", "rgb(0, 0, 0)"],
  ]) {
    const browser = createBrowser(memoryStorage({ theme }));
    browser.api.runtime.sendMessage = async () => ({
      status: "safe",
      isNew: true,
      wikiAdded: new Date().toISOString().slice(0, 10),
    });
    const env = await page("index", browser);
    t.after(() => env.window.close());
    const badge = env.document.querySelector("#new-badge");
    badge.getBoundingClientRect = () => ({
      top: 150,
      bottom: 168,
      left: 135,
      width: 40,
    });
    badge.focus();
    const tip = env.document.querySelector(".fmhy-date-tip");
    assert.equal(tip.style.backgroundColor, color);
    assert.ok(parseFloat(tip.style.top) > 168);
    assert.ok(tip.querySelector("[aria-hidden]"));
    env.document.dispatchEvent(
      new env.window.KeyboardEvent("keydown", { key: "Escape" }),
    );
    assert.ok(!tip.isConnected);
  }
});
test("popup appearance defaults on and persists individual choices", async (t) => {
  const browser = createBrowser(memoryStorage({ showNewBadges: false }));
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  const keys =
    "showCategories showFeatureTags showNotes showPasswords showInviteCodes showRecentRemovals".split(
      " ",
    );
  for (const key of keys) {
    const toggle = env.document.getElementById(key + "Toggle");
    assert.ok(toggle?.checked, key);
    toggle.checked = false;
  }
  env.document.getElementById("saveSettings").click();
  await settle();
  for (const key of keys) assert.equal(browser.storage.data[key], false);
  assert.equal(browser.storage.data.showNewBadges, false);
});
test("popup preferences hide optional details without losing links, stars or warnings", async (t) => {
  const settings = {
    showCategories: false,
    showNotes: false,
    showPasswords: false,
    showRecentRemovals: false,
  };
  async function popup(status, extra = {}) {
    const browser = createBrowser(memoryStorage({ ...settings, ...extra }));
    const requests = [];
    browser.api.runtime.sendMessage = async ({ action }) => {
      requests.push(action);
      return {
        status,
        glowingStar: true,
        guideLabel: "Video › Tools",
        guideTags: ["4K"],
        fmhyUrl: "https://fmhy.net/video",
        password: "example",
        inviteCode: "example-code",
        recentlyRemoved: true,
        reason: "Reported malware",
      };
    };
    const env = await page("index", browser);
    t.after(() => env.window.close());
    assert.ok(!requests.includes("getNoteForSite"));
    return env.document;
  }
  const doc = await popup("starred");
  assert.ok(doc.querySelector("#listed-in").hidden);
  assert.match(
    doc.querySelector("#fmhy-resource-link").textContent,
    /View on FMHY/,
  );
  assert.match(doc.querySelector("#status-message").textContent, /Superstar/);
  assert.equal(doc.querySelector("#guide-tags").textContent.trim(), "4K");
  assert.equal(doc.querySelector("#password-text").textContent.trim(), "");
  assert.equal(
    doc.querySelector("#invite-code-text").textContent,
    "example-code",
  );
  const minimal = await popup("starred", {
    showFeatureTags: false,
    showInviteCodes: false,
  });
  assert.equal(minimal.querySelector("#guide-tags").textContent.trim(), "");
  assert.equal(
    minimal.querySelector("#invite-code-text").textContent.trim(),
    "",
  );
  const removed = await popup("no_data");
  assert.ok(removed.querySelector("#removed-link").hidden);
  assert.doesNotMatch(
    removed.querySelector("#status-message").textContent,
    /recently removed/,
  );
  const warning = await popup("unsafe");
  assert.match(
    warning.querySelector("#reason-content").textContent,
    /Reported malware/,
  );
});
test("guide navigation previews changes and saves personal domains", async (t) => {
  const browser = createBrowser(
    memoryStorage({ userTrustedDomains: ["old.example"] }),
  );
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  const el = (id) => env.document.getElementById(id);
  el("nav-popupAppearance").click();
  assert.equal(el("popupAppearance").hidden, false);
  el("showFeatureTagsToggle").click();
  assert.equal(el("tags").hidden, true);
  el("showPasswordsToggle").click();
  assert.equal(el("example").value, "archive");
  assert.ok(el("passwordSample").hidden);
  el("nav-myDomains").click();
  el("domain").value = "new.example";
  el("addDomain").click();
  el("saveSettings").click();
  await settle();
  assert.deepEqual(browser.storage.data.userTrustedDomains, [
    "old.example",
    "new.example",
  ]);
  assert.equal(browser.storage.data.showPasswords, false);
});
test("overview formats counts and excludes expired and future additions", async (t) => {
  const now = Date.now();
  const browser = createBrowser(
    memoryStorage({
      language: "de",
      safeSiteCount: 26911,
      starredSiteCount: 1450,
      superstarCount: 19,
      newListings: {
        one: now - 2000,
        two: new Date(now).toISOString().slice(0, 10),
        old: now - 8 * 86400000,
        future: now + 86400000,
      },
    }),
  );
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  const count = (id) => env.document.getElementById(id).textContent;
  assert.equal(count("safeSiteCount"), "26.911");
  assert.equal(count("starredSiteCount"), "1.450");
  assert.equal(count("superstarCount"), "19");
  assert.equal(count("recentCount"), "2");
  browser.storage.data.newListings = { one: now };
  await browser.api.storage.onChanged.emit({ newListings: {} }, "local");
  await settle();
  assert.equal(count("recentCount"), "1");
});
test("header theme picker syncs with General, dismisses and persists", async (t) => {
  const browser = createBrowser(memoryStorage({ theme: "dark" }));
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  const { document, window } = env;
  const trigger = document.querySelector("#themeTrigger");
  const menu = document.querySelector("#themeChoices");
  assert.ok(trigger);
  assert.match(trigger.title, /Dark/);
  assert.ok(menu.hidden);
  trigger.click();
  assert.equal(document.activeElement.dataset.mode, "dark");
  document.activeElement.dispatchEvent(
    new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  assert.ok(menu.hidden);
  assert.equal(document.activeElement, trigger);
  trigger.click();
  menu.querySelector("[data-mode=light]").click();
  assert.ok(menu.hidden);
  assert.equal(document.body.dataset.theme, "light");
  assert.equal(
    document.querySelector(".themeChoice .active").dataset.mode,
    "light",
  );
  document.querySelector("#nav-general").click();
  document.querySelector(".themeChoice [data-mode=amoled]").click();
  assert.equal(menu.querySelector(".active").dataset.mode, "amoled");
  trigger.click();
  document.body.click();
  assert.ok(menu.hidden);
  document.querySelector("#saveSettings").click();
  await settle();
  assert.equal(browser.storage.data.theme, "amoled");
});
test("settings previews mirror protection, link colors, independent banners and resets", async (t) => {
  const browser = createBrowser(
    memoryStorage({
      trustedColor: "#abcdef",
      lastUpdated: new Date().toISOString(),
      updateFrequency: "weekly",
    }),
  );
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  const get = (id) => env.document.getElementById(id);
  assert.ok(get("generalNext").textContent);
  assert.equal(get("generalNext").textContent, get("updateStatus").textContent);
  assert.match(get("safeMark").style.textShadow, /abcdef/);
  get("resetTrusted").click();
  assert.equal(get("trustedColor").value, "#32cd32");
  assert.match(get("safeMark").style.textShadow, /32cd32/);
  get("highlightUntrustedToggle").click();
  assert.equal(get("unsafeMark").style.textShadow, "");
  assert.ok(env.document.querySelector(".fmhy-unsafe-badge"));
  get("showWarningBannersToggle").click();
  assert.equal(env.document.querySelector(".fmhy-unsafe-badge"), null);
  get("warningToggle").click();
  assert.equal(get("warningExample").hidden, true);
  assert.equal(get("warningOff").hidden, false);
});
test("conflicting bulk edits cannot persist from another section", async (t) => {
  const browser = createBrowser(
    memoryStorage({ userTrustedDomains: ["library.example"] }),
  );
  const env = await page("settings-page", browser);
  t.after(() => env.window.close());
  const get = (id) => env.document.getElementById(id);
  get("untrustedDomains").value = "library.example";
  get("saveSettings").click();
  await settle();
  assert.equal(get("myDomains").hidden, false);
  assert.ok(!browser.storage.data.userUntrustedDomains?.length);
  assert.ok(get("domainFeedback").textContent);
});
