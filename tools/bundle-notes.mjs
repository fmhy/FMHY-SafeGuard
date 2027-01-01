// Refresh the offline note bundle from a pinned fmhy/edit commit, never from browsing history.
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
const ref = process.argv[2];
if (!/^[0-9a-f]{40}$/.test(ref))
  throw Error("Pass the full fmhy/edit commit SHA");
const folder = "docs/.vitepress/notes";
async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Error(`${r.status}: ${url}`);
  return r;
}
const files = await (
  await get(
    `https://api.github.com/repos/fmhy/edit/contents/${folder}?ref=${ref}`,
  )
).json();
if (!files.length || files.length >= 1000) throw Error("Incomplete file list");
const notes = Object.create(null);
for (let start = 0; start < files.length; start += 6) {
  await Promise.all(
    files.slice(start, start + 6).map(async ({ name, sha, size, type }) => {
      if (type !== "file" || !/^[-a-z0-9_]+\.md$/i.test(name) || size > 65536)
        throw Error(`Unexpected note: ${name}`);
      const data = Buffer.from(
        await (
          await get(
            `https://raw.githubusercontent.com/fmhy/edit/${ref}/${folder}/${name}`,
          )
        ).arrayBuffer(),
      );
      if (
        createHash("sha1")
          .update(`blob ${data.length}\0`)
          .update(data)
          .digest("hex") !== sha
      )
        throw Error(`Content mismatch: ${name}`);
      notes[name.slice(0, -3)] = data.toString("utf8").trim();
    }),
  );
}
const ordered = Object.fromEntries(
  Object.keys(notes)
    .sort()
    .map((key) => [key, notes[key]]),
);
await writeFile(
  new URL("../src/res/fmhy-notes.json", import.meta.url),
  JSON.stringify(
    {
      source: `https://github.com/fmhy/edit/tree/${ref}/${folder}`,
      notes: ordered,
    },
    null,
    2,
  ) + "\n",
);
console.log("Bundled", files.length, "notes");
