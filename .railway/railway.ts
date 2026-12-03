import { defineRailway, github, postgres, project, service } from "railway/iac";

export default defineRailway(() => {
  const db = postgres("postgres");
  const api = service("api", {
    source: github("WillRaphaelson/railway-claude-workflows"),
    preDeploy: "npm run migrate",
    start: "npm start",
    healthcheck: "/health",
    env: { DATABASE_URL: db.env.DATABASE_URL },
  });

  return project("claude-railway-guide", { resources: [db, api] });
});
