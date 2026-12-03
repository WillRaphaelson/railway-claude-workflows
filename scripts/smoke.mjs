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

console.log("/health returned 200 and /releases returned the seeded PostgreSQL row");
