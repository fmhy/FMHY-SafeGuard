document.addEventListener("DOMContentLoaded", async () => {
  "use strict";
  const browserAPI = typeof browser !== "undefined" ? browser : chrome;
  const { applyTheme, parseDomainList, nextUpdateTime } = SafeGuard.settings;
  const element = (id) => document.getElementById(id);
  const notification = element("notification");
  const updateStatus = element("updateStatus");
  const updateButton = element("updateNowBtn");
  const saveButton = element("saveSettings");
  const fields = {
    theme: ["themeSelect", "value"],
    language: ["languageSelect", "value"],
    showWarning: ["warningToggle", "checked"],
    updateFrequency: ["updateFrequency", "value"],
    highlightTrusted: ["highlightTrustedToggle", "checked"],
    highlightUntrusted: ["highlightUntrustedToggle", "checked"],
    showWarningBanners: ["showWarningBannersToggle", "checked"],
    showNewBadges: ["showNewBadgesToggle", "checked"],
    showCategories: ["showCategoriesToggle", "checked"],
    showFeatureTags: ["showFeatureTagsToggle", "checked"],
    showNotes: ["showNotesToggle", "checked"],
    showPasswords: ["showPasswordsToggle", "checked"],
    showInviteCodes: ["showInviteCodesToggle", "checked"],
    showRecentRemovals: ["showRecentRemovalsToggle", "checked"],
    trustedColor: ["trustedColor", "value"],
    untrustedColor: ["untrustedColor", "value"],
    userTrustedDomains: ["trustedDomains", "value"],
    userUntrustedDomains: ["untrustedDomains", "value"],
  };
  let notificationTimer;
  element("versionNumber").textContent =
    browserAPI.runtime.getManifest().version;

  function showNotification(message, isError = false) {
    notification.textContent = message;
    notification.classList.toggle("bad", isError);
    notification.classList.add("show");
    clearTimeout(notificationTimer);
    notificationTimer = setTimeout(
      () => notification.classList.remove("show"),
      3000,
    );
  }

  const tr = window.i18n.getMessage;
  const section = element("section");
  function navigate(id) {
    for (const panel of document.querySelectorAll("article section"))
      panel.hidden = panel.id !== id;
    for (const button of document.querySelectorAll("nav button")) {
      const active = button.dataset.target === id;
      button.classList.toggle("active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    }
    section.value = id;
  }
  for (const button of document.querySelectorAll("[data-target]"))
    button.onclick = () => navigate(button.dataset.target);
  section.onchange = () => navigate(section.value);
  navigate("overview");
  const theme = element("themeSelect");
  const trigger = element("themeTrigger");
  const choices = element("themeChoices");
  const picker = trigger.parentElement;
  function toggleChoices(open) {
    choices.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (open) choices.querySelector(".active").focus();
  }
  trigger.onclick = () => toggleChoices(choices.hidden);
  for (const event of ["click", "focusin"])
    document.addEventListener(event, (e) => {
      if (!choices.hidden && !picker.contains(e.target)) toggleChoices(false);
    });
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !choices.hidden) {
      toggleChoices(false);
      trigger.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    if (choices.hidden) {
      toggleChoices(true);
      return;
    }
    const options = [...choices.children];
    const offset = event.key === "ArrowDown" ? 1 : -1;
    options[
      (options.indexOf(document.activeElement) + offset + options.length) %
        options.length
    ].focus();
  });
  function drawTheme() {
    if (!theme.value) theme.value = "system";
    applyTheme(theme.value);
    for (const button of document.querySelectorAll("[data-mode]")) {
      const active = button.dataset.mode === theme.value;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    const current = choices.querySelector(".active");
    trigger.replaceChildren(current.querySelector("svg").cloneNode(true));
    trigger.title = `${tr("theme")}: ${current.textContent.trim()}`;
    trigger.setAttribute("aria-label", trigger.title);
    trigger.disabled = false;
  }
  for (const button of document.querySelectorAll("[data-mode]"))
    button.onclick = () => {
      if (choices.contains(button)) {
        toggleChoices(false);
        trigger.focus();
      }
      if (theme.value === button.dataset.mode) return;
      theme.value = button.dataset.mode;
      drawTheme();
      markDirty();
    };
  const domainIds = ["trustedDomains", "untrustedDomains"];
  const domains = (id) => parseDomainList(element(id).value);
  function renderList() {
    const list = element("domainList");
    list.replaceChildren();
    for (const id of domainIds) {
      const trusted = id === domainIds[0];
      for (const host of domains(id)) {
        const row = document.createElement("div");
        row.className = "row domain";
        const label = document.createElement("b");
        label.textContent = host;
        const rating = document.createElement("span");
        rating.className = trusted ? "good" : "bad";
        rating.textContent = tr(trusted ? "trustedLabel" : "untrustedLabel");
        const remove = document.createElement("button");
        remove.textContent = tr("removeDomain");
        remove.setAttribute("aria-label", `${remove.textContent}: ${host}`);
        remove.onclick = () => {
          element(id).value = domains(id)
            .filter((name) => name !== host)
            .join("\n");
          renderList();
          markDirty();
        };
        row.append(label, rating, remove);
        list.append(row);
      }
    }
  }
  const domain = element("domain");
  domain.oninput = () => domain.setCustomValidity("");
  element("domainForm").onsubmit = (event) => {
    event.preventDefault();
    const [host] = parseDomainList(domain.value);
    if (!host) {
      domain.setCustomValidity(tr("invalidDomain"));
      domain.reportValidity();
      return;
    }
    for (const id of domainIds) {
      const entries = domains(id).filter((name) => name !== host);
      if (id === element("rating").value) entries.push(host);
      element(id).value = entries.join("\n");
    }
    domain.value = "";
    renderList();
    markDirty();
  };
  const example = element("example");
  const scenarios = {
    showNewBadgesToggle: "streaming",
    showFeatureTagsToggle: "streaming",
    showNotesToggle: "archive",
    showPasswordsToggle: "archive",
    showInviteCodesToggle: "community",
    showRecentRemovalsToggle: "removed",
  };
  const samples = {
    streaming: ["video.example", "glowing", "Video › Stream Aggregators"],
    archive: ["archive.example", "safe", "Download › Archives"],
    community: ["club.example", "safe", "Social › Communities"],
    removed: ["former.example", "default", ""],
  };
  function renderPreview() {
    const enabled = (id) => element(id + "Toggle").checked;
    const scenario = example.value;
    const [host, icon, guide] = samples[scenario];
    const streaming = scenario === "streaming";
    const removed = scenario === "removed";
    const recent = removed && enabled("showRecentRemovals");
    element("previewIcon").src = `../res/icons/${icon}.png`;
    const verdict = removed
      ? recent
        ? "statusRecentlyRemoved"
        : "statusNoData"
      : streaming
        ? "statusSuperstar"
        : "statusSafe";
    window.i18n.renderSanitizedMarkup(element("verdict"), tr(verdict, host));
    element("categorySample").textContent = removed
      ? recent
        ? tr("viewRecentRemovals")
        : ""
      : enabled("showCategories")
        ? `${tr("listedIn")} ${guide}`
        : tr("viewOnFmhy");
    element("newSample").hidden = !streaming || !enabled("showNewBadges");
    element("tags").hidden = !streaming || !enabled("showFeatureTags");
    element("passwordSample").hidden =
      scenario !== "archive" || !enabled("showPasswords");
    element("noteSample").hidden =
      scenario !== "archive" || !enabled("showNotes");
    element("inviteSample").hidden =
      scenario !== "community" || !enabled("showInviteCodes");
    element("safeMark").hidden = !enabled("highlightTrusted");
    element("unsafeMark").hidden = !enabled("highlightUntrusted");
    element("safeMark").style.backgroundColor = element("trustedColor").value;
    element("unsafeMark").style.backgroundColor =
      element("untrustedColor").value;
    element("banner").hidden = !enabled("showWarningBanners");
    element("warningExample").hidden = !enabled("warning");
    window.i18n.renderSanitizedMarkup(
      element("warningSample"),
      tr(enabled("warning") ? "statusUnsafe" : "warningOff", "mirror.example"),
    );
  }
  example.onchange = renderPreview;
  let revision = 0;
  let savedRevision = 0;
  function markDirty() {
    revision++;
    showNotification(tr("unsavedChanges"));
    clearTimeout(notificationTimer);
  }
  window.addEventListener("beforeunload", (event) => {
    if (revision !== savedRevision) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  for (const [id] of Object.values(fields)) {
    element(id).addEventListener("input", () => {
      markDirty();
      if (domainIds.includes(id)) {
        renderList();
        return;
      }
      if (scenarios[id]) example.value = scenarios[id];
      if (id === "showCategoriesToggle" && example.value === "removed")
        example.value = "streaming";
      renderPreview();
    });
  }
  function redraw() {
    document.documentElement.lang = window.i18n.getCurrentLanguage();
    drawTheme();
    renderList();
    renderPreview();
    if (revision !== savedRevision) showNotification(tr("unsavedChanges"));
  }
  function formatDate(value) {
    const date = new Date(value);
    return value && Number.isFinite(date.getTime())
      ? date.toLocaleString(window.i18n.getCurrentLanguage(), {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : tr("noTime");
  }
  async function updateNextUpdateStatus() {
    try {
      const data = await browserAPI.storage.local.get([
        "lastUpdated",
        "updateFrequency",
      ]);
      const next = nextUpdateTime(data.lastUpdated, data.updateFrequency);
      updateStatus.textContent =
        next && next <= Date.now() ? tr("pendingUpdate") : formatDate(next);
    } catch {
      updateStatus.textContent = tr("loadError");
    }
  }
  const countDefaults = {
    unsafeFilterCount: 0,
    potentiallyUnsafeFilterCount: 0,
    safeSiteCount: 0,
    starredSiteCount: 0,
    superstarCount: 0,
  };
  function displayCount(id, count, animate) {
    const node = element(id);
    const value = count.toLocaleString(window.i18n.getCurrentLanguage());
    if (node.textContent === value && !animate) return;
    node.textContent = value;
    if (
      animate &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      node.animate?.(
        [
          { opacity: 0.35, transform: "translateY(4px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 350, easing: "ease-out" },
      );
    }
  }
  async function loadFilterlistStats(animate = false) {
    try {
      const stats = await browserAPI.storage.local.get({
        ...countDefaults,
        lastUpdated: null,
        newListings: {},
      });
      for (const key of Object.keys(countDefaults))
        displayCount(key, stats[key], animate);
      const now = Date.now();
      const recent = Object.values(stats.newListings).filter((date) =>
        SafeGuard.settings.isNewListing(date, now),
      ).length;
      displayCount("recentCount", recent, animate);
      element("lastUpdated").textContent = formatDate(stats.lastUpdated);
      await updateNextUpdateStatus();
    } catch (error) {
      console.error("Error loading filter statistics:", error);
      for (const key of [
        ...Object.keys(countDefaults),
        "recentCount",
        "lastUpdated",
      ])
        element(key).textContent = tr("loadError");
    }
  }
  // Guide dates can arrive after the initial filterlist update.
  browserAPI.storage.onChanged.addListener((changes, area) => {
    if (
      area === "local" &&
      ("newListings" in changes ||
        "lastUpdated" in changes ||
        "superstarCount" in changes)
    )
      loadFilterlistStats();
  });

  async function sendAction(action) {
    const response = await browserAPI.runtime.sendMessage({ action });
    if (!response || response.status === "error")
      throw new Error(response?.error || "No response from background");
    return response;
  }

  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true;
    const saving = revision;
    try {
      const settings = {};
      for (const [key, [id, property]] of Object.entries(fields)) {
        const value = element(id)[property];
        settings[key] = key.endsWith("Domains")
          ? parseDomainList(value)
          : value;
      }
      await browserAPI.storage.local.set(settings);
      await sendAction("updateAlarm");
      await sendAction("refreshAllTabs");
      savedRevision = saving;
      showNotification(
        tr(revision === saving ? "settingsSaved" : "unsavedChanges"),
      );
      await updateNextUpdateStatus();
    } catch (error) {
      console.error("Error saving settings:", error);
      showNotification(tr("saveError"), true);
    } finally {
      saveButton.disabled = false;
    }
  });

  element("themeSelect").addEventListener("change", (event) =>
    applyTheme(event.target.value),
  );
  element("languageSelect").addEventListener("change", async (event) => {
    try {
      await browserAPI.storage.local.set({ language: event.target.value });
      await window.i18n.setLanguage(event.target.value);
      redraw();
      await loadFilterlistStats();
    } catch (error) {
      console.error("Error changing language:", error);
      showNotification(tr("loadError"), true);
    }
  });
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (element("themeSelect").value === "system") applyTheme("system");
    });
  browserAPI.runtime.onMessage.addListener((message) => {
    if (message.type === "filterlistUpdated") loadFilterlistStats();
  });

  updateButton.addEventListener("click", async () => {
    const message = (key, fallback) => window.i18n?.getMessage(key) || fallback;
    const label = updateButton.querySelector("span") || updateButton;
    updateButton.disabled = true;
    updateButton.classList.add("updating");
    label.textContent = message("updating", "Updating...");
    try {
      await sendAction("forceUpdate");
      await loadFilterlistStats(true);
      showNotification(
        message("filterlistUpdated", "Filterlist updated successfully!"),
      );
    } catch (error) {
      console.error("Update failed:", error);
      showNotification(
        message("updateFailed", "Update failed. Please try again."),
        true,
      );
    } finally {
      updateButton.disabled = false;
      updateButton.classList.remove("updating");
      label.textContent = message("updateNow", "Update Now");
    }
  });

  try {
    const settings = await SafeGuard.settings.read(browserAPI.storage.local);
    for (const [key, [id, property]] of Object.entries(fields)) {
      element(id)[property] = Array.isArray(settings[key])
        ? settings[key].join("\n")
        : settings[key];
    }
    await window.i18n.ready;
    redraw();
    saveButton.disabled = false;
    await loadFilterlistStats();
  } catch (error) {
    console.error("Error loading settings:", error);
    showNotification(tr("loadError"), true);
  }
  const updateTimer = setInterval(loadFilterlistStats, 60000);
  window.addEventListener("unload", () => {
    clearInterval(updateTimer);
    clearTimeout(notificationTimer);
  });
});
