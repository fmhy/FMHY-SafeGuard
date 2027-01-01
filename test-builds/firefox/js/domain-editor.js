globalThis.SafeGuard ||= {};
SafeGuard.domainEditor = {
  init({ element, tr, markDirty }) {
    const ids = ["trustedDomains", "untrustedDomains"];
    const parse = SafeGuard.settings.parseDomainList;
    const rating = (id) =>
      tr(id === ids[0] ? "trustedLabel" : "untrustedLabel");
    const lists = () => ids.map((id) => parse(element(id).value));
    const feedback = element("domainFeedback");
    const search = element("domainSearch");
    const filter = element("domainFilter");
    function validate(current = lists()) {
      feedback.textContent = "";
      for (const id of ids) {
        for (const raw of element(id).value.split("\n")) {
          const line = raw.trim();
          if (!line || line.startsWith("#") || line.startsWith("//")) continue;
          if (!parse(line).length) {
            feedback.textContent = tr("invalidDomain") + " " + line;
            return false;
          }
        }
      }
      const [trusted, untrusted] = current;
      const blocked = new Set(untrusted);
      const conflict = trusted.find((host) => blocked.has(host));
      if (conflict) {
        feedback.textContent = tr("domainConflict") + " " + conflict;
        return false;
      }
      return true;
    }
    function move(host, target, source) {
      for (const id of ids) {
        if (source && id !== source && !target) continue;
        const field = element(id);
        const lines = field.value
          .split("\n")
          .filter((line) => parse(line)[0] !== host);
        if (id === target) lines.push(host);
        field.value = lines.join("\n").trim();
      }
      markDirty();
      renderList();
    }
    const list = element("domainList");
    const more = element("moreDomains");
    const batchSize = 50;
    let limit = batchSize,
      entries = [],
      rows = new Map();
    function makeRow(id, host) {
      const row = document.createElement("div");
      row.className = "row domain";
      const name = document.createElement("b");
      name.textContent = host;
      const choice = document.createElement("select");
      choice.setAttribute("aria-label", tr("domainRating") + ": " + host);
      for (const key of ids) choice.add(new Option(rating(key), key));
      choice.value = id;
      choice.onchange = () => move(host, choice.value, id);
      const remove = document.createElement("button");
      remove.textContent = tr("removeDomain");
      remove.setAttribute("aria-label", remove.textContent + ": " + host);
      remove.onclick = () => move(host, null, id);
      row.append(name, choice, remove);
      return row;
    }
    function renderList() {
      entries = lists();
      validate(entries);
      rows.clear();
      element("domainCounts").textContent = ids
        .map((id, i) => rating(id) + ": " + entries[i].length)
        .join(" · ");
      display();
    }
    function display() {
      const query = search.value.toLowerCase().trim();
      const next = new Map();
      more.hidden = true;
      matches: for (const [i, id] of ids.entries()) {
        if (filter.value !== "all" && filter.value !== id) continue;
        for (const host of entries[i]) {
          if (!host.includes(query)) continue;
          if (next.size === limit) {
            more.hidden = false;
            break matches;
          }
          const key = id + ":" + host;
          next.set(key, rows.get(key) ?? makeRow(id, host));
        }
      }
      for (const [key, row] of rows) if (!next.has(key)) row.remove();
      if (!next.size)
        list.textContent = tr(
          entries.some((arr) => arr.length) ? "noMatches" : "emptyDomains",
        );
      else {
        if (!rows.size) list.replaceChildren();
        let cursor = list.firstChild;
        for (const row of next.values()) {
          if (row !== cursor) list.insertBefore(row, cursor);
          else cursor = cursor.nextSibling;
        }
      }
      rows = next;
    }
    search.oninput = filter.onchange = () => {
      limit = batchSize;
      display();
    };
    more.onclick = () => {
      limit += batchSize;
      display();
    };
    const domain = element("domain");
    domain.oninput = () => domain.setCustomValidity("");
    element("domainForm").onsubmit = (event) => {
      event.preventDefault();
      const [host] = parse(domain.value);
      if (!host) {
        domain.setCustomValidity(tr("invalidDomain"));
        domain.reportValidity();
        return;
      }
      search.value = "";
      filter.value = "all";
      move(host, element("rating").value);
      domain.value = "";
    };
    return { validate, renderList };
  },
};
