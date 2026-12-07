import { writeFile } from "node:fs/promises";
import OpenAI from "openai";
import { Sandbox } from "railway";

const railwayToken = process.env.RAILWAY_TOKEN;
const executorKey = process.env.OPENAI_EXECUTOR_API_KEY;
if (!railwayToken || !executorKey || !process.env.OPENAI_API_KEY) {
  throw new Error("Set RAILWAY_TOKEN, OPENAI_EXECUTOR_API_KEY, and OPENAI_API_KEY.");
}

const sessions = new OpenAI({ maxRetries: 0 }).beta.agents.sessions;
const stop = new AbortController();
process.once("SIGINT", () => stop.abort(new Error("Interrupted.")));
process.once("SIGTERM", () => stop.abort(new Error("Interrupted.")));
const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(300_000)]);
const sandbox = await Sandbox.create({
  token: railwayToken,
  authType: "project-token",
  networkIsolation: "ISOLATED",
  idleTimeoutMinutes: 5,
});
let sessionId;

try {
  const setup = await sandbox.exec(
    "mkdir -p /workspace && npm install --prefix /tmp/codex-executor @openai/codex@0.176.0-alpha.35",
    { signal, timeoutSec: 120 },
  );
  if (setup.exitCode !== 0) throw new Error("Could not install the executor.");

  await sandbox.files.write(
    "/workspace/support-ticket.md",
    [
    "A customer reports that the release-notes CSV splits summaries into extra fields or records.",
    "Repair the encoder, preserve the original strings, and keep the regression tests.",
    "",
    "Current csv.mjs:",
    "export function releaseCsv(rows) {",
    "  return [\"version,summary\", ...rows.map((row) => `${row.version},${row.summary}`)]",
    "    .join(\"\\r\\n\") + \"\\r\\n\";",
    "}",
    "",
    "Regression cases for csv.test.mjs:",
    "import assert from \"node:assert/strict\";",
    "import test from \"node:test\";",
    "import { releaseCsv } from \"./csv.mjs\";",
    "",
    "test(\"commas and newlines stay in one summary field\", () => {",
    "  assert.equal(",
    "    releaseCsv([{ version: \"1.1.0\", summary: \"Invoices, exports\\nand more\" }]),",
    "    'version,summary\\r\\n\"1.1.0\",\"Invoices, exports\\nand more\"\\r\\n',",
    "  );",
    "});",
    "",
    "test(\"embedded quotes are escaped\", () => {",
    "  assert.equal(",
    "    releaseCsv([{ version: \"1.2.0\", summary: 'The \"paid\" filter' }]),",
    "    'version,summary\\r\\n\"1.2.0\",\"The \"\"paid\"\" filter\"\\r\\n',",
    "  );",
    "});",
  ].join("\n"),
  );

  const session = await sessions.create({
    agent: {
      model: "gpt-6-astra",
      instructions: "Fix the CSV export described in the support ticket. Reproduce the failure, repair it, and verify the supplied cases. Write a concise report including the complete corrected encoder to summary.md.",
    },
    environment: { type: "self_hosted", workspace_directory: "/workspace" },
  }, { signal, timeout: 15_000 });
  sessionId = session.id;

  const environment = session.environment;
  if (environment?.type !== "self_hosted" || !environment.remote_url) {
    throw new Error("The session did not return a self-hosted environment URL.");
  }

  const events = await sessions.events.stream(sessionId, { signal });

  // Pass only the restricted environment key to the executor.
  const executor = sandbox.exec(
    'exec /tmp/codex-executor/node_modules/.bin/codex exec-server --remote "$EXECUTOR_URL" --environment-id "$EXECUTOR_ID"',
    {
      cwd: "/workspace",
      env: {
        CODEX_API_KEY: executorKey,
        EXECUTOR_URL: environment.remote_url,
        EXECUTOR_ID: environment.id,
      },
      signal,
      ephemeral: true,
      captureOutput: false,
    },
  );

  const waitForSummary = async () => {
    let sent = false;
    for await (const event of events) {
      if (event.type === "agent.session.environment.connected" && !sent) {
        sent = true;
        await sessions.events.create(session.id, {
          events: [{
            type: "agent.session.input.message",
            input: [{
              role: "user",
              content: [{
                type: "input_text",
                text: "Read support-ticket.md and create csv.mjs and csv.test.mjs from its supplied code. Run node --test to reproduce the problem, fix csv.mjs, rerun the tests, and write the corrected encoder plus a short account of the observed failure and passing checks to summary.md. Keep the report below 4 KiB.",
              }],
            }],
          }],
        }, { signal });
      }

      if (event.type === "agent.session.turn.completed" && event.turn.subagent_id === null && sent) return;
      if (event.type === "error" || event.type === "agent.session.environment.failed" ||
          event.type === "agent.session.failed" ||
          ((event.type === "agent.session.turn.failed" || event.type === "agent.session.turn.cancelled") &&
            event.turn.subagent_id === null)) {
        throw new Error(`The session reported ${event.type}.`);
      }
    }
    throw new Error("The stream ended before the turn finished.");
  };

  try {
    await Promise.race([
      waitForSummary(),
      executor.then(({ exitCode }) => {
        throw new Error(`The executor stopped before the turn finished (exit ${exitCode}).`);
      }),
    ]);
    const summary = await sandbox.files.read("/workspace/summary.md", { length: 4097 });
    if (!summary.trim() || Buffer.byteLength(summary) > 4096) {
      throw new Error("Expected a non-empty repair report of at most 4 KiB.");
    }
    await writeFile("summary.md", summary, { flag: "wx" });
  } finally {
    events.controller.abort();
  }
} finally {
  try {
    await sandbox.destroy();
  } finally {
    if (sessionId) await sessions.delete(sessionId, { timeout: 15_000 });
  }
}
