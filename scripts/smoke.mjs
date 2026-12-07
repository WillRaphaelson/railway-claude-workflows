import assert from "node:assert/strict";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const health = await fetch(new URL("/health", base));
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), { status: "ok" });

const releases = await fetch(new URL("/releases", base));
assert.equal(releases.status, 200);
assert.deepEqual(await releases.json(), {
  releases: [{ version: "1.0.0", summary: "Release notes are available." }],
});

const csv = await fetch(new URL("/releases.csv", base));
assert.equal(csv.status, 200);
assert.equal(csv.headers.get("content-type"), "text/csv; charset=utf-8");
assert.equal(csv.headers.get("content-disposition"), 'attachment; filename="release-notes.csv"');
assert.equal(await csv.text(), "version,summary\r\n1.0.0,Release notes are available.\r\n");

console.log("/health returned 200, and /releases and /releases.csv returned the seeded PostgreSQL row");
