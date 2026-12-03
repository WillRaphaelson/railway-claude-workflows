import { openDatabase } from "./db.mjs";

const db = openDatabase();
try {
  await db.query(`
    CREATE TABLE IF NOT EXISTS releases (
      version text PRIMARY KEY,
      summary text NOT NULL
    );

    INSERT INTO releases (version, summary)
    VALUES ('1.0.0', 'Release notes are available.')
    ON CONFLICT (version) DO NOTHING;
  `);
  console.log("release schema ready");
} finally {
  await db.end();
}
