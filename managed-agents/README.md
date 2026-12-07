# Claude Managed Agents on Railway sandboxes

This example implements Anthropic's spawn-script interface with the Railway TypeScript SDK. Anthropic runs the agent loop. The poller claims an item, starts the worker for that item in a Railway sandbox, and saves the requested output before destroying the VM. It prepares one release handoff checklist per session.

## What you need

- Node.js 22 or newer and the dependencies installed with `npm ci` from the repository root.
- A Railway project token for a disposable environment. Set `RAILWAY_TOKEN` on the poller host. The launcher uses the project token to create and destroy sandboxes in that environment.
- An Anthropic Managed Agent and a self-hosted environment in the same Claude Platform workspace. The agent needs the built-in tools to read and write files in its workspace. Generate the environment key in Claude Console. See the [Managed Agents quickstart](https://platform.claude.com/docs/en/managed-agents/quickstart) and [self-hosted environment setup](https://platform.claude.com/docs/en/managed-agents/self-hosted-sandboxes).
- Anthropic's `ant` CLI on the poller host. The example pins 2.17.0 inside the VM and checks the release checksum before running the binary. [Anthropic CLI release](https://github.com/anthropics/anthropic-cli/releases/tag/v2.17.0)

## Check the Railway path

From the repo root, with only the Railway token set, run:

```sh
node managed-agents/spawn.mjs --smoke
```

This exercises sandbox creation, worker installation, file staging, command execution, export, and destruction. Look for a file named `smoke-<sandbox-id>.md` under `managed-agents/output/`. The smoke command writes a fixture summary locally in the VM and makes no Claude API request.

## Claim and run a Managed Agents session

Set `ANTHROPIC_ENVIRONMENT_ID`, `ANTHROPIC_ENVIRONMENT_KEY`, and `RAILWAY_TOKEN` in the shell running the poller. Load their values from your secret store. The launcher passes the work ID, environment ID, session ID, per-item secret, and optional API base URL only to the worker process. The Anthropic environment key, the Claude API key used to create sessions, and the Railway token stay off the worker VM. Anthropic can receive the inputs and results of tool calls. [Anthropic's worker protocol](https://platform.claude.com/docs/en/managed-agents/self-hosted-sandboxes-per-session)

```sh
ant beta:worker poll --on-work ./managed-agents/spawn.mjs
```

In a second shell, authenticate `ant` to Claude Platform using a Claude API credential with permission to create sessions. Set `ANTHROPIC_AGENT_ID` and `ANTHROPIC_ENVIRONMENT_ID` to the agent and environment IDs. Create a session with its first message:

```sh
ant beta:sessions create \
  --beta managed-agents-2026-04-01 \
  --agent "$ANTHROPIC_AGENT_ID" \
  --environment-id "$ANTHROPIC_ENVIRONMENT_ID" \
  --initial-event '{"type":"user.message","content":[{"type":"text","text":"Read /workspace/release-notes.txt and write a release handoff checklist to /workspace/summary.md, covering the customer change, compatibility checks, rollout verification, and questions that still need an owner. Do not invent missing release details."}]}'
```

Check the session events in Claude Platform for a tool call that created `/workspace/summary.md`. The launcher saves that one file as `managed-agents/output/<work-id>.md` after the worker exits successfully. Check that no sandbox for the completed work item is still running. [Session events](https://platform.claude.com/docs/en/managed-agents/events-and-streaming)

## Stop work or diagnose a missing result

If a session stays queued, check that the agent session targets the same environment as the poller and that the poller's environment key belongs to it. If the worker starts but no file is collected, check the session's tool events, the file path, and whether the worker reached its deadline. The launcher exports only a regular file at the expected path, up to 64 KiB, and refuses to overwrite an existing local result.

To stop a running session, send a `user.interrupt` event and wait for the session to become idle. Stopping the poller or launcher separately may terminate the worker before it writes an artifact. The launcher uses a 15-minute execution deadline for the worker and destroys the VM in its cleanup path. If that cleanup fails, it prints the sandbox ID so you can destroy the VM with the Railway CLI. [Manage sessions and interruption](https://platform.claude.com/docs/en/managed-agents/session-operations)

The example targets single-task sessions. If you adapt it for other users, decide how to persist a workspace across messages, retry a claimed work item, secure outbound traffic, and authenticate the source of any staged files.
