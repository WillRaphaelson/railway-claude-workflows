import { createServer } from "node:http";

function sendJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body) + "\n");
}

export function makeServer(db) {
  return createServer(async (request, response) => {
    const path = (request.url ?? "").split("?", 1)[0];
    if (request.method !== "GET" || !["/health", "/releases"].includes(path)) {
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

      const { rows } = await db.query(
        "SELECT version, summary FROM releases ORDER BY version LIMIT 100",
      );
      sendJson(response, 200, { releases: rows });
    } catch (error) {
      console.error("release database unavailable", { code: error.code });
      sendJson(response, 503, { error: "database unavailable" });
    }
  });
}
