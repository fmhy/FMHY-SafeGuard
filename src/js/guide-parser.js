// Loaded as a classic script in both browser workers and extension pages.
globalThis.SafeGuard ||= {};
SafeGuard.guideParser = (() => {
  "use strict";

  function extractUrlsFromMarkdown(markdown) {
    const urlRegex = /https?:\/\/[^\s)>]+/g;
    return markdown.match(urlRegex) || [];
  }

  function extractStarredUrlsFromMarkdown(markdown) {
    const starredUrls = [];

    for (const line of markdown.split("\n")) {
      if (!line.includes("⭐")) continue;

      const descriptionSeparator = line.search(/\s+-\s+/);
      const resourceGroup =
        descriptionSeparator === -1
          ? null
          : line.slice(0, descriptionSeparator);
      const sections = resourceGroup
        ? [resourceGroup]
        : line.match(/\*\*.*?\*\*/g) || [];
      for (const section of sections) {
        const links = section.matchAll(/\[[^\]]+\]\((https?:\/\/[^)\s]+)\)/g);
        for (const match of links) {
          starredUrls.push(match[1]);
        }
      }
    }

    return starredUrls;
  }

  // Only a single primary listing may own metadata. Links in the description
  // (Discord, other mirrors, sign-up pages) never inherit it.
  function collectMetadata(line, entries) {
    if (
      !/^\s*[*+-]\s/.test(line) ||
      !/(?:\.vitepress\/notes\/|\b(?:PW|password|invite code):)/i.test(line)
    )
      return;
    const split = line.search(/\s+-\s+/);
    if (split < 0) return;
    const group = line.slice(0, split);
    const urls = group.match(/https?:\/\/[^\s)>]+/g);
    if (urls?.length !== 1) return;
    const url = SafeGuard.resources.normalizeResourceUrl(urls[0]);
    if (!url) return;
    const description = line.slice(split).replace(/^\s*-\s+/, "");
    function add(field, value) {
      const key = field + ":" + url;
      // Conflicting values stay unresolved even if a later guide repeats one.
      entries[key] = key in entries && entries[key] !== value ? null : value;
    }
    for (const match of description.matchAll(
      /(?:^|\s+\/\s+)(PW|Password|Invite Code):\s*(?:`([^`\r\n]{1,128})`|([\w.-]{1,128}))(?=\s*(?:$|\s+\/\s+))/gi,
    )) {
      const value = match[2] || match[3];
      if (!/\s+(?:\/|or)\s+/i.test(value))
        add(/^invite/i.test(match[1]) ? "inviteCode" : "password", value);
    }
    for (const match of description.matchAll(
      /\]\(https:\/\/(?:github\.com\/fmhy\/edit\/blob\/main|raw\.githubusercontent\.com\/fmhy\/edit\/main)\/docs\/\.vitepress\/notes\/([a-z0-9_-]+)\.md\)/gi,
    ))
      add("note", match[1]);
  }

  function extractFmhyResourceMap(markdown, guideUrl, entries) {
    const resourceMap = {};
    let sectionUrl = guideUrl;

    for (const line of markdown.split("\n")) {
      if (entries) collectMetadata(line, entries);
      const heading = line.match(/^#{2,3}\s+(.+?)\s*$/);
      if (heading) {
        const anchor = heading[1]
          .replace(/<[^>]+>/g, "")
          .replace(/[*_`]/g, "")
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s-]/gu, "")
          .replace(/\s+/g, "-")
          .replace(/-+/g, "-")
          .replace(/^-+|-+$/g, "");
        sectionUrl = anchor ? `${guideUrl}#${anchor}` : guideUrl;
      }

      for (const match of line.matchAll(
        /\[[^\]]+\]\((https?:\/\/[^)\s]+)\)/g,
      )) {
        resourceMap[match[1]] = sectionUrl;
      }
      for (const match of line.matchAll(/<(https?:\/\/[^>\s]+)>/g)) {
        resourceMap[match[1]] = sectionUrl;
      }
    }

    return resourceMap;
  }

  return {
    extractUrlsFromMarkdown,
    extractStarredUrlsFromMarkdown,
    extractFmhyResourceMap,
  };
})();
