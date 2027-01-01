"use strict";
globalThis.SafeGuard ||= {};
SafeGuard.createCatalogue = ({
  storage,
  fetch: fetchRemote,
  loadNotes,
  refreshNotes,
  onUpdated = () => {},
}) => {
  const config = SafeGuard.config;
  const resources = SafeGuard.resources;
  const parser = SafeGuard.guideParser;
  const metadata = SafeGuard.siteMetadata;
  const { normalizeDomain, isNewListing } = SafeGuard.settings;
  const cacheKeys = [
    "unsafeSites",
    "potentiallyUnsafeSites",
    "fmhySites",
    "unsafeReasons",
    "safeSiteList",
    "starredSites",
    "fmhyResourceMap",
    "resourceIdentityVersion",
  ];
  // First-seen times, kept only while a listing still counts as new.
  const newListingKeys = ["newListings", "newDomainList", "wikiDatesChecked"];
  const fallbackStarred = resources.buildResourceIndex(
    SafeGuard.curatedResources.base64StarredLinks,
  );
  const fallbackSafe = resources.buildResourceIndex(
    SafeGuard.curatedResources.base64DecodedLinks,
  );
  let bundledNotes;
  let snapshot = {};
  let indexes;
  let trusted = new Set();
  let untrusted = new Set();
  let refreshPromise;

  function compile(data) {
    const urls = (key) => (Array.isArray(data[key]) ? data[key] : []);
    return {
      unsafe: resources.generateRegexFromList(urls("unsafeSites")),
      potentiallyUnsafe: resources.generateRegexFromList(
        urls("potentiallyUnsafeSites"),
      ),
      fmhy: resources.generateRegexFromList(urls("fmhySites")),
      unsafeHosts: resources.generateRegexFromList(
        resources.extractHostnamesFromUrls(urls("unsafeSites")),
      ),
      potentiallyUnsafeHosts: resources.generateRegexFromList(
        resources.extractHostnamesFromUrls(urls("potentiallyUnsafeSites")),
      ),
      starred: resources.buildResourceIndex(urls("starredSites")),
      safe: resources.buildResourceIndex(urls("safeSiteList")),
    };
  }

  function apply(data) {
    const nextIndexes = compile(data);
    snapshot = data;
    indexes = nextIndexes;
  }
  apply(snapshot);

  async function loadOverrides() {
    const data = await storage.get([
      "userTrustedDomains",
      "userUntrustedDomains",
    ]);
    const domainSet = (values) =>
      new Set(
        (Array.isArray(values) ? values : [])
          .filter((value) => typeof value === "string")
          .map(normalizeDomain),
      );
    trusted = domainSet(data.userTrustedDomains);
    untrusted = domainSet(data.userUntrustedDomains);
  }

  async function fetchText(url) {
    const response = await fetchRemote(url);
    if (!response.ok)
      throw new Error(`Could not update ${url}: HTTP ${response.status}`);
    return response.text();
  }

  // The raw guides carry no "new" marker (fmhy.net derives it from Git history
  // at build time), so compare each refresh with the previous snapshot.
  function trackAdditions(previousItems, nextItems, recent, now) {
    const current = new Set(nextItems);
    const tracked = {};
    for (const [item, firstSeen] of Object.entries(recent || {})) {
      if (current.has(item) && isNewListing(firstSeen, now))
        tracked[item] = firstSeen;
    }
    // Without a previous snapshot every listing would look new.
    if (!previousItems.length) return tracked;
    const before = new Set(previousItems);
    const added = nextItems.filter((item) => !before.has(item));
    // A jump this large means a new guide page or a parser change, not a
    // batch of FMHY additions.
    if (added.length > Math.max(50, before.size * 0.05)) return tracked;
    for (const item of added) tracked[item] ??= now;
    return tracked;
  }

  function trackNewListings(previous, next, now = Date.now()) {
    const list = (value) => (Array.isArray(value) ? value : []);
    const previousSafe = list(previous.safeSiteList);
    return {
      newListings: trackAdditions(
        previousSafe,
        next.safeSiteList,
        previous.newListings,
        now,
      ),
      newDomainList: trackAdditions(
        previous.safeDomainList ??
          resources.extractUniqueHostnamesFromUrls(previousSafe),
        next.safeDomainList,
        previous.newDomainList,
        now,
      ),
    };
  }

  // Old caches store the guide URL itself. New ones share a section table.
  function guideFor(data, key) {
    const ref = data.fmhyResourceMap?.[key];
    return typeof ref === "number" ? data.sectionUrls?.[ref] : ref;
  }

  const removalWindow = 30 * 86400000;
  function trackRemovals(prior, next) {
    const now = Date.now();
    const removed = Object.fromEntries(
      Object.entries(prior.removedListings || {}).filter(
        ([, seen]) => seen <= now && now - seen < removalWindow,
      ),
    );
    if (next.safeSiteList === prior.safeSiteList) return removed;
    const current = new Set(next.safeSiteList);
    for (const key of Object.keys(removed))
      if (current.has(key)) delete removed[key];
    // Ignore bulk losses (partial feeds or parser migrations), never infer a reason.
    const before = prior.safeSiteList || [];
    const missing = before.filter((url) => !current.has(url));
    if (current.size && missing.length <= Math.max(50, before.length * 0.05)) {
      for (const url of missing) removed[url] ??= now;
    }
    return removed;
  }

  function recentlyRemoved(url) {
    if (!snapshot.removedListings) return false;
    const key = resources.normalizeResourceUrl(url);
    const parsed = new URL(key);
    const seen =
      snapshot.removedListings[key] ??
      (!resources.isSharedResourceHost(parsed.hostname)
        ? snapshot.removedListings[parsed.origin]
        : undefined);
    const age = Date.now() - seen;
    return age >= 0 && age < removalWindow;
  }

  async function loadGuides() {
    // Browser-managed HTTP revalidation avoids hand-written conditional headers.
    // Guide order matters for duplicates. Invalidate on parser schema changes.
    const responses = await Promise.all(
      config.safeListURLs.map(async (url) => {
        const response = await fetchRemote(url, { cache: "no-cache" });
        if (!response.ok)
          throw new Error(`Could not update ${url}: HTTP ${response.status}`);
        return response;
      }),
    );
    const tags = responses.map((response) => response.headers?.get("etag"));
    const guideTag = tags.every(Boolean)
      ? JSON.stringify([4, config.safeListURLs, tags])
      : null;
    if (
      guideTag &&
      guideTag === snapshot.guideTag &&
      snapshot.guideMetadata &&
      snapshot.sectionUrls &&
      snapshot.sectionLabels &&
      snapshot.resourceIdentityVersion === config.resourceIdentityVersion &&
      Array.isArray(snapshot.safeSiteList) &&
      Array.isArray(snapshot.starredSites) &&
      snapshot.fmhyResourceMap &&
      !Object.values(snapshot.fmhyResourceMap).some(
        (url) => typeof url === "string" && url.includes("#-"),
      )
    ) {
      for (const response of responses) response.body?.cancel().catch(() => {});
      return snapshot;
    }
    // Consume bodies in catalogue order, keeping only one decoded guide at a time.
    const allUrls = new Set();
    const starredUrls = new Set();
    function collect(target, urls) {
      for (const url of urls) {
        const key = resources.normalizeResourceUrl(url);
        if (key) target.add(key);
      }
    }
    const fmhyResourceMap = {};
    const guideMetadata = {};
    const sectionLabels = {};
    const sectionIds = new Map();
    for (const [index, response] of responses.entries()) {
      const markdown = await response.text();
      collect(allUrls, parser.extractUrlsFromMarkdown(markdown));
      collect(starredUrls, parser.extractStarredUrlsFromMarkdown(markdown));
      const name = new URL(config.safeListURLs[index]).pathname
        .split("/")
        .pop()
        .replace(/\.md$/, "");
      const guideMap = parser.extractFmhyResourceMap(
        markdown,
        `https://fmhy.net/${name}`,
        guideMetadata,
        sectionLabels,
      );
      for (const [url, guide] of Object.entries(guideMap)) {
        const normalized = resources.normalizeResourceUrl(url);
        if (!normalized || Object.hasOwn(fmhyResourceMap, normalized)) continue;
        if (!sectionIds.has(guide)) sectionIds.set(guide, sectionIds.size);
        fmhyResourceMap[normalized] = sectionIds.get(guide);
      }
    }
    const sectionUrls = [...sectionIds.keys()];
    const safeSiteList = [...allUrls];
    return {
      safeSiteList,
      starredSites: [...starredUrls],
      fmhyResourceMap,
      sectionUrls,
      sectionLabels,
      guideTag,
      guideMetadata,
      safeDomainList: resources.extractUniqueHostnamesFromUrls(safeSiteList),
    };
  }

  async function download() {
    const [unsafeText, potentiallyUnsafeText, fmhyText, reasonsText, guides] =
      await Promise.all([
        fetchText(config.filterListURLUnsafe),
        fetchText(config.filterListURLPotentiallyUnsafe),
        fetchText(config.fmhyFilterListURL),
        fetchText(config.unsafeReasonsURL),
        loadGuides(),
      ]);
    const unsafeReasons = JSON.parse(reasonsText);
    if (
      !unsafeReasons ||
      Array.isArray(unsafeReasons) ||
      typeof unsafeReasons !== "object" ||
      Object.values(unsafeReasons).some((reason) => typeof reason !== "string")
    ) {
      throw new Error("Invalid unsafe-site reasons data");
    }
    const unsafeSites = resources.extractUrlsFromFilterList(unsafeText);
    const potentiallyUnsafeSites = resources.extractUrlsFromFilterList(
      potentiallyUnsafeText,
    );
    const fmhySites = resources.extractUrlsFromFilterList(fmhyText);
    const {
      safeSiteList,
      starredSites,
      fmhyResourceMap,
      sectionUrls,
      sectionLabels,
      guideTag,
      guideMetadata,
      safeDomainList,
    } = guides;
    return {
      unsafeSites,
      potentiallyUnsafeSites,
      fmhySites,
      unsafeReasons,
      safeSiteList,
      starredSites,
      fmhyResourceMap,
      sectionUrls,
      sectionLabels,
      resourceIdentityVersion: config.resourceIdentityVersion,
      unsafeDomainList: resources.extractUniqueHostnamesFromUrls(unsafeSites),
      safeDomainList,
      guideTag,
      guideMetadata,
      unsafeFilterCount: unsafeSites.length,
      potentiallyUnsafeFilterCount: potentiallyUnsafeSites.length,
      fmhyFilterCount: fmhySites.length,
      safeSiteCount: safeSiteList.length,
      starredSiteCount: starredSites.length,
      superstarCount: guides.superstarCount ?? countSuperstars(guides),
      lastUpdated: new Date().toISOString(),
    };
  }

  // Only request public guide pages, never the user's active URL. The wiki
  // can date existing matches but cannot add a link to the trusted list.
  async function applyWikiDates(next, prior) {
    const previous = prior.wikiDatesChecked
      ? new Set(prior.safeSiteList || [])
      : null;
    const pages = new Set();
    for (const url of next.safeSiteList) {
      if (
        previous &&
        previous.has(url) &&
        !Object.hasOwn(next.newListings, url)
      )
        continue;
      const page = guideFor(next, url)?.split("#")[0];
      if (page) pages.add(page);
    }
    const domains = new Set(next.safeDomainList);
    let failed = false;
    const days = new Map();
    await Promise.all(
      [...pages].map(async (page) => {
        try {
          const response = await fetchRemote(page, {
            credentials: "omit",
            signal: globalThis.AbortSignal?.timeout?.(6000),
          });
          if (!response.ok) {
            failed = true;
            return;
          }
          const html = await response.text();
          const pills =
            /<a\b[^>]*?\bhref="(https?:\/\/[^"<>]+)"[^>]*>[^<]*<\/a>\s*<button\b[^>]*class="new-badge"[^>]*aria-label="New, added (\d{4}-\d{2}-\d{2})"/gi;
          for (const [, href, day] of html.matchAll(pills)) {
            if (!(SafeGuard.settings.wikiDate(day) <= Date.now())) continue;
            const url = resources.normalizeResourceUrl(
              href.replaceAll("&amp;", "&"),
            );
            if (url && guideFor(next, url)?.split("#")[0] === page)
              days.set(url, day);
          }
        } catch {
          failed = true;
          // Missing optional metadata must not prevent protection updates.
        }
      }),
    );
    for (const [url, day] of days) {
      if (isNewListing(day)) next.newListings[url] = day;
      else {
        delete next.newListings[url];
        delete next.newDomainList[new URL(url).hostname];
        days.delete(url);
      }
    }
    if (!days.size) {
      next.wikiDatesChecked = !failed;
      return;
    }
    // A domain-wide badge is only appropriate if all its listings are new.
    const established = new Set(
      resources.extractUniqueHostnamesFromUrls(
        next.safeSiteList.filter((url) => !days.has(url)),
      ),
    );
    const refreshedHosts = new Set();
    for (const [url, day] of days) {
      const host = new URL(url).hostname;
      if (!domains.has(host) || established.has(host)) continue;
      const current = next.newDomainList[host];
      if (!refreshedHosts.has(host) || day < current)
        next.newDomainList[host] = day;
      refreshedHosts.add(host);
    }
    next.wikiDatesChecked = !failed;
  }

  // Compare canonical values, including order: first-match precedence matters.
  function unchanged(previous, value) {
    if (previous === value) return true;
    if (Array.isArray(value))
      return (
        Array.isArray(previous) &&
        previous.length === value.length &&
        value.every((item, i) => item === previous[i])
      );
    if (
      !previous ||
      !value ||
      typeof value !== "object" ||
      typeof previous !== "object"
    )
      return false;
    const keys = Object.keys(value);
    return (
      keys.length === Object.keys(previous).length &&
      keys.every(
        (key) => Object.hasOwn(previous, key) && value[key] === previous[key],
      )
    );
  }

  let datesReady;
  function refresh({ waitForDates = true } = {}) {
    // Concurrent popup, startup and alarm requests share one complete refresh.
    if (!refreshPromise) {
      // Optional notes must never delay safety checks or depend on list success.
      refreshNotes?.().then((changed) => {
        if (changed) bundledNotes = undefined;
      });
      refreshPromise = (async () => {
        await datesReady;
        const prior = snapshot;
        const downloaded = await download();
        const next = {
          ...downloaded,
          removedListings: trackRemovals(prior, downloaded),
          ...trackNewListings(snapshot, downloaded),
        };
        next.wikiDatesChecked = false;
        const changes = Object.fromEntries(
          Object.entries(next).filter(
            ([key, value]) =>
              prior.resourceIdentityVersion !==
                config.resourceIdentityVersion ||
              key === "lastUpdated" ||
              !unchanged(prior[key], value),
          ),
        );
        const rebuild = [
          "safeSiteList",
          "starredSites",
          "unsafeSites",
          "potentiallyUnsafeSites",
          "fmhySites",
        ].some((key) => key in changes);
        const nextIndexes = rebuild ? compile(next) : indexes;
        await storage.set(changes);
        snapshot = next;
        indexes = nextIndexes;
        if (
          rebuild ||
          changes.unsafeReasons ||
          changes.fmhyResourceMap ||
          changes.guideMetadata ||
          changes.sectionUrls
        ) {
          await onUpdated();
        }
        // Publish protection first. A previous enrichment must settle before
        // the next download so it cannot overwrite a newer catalogue.
        datesReady = enrichDates(next, prior).catch((error) =>
          console.warn("Wiki dates unavailable", error),
        );
      })().finally(() => {
        refreshPromise = null;
      });
    }
    return waitForDates
      ? refreshPromise.then(() => datesReady)
      : refreshPromise;
  }

  async function enrichDates(next, prior) {
    const enriched = {
      ...next,
      newListings: { ...next.newListings },
      newDomainList: { ...next.newDomainList },
    };
    await applyWikiDates(enriched, prior);
    const changes = {};
    for (const key of newListingKeys) {
      if (!unchanged(next[key], enriched[key])) changes[key] = enriched[key];
    }
    if (Object.keys(changes).length) {
      await storage.set(changes);
      Object.assign(next, changes);
    }
  }
  function countSuperstars({ starredSites, guideMetadata }) {
    if (!guideMetadata || !Array.isArray(starredSites)) return 0;
    return starredSites.filter(
      (url) =>
        guideMetadata["glow:" + resources.normalizeResourceUrl(url)] === "1",
    ).length;
  }

  async function initialize() {
    await SafeGuard.settings.initialize(storage);
    await loadOverrides();
    const stored = await storage.get([
      ...cacheKeys,
      ...newListingKeys,
      "starredSiteCount",
      "superstarCount",
      "guideTag",
      "guideMetadata",
      "sectionUrls",
      "sectionLabels",
      "removedListings",
      "safeDomainList",
      "unsafeDomainList",
    ]);
    const currentIdentity =
      stored.resourceIdentityVersion === config.resourceIdentityVersion;
    apply(
      currentIdentity
        ? stored
        : {
            ...stored,
            safeSiteList: [],
            starredSites: [],
            fmhyResourceMap: {},
            guideMetadata: {},
            removedListings: {},
            newListings: {},
            newDomainList: {},
          },
    );
    // Older versions did not persist the compact indexes used by content scripts.
    const repair = {};
    if (currentIdentity && stored.superstarCount === undefined)
      repair.superstarCount = countSuperstars(stored);
    if (!currentIdentity || !Array.isArray(stored.safeDomainList))
      repair.safeDomainList = resources.extractUniqueHostnamesFromUrls(
        snapshot.safeSiteList || [],
      );
    if (!Array.isArray(stored.unsafeDomainList))
      repair.unsafeDomainList = resources.extractUniqueHostnamesFromUrls(
        snapshot.unsafeSites || [],
      );
    if (Object.keys(repair).length) {
      await storage.set(repair);
      Object.assign(snapshot, repair);
    }
    const missingLists = cacheKeys.some((key) => stored[key] === undefined);
    const legacyAnchors = Object.values(stored.fmhyResourceMap || {}).some(
      (url) => typeof url === "string" && url.includes("#-"),
    );
    if (
      !currentIdentity ||
      missingLists ||
      // 1.4.7 used the same resource identity but lacked guide annotations.
      (stored.starredSiteCount > 0 && !stored.guideMetadata) ||
      legacyAnchors ||
      (await SafeGuard.settings.shouldUpdate(storage))
    ) {
      try {
        await refresh({ waitForDates: false });
      } catch (error) {
        // Keep the last usable snapshot when starting offline.
        console.error(
          "Could not refresh FMHY data; using cached lists:",
          error,
        );
      }
    }
  }

  function getReasonForDomain(hostname) {
    const reasons = snapshot.unsafeReasons || {};
    const domain = normalizeDomain(hostname);
    return reasons[domain] || reasons[`www.${domain}`] || null;
  }

  function getReasonForUrl(url) {
    try {
      const parsed = new URL(url);
      const key =
        normalizeDomain(parsed.hostname) +
        parsed.pathname.replace(/\/+$/, "").toLowerCase();
      let matchedKey = "";
      for (const candidate of Object.keys(snapshot.unsafeReasons || {})) {
        if (
          candidate.includes("/") &&
          candidate.length > matchedKey.length &&
          (key === candidate || key.startsWith(`${candidate}/`))
        )
          matchedKey = candidate;
      }
      return matchedKey ? snapshot.unsafeReasons[matchedKey] : null;
    } catch {
      return null;
    }
  }

  function classify(url) {
    const noData = { status: "no_data", matchedUrl: null };
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return noData;
    const normalizedUrl = resources.normalizeUrl(url);
    const resourceUrl = resources.normalizeResourceUrl(url);
    if (!normalizedUrl || !resourceUrl) return noData;
    const domain = new URL(normalizedUrl).hostname;
    const result = (status, matchedUrl = normalizedUrl) => ({
      status,
      matchedUrl,
    });
    if (untrusted.has(domain)) return result("unsafe");
    if (trusted.has(domain)) return result("safe");
    for (const [regex, status] of [
      [indexes.unsafe, "unsafe"],
      [indexes.potentiallyUnsafe, "potentially_unsafe"],
      [indexes.fmhy, "fmhy"],
    ]) {
      if (regex.test(normalizedUrl)) return result(status);
    }
    for (const [index, status] of [
      [indexes.starred, "starred"],
      [indexes.safe, "safe"],
      [fallbackStarred, "starred"],
      [fallbackSafe, "safe"],
    ]) {
      const match = resources.findMatchingListedResource(resourceUrl, index);
      if (match) return result(status, match);
    }
    if (!resources.isSharedResourceHost(domain)) {
      if (indexes.unsafeHosts.test(domain))
        return result("unsafe", `https://${domain}`);
      if (indexes.potentiallyUnsafeHosts.test(domain))
        return result("potentially_unsafe", `https://${domain}`);
    }
    return getReasonForUrl(url) ? result("unsafe") : noData;
  }

  function guideDetails(url) {
    const values = snapshot.guideMetadata;
    if (!values) return {};
    const normalized = resources.normalizeResourceUrl(url);
    const parsed = new URL(normalized);
    const keys = [normalized];
    if (!resources.isSharedResourceHost(parsed.hostname))
      keys.push(parsed.origin);
    const result = {};
    for (const field of ["password", "inviteCode", "note"]) {
      for (const key of keys) {
        const id = field + ":" + key;
        if (Object.hasOwn(values, id)) {
          result[field] = values[id];
          break;
        }
      }
    }
    return result;
  }

  function getSiteStatus(url) {
    const result = classify(url);
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return result;
    try {
      const domain = new URL(url).hostname;
      const details = ["safe", "starred"].includes(result.status)
        ? guideDetails(url)
        : {};
      const firstSeen = ["safe", "starred"].includes(result.status)
        ? snapshot.newListings?.[result.matchedUrl]
        : undefined;
      const key =
        result.matchedUrl && resources.normalizeResourceUrl(result.matchedUrl);
      const fmhyUrl = key ? guideFor(snapshot, key) || null : null;
      const label = fmhyUrl && snapshot.sectionLabels?.[fmhyUrl];
      const tags = key && snapshot.guideMetadata?.["tags:" + key];
      return {
        ...(result.status === "no_data" && recentlyRemoved(url)
          ? { recentlyRemoved: true }
          : {}),
        ...(result.status === "starred" &&
        snapshot.guideMetadata?.["glow:" + key] === "1"
          ? { glowingStar: true }
          : {}),
        ...(label ? { guideLabel: label } : {}),
        ...(tags ? { guideTags: tags.split("|") } : {}),
        ...result,
        isNew: isNewListing(firstSeen),
        ...(typeof firstSeen === "string" && isNewListing(firstSeen)
          ? { wikiAdded: firstSeen }
          : {}),
        fmhyUrl,
        reason: ["unsafe", "potentially_unsafe"].includes(result.status)
          ? getReasonForUrl(url) || getReasonForDomain(domain)
          : null,
        password:
          details.password || metadata.getPasswordForDomain(domain, url),
        inviteCode:
          details.inviteCode || metadata.getInviteCodeForDomain(domain),
      };
    } catch {
      return result;
    }
  }

  function noteSlug(domain, linked) {
    return linked && /^[a-z0-9_-]+$/i.test(linked)
      ? linked
      : metadata.getNoteSlugForDomain(domain);
  }

  async function getNoteForSite(url) {
    let slug;
    try {
      const parsed = new URL(url);
      if (!/^https?:$/.test(parsed.protocol)) return { note: null };
      const allowed = ["safe", "starred"].includes(classify(url).status);
      slug = noteSlug(parsed.hostname, allowed ? guideDetails(url).note : null);
    } catch {
      return { note: null };
    }
    if (!slug) return { note: null };
    bundledNotes ??= loadNotes().catch((error) => {
      bundledNotes = undefined;
      throw error;
    });
    const notes = await bundledNotes;
    return Object.hasOwn(notes, slug) && typeof notes[slug] === "string"
      ? { note: notes[slug], slug }
      : { note: null };
  }

  return { initialize, refresh, loadOverrides, getSiteStatus, getNoteForSite };
};
