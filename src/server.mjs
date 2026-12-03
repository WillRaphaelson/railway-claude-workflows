import { openDatabase } from "./db.mjs";
import { makeServer } from "./http.mjs";

const db = openDatabase();
const server = makeServer(db);
const port = Number(process.env.PORT ?? 3000);

server.listen(port, "0.0.0.0", () => {
  console.log(`release API listening on port ${port}`);
});

function shutdown() {
  server.close(async () => {
    await db.end();
  });
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
