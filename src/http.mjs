import { createServer } from "node:http";

const ROUTES = ["/health", "/releases", "/releases.csv"];
const RELEASES_SQL = "SELECT version, summary FROM releases ORDER BY version LIMIT 100";
const CSV_COLUMNS = ["version", "summary"];

function sendJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body) + "\n");
}

// RFC 4180: quote a field when it contains a delimiter, quote, or line break,
// and double any embedded quotes. Values are otherwise written unchanged.
function csvField(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows) {
  const lines = [CSV_COLUMNS, ...rows.map((row) => CSV_COLUMNS.map((column) => row[column]))];
  return lines.map((fields) => fields.map(csvField).join(",") + "\r\n").join("");
}

function sendCsv(response, filename, body) {
  response.writeHead(200, {
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": `attachment; filename="${filename}"`,
  });
  response.end(body);
}

export function makeServer(db) {
  return createServer(async (request, response) => {
    const path = (request.url ?? "").split("?", 1)[0];
    if (request.method !== "GET" || !ROUTES.includes(path)) {
      console.info("route not found", { method: request.method, path });
      sendJson(response, 404, { error: "not found" });
      return;
    }

    try {
      if (path === "/health") {
        await db.query("SELECT 1 FROM releases LIMIT 1");
        sendJson(response, 200, { status: "ok" });
        return;
      }

      const { rows } = await db.query(RELEASES_SQL);
      if (path === "/releases.csv") {
        sendCsv(response, "release-notes.csv", toCsv(rows));
        return;
      }
      sendJson(response, 200, { releases: rows });
    } catch (error) {
      console.error("release database unavailable", { code: error.code });
      sendJson(response, 503, { error: "database unavailable" });
    }
  });
}
