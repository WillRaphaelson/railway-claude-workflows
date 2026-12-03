# Claude With Railway

A small release-notes API and the examples used to run Claude Code on a Railway Cloud Agent, test code in a disposable sandbox, and deploy an API with PostgreSQL.

You need a Railway account, the current Railway CLI, Node.js 22 or newer, and a signed-in Claude Code installation for the interactive examples. The Managed Agents example has separate Claude Platform prerequisites described in its README.

```sh
npm ci
npm test
npm run check
```

`npm test` checks the HTTP handlers without a database. To exercise the real database path, point `DATABASE_URL` at a disposable local PostgreSQL database. Run `npm run migrate`, then `npm start`. In a second terminal run `npm run smoke`.

## Railway

Run `railway init --name claude-railway-guide` from this directory to create and link a fresh project. Run `railway status` to verify the target, then `railway config plan` and `railway config apply`. The TypeScript infrastructure definition creates an API service sourced from this public repository and a private PostgreSQL service. If you want your fork to supply the app, change the GitHub owner and repository in `.railway/railway.ts` before applying. Make sure Railway's GitHub integration can see your fork.

After the API is healthy, generate a domain with `railway domain --service api` and run `npm run smoke -- https://YOUR-API-DOMAIN`. The public API serves a seeded release note. It has no public write endpoint.

## Deliberately fail a deployment

Use the disposable project created above. Change the `healthcheck` in `.railway/railway.ts` from `/health` to `/readyz`. The example API serves `/health`. Preview the change with `railway config plan`, then apply it. Use `railway deployment list --service api --limit 3` to identify the new deployment and `railway logs DEPLOYMENT_ID --service api --deployment --lines 30` to inspect that deployment. The server logs unmatched paths.

Restore `/health`, preview and apply the fix, then check that the latest API deployment succeeds and repeat the smoke test. A previously healthy deployment can still serve traffic while a replacement fails its health check, so check the deployment ID as well as the public URL. When you're done, run `railway down --service api` and `railway down --service postgres` in the example project and confirm that both deployments stopped. This preserves the PostgreSQL volume.

## Sandbox notes

The repository's Claude Code skill lives at `.claude/skills/railway-sandbox/SKILL.md`. Open the repository in Claude Code and invoke `/railway-sandbox` for a test or build. The skill is a set of routing instructions. The sandbox's VM boundary, network mode, and credentials available inside it determine what the commands can reach.

Use explicit sandbox IDs for parallel runs. Record the tested commit and copy any files you need before destroying a sandbox. A checkpoint preserves files for later boots, and a fork copies the running sandbox's filesystem. Neither restores a running process. For unpublished changes, use the SDK's sandbox file API to stage the intended content and verify it before running tests.

See [Railway sandbox documentation](https://docs.railway.com/sandboxes) for templates, checkpoints, file transfer, and network modes.

## Claude Managed Agents

The [Managed Agents launcher](managed-agents/) pairs Anthropic's per-session worker protocol with a Railway sandbox. It includes a fixture, a sandbox smoke command, and the poller setup.
