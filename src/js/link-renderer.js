globalThis.SafeGuard ||= {};
SafeGuard.createLinkRenderer = (getSettings) => {
  "use strict";
  const { normalizeDomain } = SafeGuard.settings;
  const originals = new WeakMap();
  const badges = new WeakMap();
  const repairs = new WeakMap();
  function trackBadge(map, link, badge, replace) {
    const href = link.href;
    map.set(link, badge);
    repairs.set(badge, () => {
      if (!link.isConnected || link.href !== href || map.get(link) !== badge)
        return false;
      if (!badge.isConnected) replace();
      return map.get(link)?.isConnected === true;
    });
  }
  const newBadges = new WeakMap();
  function remember(link) {
    if (!originals.has(link))
      originals.set(link, {
        textShadow: link.style.textShadow,
        fontWeight: link.style.fontWeight,
      });
  }
  function clear(link) {
    const original = originals.get(link);
    if (original) {
      link.style.textShadow = original.textShadow;
      link.style.fontWeight = original.fontWeight;
      originals.delete(link);
    }
    badges.get(link)?.remove();
    badges.delete(link);
    newBadges.get(link)?.dispatchEvent(new Event("mouseleave"));
    newBadges.get(link)?.remove();
    newBadges.delete(link);
    link.removeAttribute("data-fmhy-unsafe");
    link.removeAttribute("data-fmhy-safe");
    link.removeAttribute("data-fmhy-processed");
  }
  function clearAll() {
    document.querySelectorAll("a[data-fmhy-processed]").forEach(clear);
    document
      .querySelectorAll(".fmhy-unsafe-badge, .fmhy-new-badge")
      .forEach((badge) => badge.remove());
  }
  function setUnsafeBadgeContent(badge, reason) {
    badge.replaceChildren();
    const icon = document.createElement("span");
    icon.style.cssText = "display: inline-block; font-size: 14px;";
    icon.textContent = "⚠️";
    badge.append(
      icon,
      document.createTextNode(
        ` ${getSettings().unsafeLabel || "FMHY Unsafe Site"}${reason ? `: ${reason}` : ""}`,
      ),
    );
  }

  function ensureBraveStyles() {
    let style = document.getElementById("fmhy-brave-style");
    if (!style) {
      style = document.createElement("style");
      style.id = "fmhy-brave-style";
      document.head.appendChild(style);
    }

    style.textContent = `
    a[data-fmhy-unsafe="true"] {
      text-shadow: 0 0 4px ${getSettings().untrustedColor} !important;
      font-weight: bold !important;
    }

    a[data-fmhy-safe="true"] {
      text-shadow: 0 0 4px ${getSettings().trustedColor} !important;
      font-weight: bold !important;
    }

    .fmhy-unsafe-badge {
      display: inline-block !important;
      color: #ffffff !important;
      background-color: #bd2026 !important;
      border-radius: 4px !important;
      padding: 0 5px !important;
      font-size: 12px !important;
      font-weight: bold !important;
      white-space: nowrap !important;
      min-width: 95px !important;
      width: fit-content !important;
    }
  `;
  }

  function highlightLink(link, type) {
    remember(link);
    const color =
      type === "trusted"
        ? getSettings().trustedColor
        : getSettings().untrustedColor;
    link.style.textShadow = `0 0 4px ${color}`;
    link.style.fontWeight = "bold";
  }

  // Neutral pill matching fmhy.net's NEW badge. It says nothing about safety,
  // so it stays grey regardless of the trusted highlight color.
  function addNewBadge(link, label, title, day) {
    // Only result titles get the pill. Favicon, cite and sitelink anchors
    // for the same domain would otherwise repeat it or claim it first.
    const titleSelector = "h1, h2, h3, h4, [role='heading'], .title";
    const heading =
      link.querySelector(titleSelector) || link.closest(titleSelector);
    if (!heading) return false;
    const badge = document.createElement("span");
    badge.className = "fmhy-new-badge";
    badge.textContent = label;
    SafeGuard.settings.attachBadgeTooltip(
      badge,
      day,
      title,
      undefined,
      getSettings().theme,
    );
    const style = {
      display: "inline-block",
      margin: "0 0 0 6px",
      padding: "1px 6px",
      border: "0",
      "border-radius": "999px",
      "background-color": "#3a3a3c",
      color: "#ffffff",
      font: "700 11px/1.4 Arial, Helvetica, sans-serif",
      "letter-spacing": "0.02em",
      "text-transform": "uppercase",
      "text-decoration": "none",
      "text-shadow": "none",
      "vertical-align": "middle",
      "white-space": "nowrap",
    };
    for (const [property, value] of Object.entries(style))
      badge.style.setProperty(property, value, "important");
    // Inside a block-level title the pill stays on the title's line.
    if (link.contains(heading)) heading.append(badge);
    else link.after(badge);
    trackBadge(newBadges, link, badge, () =>
      addNewBadge(link, label, title, day),
    );
    return true;
  }

  // Add a warning banner after an unsafe link
  function addWarningBanner(link, reason = null) {
    remember(link);
    const currentDomain = normalizeDomain(window.location.hostname);

    // Prefer result metadata on Brave, with normal inline placement as fallback.
    if (currentDomain.includes("brave")) {
      try {
        // Find the closest search result container
        const resultContainer = link.closest("article, li, .snippet");

        // Brave displays site-level badges beside its result metadata.
        const siteDiv = resultContainer?.querySelector(".site");

        if (siteDiv) {
          // Check if we already added a badge to this site div
          if (!siteDiv.querySelector(".fmhy-unsafe-badge")) {
            const badge = document.createElement("span");
            badge.className = "fmhy-unsafe-badge";
            setUnsafeBadgeContent(badge, reason);
            siteDiv.appendChild(badge);
            trackBadge(badges, link, badge, () =>
              addWarningBanner(link, reason),
            );
          }
          return;
        }
      } catch (e) {
        console.error("[FMHY SafeGuard] Error styling Brave Search link:", e);
      }
    }

    // For all other search engines, create a badge element
    const badge = document.createElement("span");
    Object.assign(badge.style, {
      backgroundColor: "#bd2026",
      color: "#fff",
      padding: "2px 6px",
      fontWeight: "bold",
      borderRadius: "4px",
      fontSize: "12px",
      display: "inline-block",
      transform: "rotate(180deg) scaleX(-1) !important",
      WebkitTransform: "rotate(180deg) scaleX(-1) !important",
      msTransform: "rotate(180deg) scaleX(-1) !important",
      position: "relative",
      zIndex: "9999",
    });

    badge.className = "fmhy-unsafe-badge";
    trackBadge(badges, link, badge, () => addWarningBanner(link, reason));

    // Add the warning icon and text
    setUnsafeBadgeContent(badge, reason);

    // Google-specific margin adjustment
    if (currentDomain.includes("google")) {
      badge.style.margin = "0 15px";
    }

    // Different insertion strategy for Google vs other engines
    if (currentDomain.includes("google")) {
      // For Google, find a suitable container
      let container = link;
      let parent = link.parentElement;

      // Look for a suitable container
      for (let i = 0; i < 3 && parent; i++) {
        if (
          parent.tagName === "DIV" ||
          parent.tagName === "LI" ||
          parent.querySelector("cite") ||
          parent.querySelector(".link")
        ) {
          container = parent;
          break;
        }
        parent = parent.parentElement;
      }

      // Try to place after cite element if it exists
      const citeElement = container.querySelector("cite");
      if (citeElement) {
        citeElement.after(badge);
      } else {
        // Insert after the title
        const resultTitle =
          container.querySelector("h3") ||
          container.querySelector("a[href]") ||
          link;
        if (resultTitle.nextSibling) {
          container.insertBefore(badge, resultTitle.nextSibling);
        } else {
          container.appendChild(badge);
        }
      }
    } else {
      // For other search engines, use the simple approach
      link.after(badge);
    }
  }

  return {
    clear,
    clearAll,
    repairBadge: (badge) => repairs.get(badge)?.(),
    highlightLink,
    addNewBadge,
    addWarningBanner,
    ensureBraveStyles,
  };
};
