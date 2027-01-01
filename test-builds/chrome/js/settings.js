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
    showCategories: true,
    showFeatureTags: true,
    showNotes: true,
    showPasswords: true,
    showInviteCodes: true,
    showRecentRemovals: true,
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
    "theme",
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

  const tooltipColors = {
    light: ["#ffffff", "#d7d9df", "#18191c", "#555962"],
    dark: ["#2b2b2f", "#505057", "#ffffff", "#c8c9d0"],
    amoled: ["#000000", "#424247", "#ffffff", "#c7c7cc"],
  };

  function attachBadgeTooltip(badge, day, fallback, locale, theme) {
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
    let hovered = false;
    function enter() {
      hovered = true;
      show();
    }
    function leave({ relatedTarget }) {
      if (
        relatedTarget?.nodeType &&
        (badge.contains(relatedTarget) || tip?.contains(relatedTarget))
      )
        return;
      hovered = false;
      if (document.activeElement !== badge) hide();
    }
    function hide() {
      hovered = false;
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
      const [surface, edge, ink, muted] = tooltipColors[resolveTheme(theme)];
      tip = document.createElement("div");
      tip.className = "fmhy-date-tip";
      tip.setAttribute("role", "tooltip");
      tip.style.cssText = `all: initial; position: fixed; z-index: 2147483647; pointer-events: auto;
        background: ${surface}; border: 1px solid ${edge}; border-radius: 8px;
        padding: 8px 12px; color: ${muted}; text-align:center; font: 13px/1.5 system-ui, sans-serif;
        box-shadow: 0 4px 12px #0003; width: max-content; max-width: calc(100vw - 40px);`;
      const heading = document.createElement("div");
      heading.style.cssText = `all: unset; display: block; font-weight: 700; color: ${ink}`;
      heading.textContent =
        relative.charAt(0).toLocaleUpperCase(locale) + relative.slice(1);
      tip.append(heading, date);
      document.body.append(tip);
      const rect = badge.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const left = Math.max(
        6,
        Math.min(
          center - tip.offsetWidth / 2,
          window.innerWidth - tip.offsetWidth - 6,
        ),
      );
      const below = rect.bottom + 10;
      const above = rect.top - tip.offsetHeight - 10;
      const flip =
        below + tip.offsetHeight > window.innerHeight - 6 && above >= 6;
      tip.style.left = `${left}px`;
      tip.style.top = `${flip ? above : below}px`;
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.style.cssText = `all: initial; position:absolute; width:8px; height:8px;
        background:${surface}; border:1px solid ${edge}; border-width:1px 0 0 1px;
        left:clamp(10px, ${center - left - 6}px, 100% - 20px); ${flip ? "bottom" : "top"}:-5px;
        transform:rotate(${flip ? 225 : 45}deg); pointer-events:none;`;
      // Bridge the gap so even a slow pointer can reach the tooltip.
      const bridge = document.createElement("span");
      bridge.style.cssText = `all: initial; position: absolute; left: 0; right: 0;
        height: 11px; ${flip ? "top" : "bottom"}: 100%;`;
      tip.append(arrow, bridge);
      tip.addEventListener("mouseenter", enter);
      tip.addEventListener("mouseleave", leave);
      if (!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
        tip.animate?.([{ opacity: 0 }, { opacity: 1 }], {
          duration: 120,
          easing: "ease-out",
        });
      }
      window.addEventListener("scroll", hide, true);
      window.addEventListener("resize", hide);
      document.addEventListener("keydown", dismiss);
    }
    badge.addEventListener("mouseenter", enter);
    badge.addEventListener("focus", show);
    badge.addEventListener("mouseleave", leave);
    badge.addEventListener("blur", () => {
      if (!hovered) hide();
    });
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

  function resolveTheme(theme) {
    return ["light", "dark", "amoled"].includes(theme)
      ? theme
      : window.matchMedia?.("(prefers-color-scheme: dark)")?.matches
        ? "dark"
        : "light";
  }

  function applyTheme(theme) {
    document.body.setAttribute("data-theme", resolveTheme(theme));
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
