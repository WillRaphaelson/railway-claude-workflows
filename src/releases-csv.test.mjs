import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { makeServer, toCsv } from "./http.mjs";

async function start(t, query) {
  const server = makeServer({ query });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

// Minimal RFC 4180 reader used to prove the output round-trips.
function parseCsv(text) {
  const records = [];
  let record = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      record.push(field);
      field = "";
    } else if (char === "\r" && text[i + 1] === "\n") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
      i += 1;
    } else {
      field += char;
    }
  }
  assert.equal(quoted, false, "unterminated quoted field");
  assert.equal(field + record.join(""), "", "CSV must end with CRLF");
  return records;
}

const tricky = [
  { version: "1.0.0", summary: "Plain summary." },
  { version: "1.1.0", summary: "Fixes, improvements, and more" },
  { version: "1.2.0", summary: 'Adds the "export" button' },
  { version: "1.3.0", summary: "Line one\nLine two\r\nLine three\rend" },
  { version: "2.0.0-β", summary: "Unicode: café, 日本語, emoji 🚀, RTL שלום" },
  { version: "2.1.0", summary: ' leading/trailing spaces, "mixed", ok\n ' },
  { version: "2.2.0", summary: "" },
];

test("GET /releases.csv downloads release-notes.csv as UTF-8 CSV", async (t) => {
  const base = await start(t, async () => ({ rows: [tricky[0]] }));
  const response = await fetch(base + "/releases.csv");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/csv; charset=utf-8");
  assert.equal(
    response.headers.get("content-disposition"),
    'attachment; filename="release-notes.csv"',
  );
  assert.equal(await response.text(), "version,summary\r\n1.0.0,Plain summary.\r\n");
});

test("CSV preserves commas, quotes, line breaks, and Unicode byte-for-byte", async (t) => {
  const base = await start(t, async () => ({ rows: tricky }));
  const response = await fetch(base + "/releases.csv");
  const bytes = Buffer.from(await response.arrayBuffer());
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const [header, ...records] = parseCsv(text);
  assert.deepEqual(header, ["version", "summary"]);
  assert.deepEqual(
    records.map(([version, summary]) => ({ version, summary })),
    tricky,
  );
  assert.match(text, /"Fixes, improvements, and more"/);
  assert.match(text, /"Adds the ""export"" button"/);
});

test("CSV and JSON routes share the same query, ordering, and 100-row limit", async (t) => {
  const seen = [];
  const rows = Array.from({ length: 100 }, (_, i) => ({
    version: `1.0.${String(i).padStart(3, "0")}`,
    summary: `Release ${i}`,
  }));
  const base = await start(t, async (sql) => {
    seen.push(sql);
    return { rows };
  });
  const json = await (await fetch(base + "/releases")).json();
  const csv = parseCsv(await (await fetch(base + "/releases.csv")).text());
  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
  assert.match(seen[0], /SELECT version, summary FROM releases ORDER BY version LIMIT 100$/);
  assert.equal(csv.length, 101);
  assert.deepEqual(
    csv.slice(1).map(([version, summary]) => ({ version, summary })),
    json.releases,
  );
});

test("an empty table downloads a header-only CSV", async (t) => {
  const base = await start(t, async () => ({ rows: [] }));
  const response = await fetch(base + "/releases.csv");
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "version,summary\r\n");
});

test("a database error on the CSV route returns the generic 503", async (t) => {
  const base = await start(t, async () => {
    throw Object.assign(new Error("internal server details"), { code: "57P01" });
  });
  const response = await fetch(base + "/releases.csv");
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("content-disposition"), null);
  assert.deepEqual(await response.json(), { error: "database unavailable" });
});

test("CSV route accepts a query string but only GET", async (t) => {
  const base = await start(t, async () => ({ rows: [] }));
  assert.equal((await fetch(base + "/releases.csv?download=1")).status, 200);
  assert.equal((await fetch(base + "/releases.csv", { method: "POST" })).status, 404);
  assert.equal((await fetch(base + "/releases.CSV")).status, 404);
});

test("toCsv leaves plain fields unquoted and treats null as empty", () => {
  assert.equal(
    toCsv([{ version: "3.0.0", summary: null }]),
    "version,summary\r\n3.0.0,\r\n",
  );
});
