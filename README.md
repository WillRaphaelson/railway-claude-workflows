# Claude with Railway

A small release-notes API and the examples used to run Claude Code on a Railway Cloud Agent, build a CSV download in disposable sandboxes, and deploy an API with PostgreSQL.

You need a Railway account, the current Railway CLI, Node.js 22 or newer, and a signed-in Claude Code installation for the interactive examples. The Managed Agents example has separate Claude Platform prerequisites described in its README.

```sh
npm ci
npm test
npm run check
```

`npm test` checks the HTTP handlers without a database. To exercise the real database path, point `DATABASE_URL` at a disposable local PostgreSQL database. Run `npm run migrate`, then `npm start`. In a second terminal run `npm run smoke`.

## Railway

Run `railway init --name claude-railway-guide` from this directory to create and link a fresh project. Run `railway status` to verify the target, then `railway config plan` and `railway config apply`. The TypeScript infrastructure definition creates an API service sourced from this public repository and a private PostgreSQL service. If you want your fork to supply the app, change the GitHub owner and repository in `.railway/railway.ts` before applying. Make sure Railway's GitHub integration can see your fork.

After the API is healthy, generate a domain with `railway domain --service api` and run `npm run smoke -- https://YOUR-API-DOMAIN`. The public API serves a seeded release note as JSON at `/releases` and as a `release-notes.csv` download at `/releases.csv` (UTF-8, RFC 4180 quoting, same 100-row limit). It has no public write endpoint.

## Build the CSV download

The baseline at commit `7f85fffae7be817ec2993987d672dd821434cc6d` returns JSON from `GET /releases`. Ask Claude to add `GET /releases.csv`, preserving the same fields and 100-record limit, returning a download named `release-notes.csv`, and preserving commas, quotes, line breaks, and Unicode. Keep the JSON endpoint working.

Prepare the baseline in a Railway sandbox, save a checkpoint, and fork the prepared filesystem for the implementation. Use another fork for review, apply the candidate patch there, and repeat the download and existing-route checks. Save the patch and sample CSV in the persistent workspace before destroying the temporary VMs. The completed implementation is on the repository's `example/csv-export` branch.

Deploy a reviewed change from a repository you own, then check its actual download as well as its health check. When you're done with the disposable project, run `railway down --service api` and `railway down --service postgres`, then confirm that both deployments stopped. This preserves the PostgreSQL volume.

## Sandbox notes

The repository's Claude Code skill lives at `.claude/skills/railway-sandbox/SKILL.md`. Open the repository in Claude Code and invoke `/railway-sandbox` for the feature work, keeping application commands in the remote VM while Claude stays in its persistent workspace. The sandbox's VM boundary, network mode, and credentials available inside it determine what the commands can reach.

Use explicit sandbox IDs for parallel runs. Record the tested commit and copy any files you need before destroying a sandbox. A checkpoint preserves files for later boots, and a fork copies the running sandbox's filesystem. Neither restores a running process. For unpublished changes, use the SDK's sandbox file API to stage the intended content and verify it before running tests.

See [Railway sandbox documentation](https://docs.railway.com/sandboxes) for templates, checkpoints, file transfer, and network modes.

## Claude Managed Agents

The [Managed Agents launcher](managed-agents/) pairs Anthropic's per-session worker protocol with a Railway sandbox. It includes a release handoff fixture, a sandbox smoke command, and the poller setup.

## OpenAI Agents API

The [self-hosted executor example](codex/) uses a Railway sandbox to reproduce and repair a customer-reported CSV encoding bug, exports the corrected encoder, and cleans up the VM and demo session. Its application and executor credentials remain separate.
