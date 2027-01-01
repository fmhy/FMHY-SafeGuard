globalThis.SafeGuard ||= {};
SafeGuard.settings = (() => {
  "use strict";

  const defaults = Object.freeze({
    theme: "system",
    language: "auto",
    showWarning: true,
    updateFrequency: "daily",
    highlightTrusted: true,
    highlightUntrusted: true,
    showWarningBanners: true,
    showNewBadges: true,
    trustedColor: "#32cd32",
    untrustedColor: "#ff4444",
    userTrustedDomains: [],
    userUntrustedDomains: [],
  });
  const updatePeriods = Object.freeze({
    daily: 1440,
    weekly: 10080,
    monthly: 43200,
  });
  const highlightKeys = [
    "highlightTrusted",
    "highlightUntrusted",
    "showWarningBanners",
    "showNewBadges",
    "trustedColor",
    "untrustedColor",
    "userTrustedDomains",
    "userUntrustedDomains",
  ];

  function normalizeDomain(hostname) {
    return hostname
      .trim()
      .toLowerCase()
      .replace(/^www\./, "");
  }

  function parseDomainList(text) {
    const domains = new Set();
    for (const line of text.split(/\r?\n/)) {
      const value = line.trim();
      if (!value || value.startsWith("#") || value.startsWith("//")) continue;
      try {
        const url = new URL(value.includes("://") ? value : `https://${value}`);
        if (!["https:", "http:"].includes(url.protocol) || !url.hostname)
          continue;
        domains.add(normalizeDomain(url.hostname));
      } catch {
        // Ignore malformed lines instead of saving domains that can never match.
      }
    }
    return [...domains];
  }

  async function read(storage) {
    return storage.get(defaults);
  }

  async function initialize(storage) {
    const existing = await storage.get(Object.keys(defaults));
    const missing = Object.fromEntries(
      Object.entries(defaults).filter(([key]) => existing[key] === undefined),
    );
    if (Object.keys(missing).length) await storage.set(missing);
  }

  // First-seen times come from the catalogue; badges expire on display so a
  // long update interval cannot keep an old listing marked as new.
  // Wiki dates are calendar days, not timestamps in the user's time zone.
  function wikiDate(day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return NaN;
    const time = Date.parse(day);
    return Number.isFinite(time) && new Date(time).toISOString().startsWith(day)
      ? time
      : NaN;
  }

  function attachBadgeTooltip(badge, day, fallback, locale) {
    if (typeof day !== "string" || !isNewListing(day)) {
      badge.title = fallback;
      return;
    }
    const added = wikiDate(day);
    const date = new Date(added).toLocaleDateString(locale, {
      dateStyle: "long",
      timeZone: "UTC",
    });
    badge.removeAttribute("data-i18n-title");
    badge.title = "";
    badge.tabIndex = 0;
    badge.style.cursor = "help";
    badge.setAttribute("aria-label", `${badge.textContent}: ${date}`);
    let tip;
    function hide() {
      tip?.remove();
      tip = null;
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      document.removeEventListener("keydown", dismiss);
    }
    function dismiss(event) {
      if (event.key === "Escape") hide();
    }
    function show() {
      if (tip || !isNewListing(day)) return;
      const days = Math.floor((Date.now() - added) / 86400000);
      const relative = new Intl.RelativeTimeFormat(locale, {
        numeric: "auto",
      }).format(-days, "day");
      tip = document.createElement("div");
      tip.className = "fmhy-date-tip";
      tip.setAttribute("role", "tooltip");
      tip.style.cssText = `all: initial; position: fixed; z-index: 2147483647; pointer-events: none;
        background: #202124; border: 1px solid #44464b; border-radius: 8px;
        padding: 8px 12px; color: #e5e5e7; font: 13px/1.5 system-ui, sans-serif;
        box-shadow: 0 4px 12px #0003; width: max-content; max-width: calc(100vw - 40px);`;
      const heading = document.createElement("div");
      heading.style.cssText =
        "all: unset; display: block; font-weight: 700; color: white";
      heading.textContent =
        relative.charAt(0).toLocaleUpperCase(locale) + relative.slice(1);
      tip.append(heading, date);
      document.body.append(tip);
      const rect = badge.getBoundingClientRect();
      const left = rect.left + (rect.width - tip.offsetWidth) / 2;
      const above = rect.top - tip.offsetHeight - 7;
      tip.style.left = `${Math.max(6, Math.min(left, window.innerWidth - tip.offsetWidth - 6))}px`;
      tip.style.top = `${above >= 6 ? above : rect.bottom + 7}px`;
      window.addEventListener("scroll", hide, true);
      window.addEventListener("resize", hide);
      document.addEventListener("keydown", dismiss);
    }
    badge.addEventListener("mouseenter", show);
    badge.addEventListener("focus", show);
    badge.addEventListener("mouseleave", hide);
    badge.addEventListener("blur", hide);
  }

  function isNewListing(firstSeen, now = Date.now()) {
    const age =
      now - (typeof firstSeen === "string" ? wikiDate(firstSeen) : firstSeen);
    return (
      Number.isFinite(age) &&
      age >= 0 &&
      age < SafeGuard.config.newListingDays * 86400000
    );
  }

  function periodInMinutes(frequency) {
    return updatePeriods[frequency] || updatePeriods.daily;
  }

  function nextUpdateTime(lastUpdated, frequency) {
    const timestamp = Date.parse(lastUpdated);
    return Number.isFinite(timestamp)
      ? timestamp + periodInMinutes(frequency) * 60000
      : null;
  }

  async function shouldUpdate(storage, now = Date.now()) {
    const { lastUpdated, updateFrequency } = await storage.get([
      "lastUpdated",
      "updateFrequency",
    ]);
    const next = nextUpdateTime(lastUpdated, updateFrequency);
    return next === null || now >= next;
  }

  function applyTheme(theme) {
    const resolved = ["light", "dark", "amoled"].includes(theme)
      ? theme
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    document.body.setAttribute("data-theme", resolved);
  }

  return {
    defaults,
    highlightKeys,
    normalizeDomain,
    parseDomainList,
    read,
    initialize,
    wikiDate,
    isNewListing,
    attachBadgeTooltip,
    periodInMinutes,
    nextUpdateTime,
    shouldUpdate,
    applyTheme,
  };
})();