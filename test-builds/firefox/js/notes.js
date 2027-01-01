"use strict";
globalThis.SafeGuard ||= {};
SafeGuard.createNotes = ({ storage, fetch, loadBundle }) => {
  const url =
    "https://raw.githubusercontent.com/fmhy/FMHY-SafeGuard/notes-data/fmhy-notes.json";
  const limit = 512 * 1024;
  let current, pending;
  function valid(data) {
    if (
      !/^https:\/\/github\.com\/fmhy\/edit\/tree\/[0-9a-f]{40}\/docs\/\.vitepress\/notes$/.test(
        data?.source,
      ) ||
      !data.notes ||
      typeof data.notes !== "object" ||
      Array.isArray(data.notes)
    )
      return false;
    const entries = Object.entries(data.notes);
    return (
      entries.length > 0 &&
      entries.length < 1000 &&
      entries.every(
        ([key, text]) =>
          /^[a-z0-9_-]{1,128}$/i.test(key) &&
          typeof text === "string" &&
          text.length <= 65536 &&
          text.trim(),
      )
    );
  }
  async function cached() {
    const { noteSnapshot } = await storage.get("noteSnapshot");
    return valid(noteSnapshot) ? noteSnapshot : null;
  }
  async function load() {
    return current ?? (await cached().catch(() => null))?.notes ?? loadBundle();
  }
  async function update() {
    if ((await storage.get("showNotes")).showNotes === false) return;
    const previous = await cached();
    const headers = previous?.etag ? { "If-None-Match": previous.etag } : {};
    const response = await fetch(url, {
      headers,
      cache: "no-cache",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 304) return;
    if (
      response.status !== 200 ||
      Number(response.headers.get("content-length")) > limit
    )
      throw Error("Notes feed unavailable");
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0,
      text = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw Error("Oversized notes feed");
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    if (!valid(data)) throw Error("Invalid notes feed");
    const { source, notes } = data;
    const etag = response.headers.get("etag");
    if (
      previous?.source === source &&
      previous.etag === etag &&
      JSON.stringify(previous.notes) === JSON.stringify(notes)
    )
      return;
    if ((await storage.get("showNotes")).showNotes === false) return;
    await storage.set({ noteSnapshot: { source, notes, etag } });
    current = notes;
    return true;
  }
  function refresh() {
    pending ??= update()
      .catch(() => {
        console.warn("FMHY notes unavailable; keeping local copy");
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }
  return { load, refresh };
};
