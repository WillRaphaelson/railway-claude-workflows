# Repair a CSV export through an OpenAI self-hosted environment

The application creates an Agents API session and a Railway sandbox, stages a small customer support report, and starts OpenAI's executor inside the VM. The agent reproduces two failing CSV cases, repairs the encoder, and writes a report containing the complete corrected code. The application saves that report locally before destroying the VM and deleting the demo session.

Use Node.js 22 or later, then run `npm ci` in this directory. Set `OPENAI_API_KEY`, `OPENAI_EXECUTOR_API_KEY`, and `RAILWAY_TOKEN` in the process environment, then run `npm start`.

The application key needs the Agents API session scopes and model-inference scope. Create the separate restricted environment key in the same OpenAI organization, project, and user or service-account identity. `RAILWAY_TOKEN` must be a project token scoped to the Railway environment where the sandbox should run.

The application key and Railway token remain outside the sandbox, and only the restricted OpenAI environment key is passed to the executor as `CODEX_API_KEY`. The output `summary.md` must not already exist, because the example saves it with exclusive creation.

The script pins `@openai/codex@0.176.0-alpha.35` for the executor, `openai@7.71.0` for session orchestration, and `railway@3.20.3` for the sandbox lifecycle. Read the [OpenAI self-hosted sandbox guide](https://developers.openai.com/api/docs/guides/agents-api/environments/self-hosted) and [Railway sandbox reference](https://docs.railway.com/sandboxes) before adapting its credentials and cleanup for an application.
