---
name: railway-sandbox
description: Run this repository's dependency installs, test suites, and build experiments in a Railway sandbox. Use for requests to verify a patch or try independent build configurations.
---

Ask which Railway project and environment to target if the user has not identified them. Use a development environment. Use the Railway CLI from the trusted workspace and target each sandbox by ID once there is more than one. Keep Railway and repository credentials in the trusted workspace.

For the public example repository, create a sandbox with a short idle timeout and clone the requested ref. Run `npm ci && npm test` with a command deadline. Use the exact commit provided by the user when one is available. A clone does not include uncommitted edits. Don't report a working-tree change as verified until the code under test has been staged in the sandbox.

For parallel attempts, fork the prepared sandbox and run each attempt in its own VM. Preserve the test output and any requested artifacts before destroying every sandbox created for the task. Report the tested revision, command, result, and any cleanup failure. Use `railway sandbox --help` and subcommand help to confirm flags for the installed CLI.
