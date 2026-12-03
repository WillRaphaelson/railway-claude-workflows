import pg from "pg";

export function openDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }

  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 3_000,
    query_timeout: 3_000,
  });
  pool.on("error", (error) => {
    console.error("postgres idle connection error", { code: error.code });
  });
  return pool;
}
