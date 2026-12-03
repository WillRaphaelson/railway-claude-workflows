#!/usr/bin/env node
import { readFile, mkdir, open } from "node:fs/promises";
import { Sandbox } from "railway";

const smoke = process.argv[2] === "--smoke";
const outputLimit = 64 * 1024;
const outputDirectory = new URL("./output/", import.meta.url);
const workspace = "/workspace";
const outputPath = "/workspace/summary.md";
const abort = new AbortController();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => abort.abort(new Error("Sandbox worker interrupted")));
}

function getId(name) {
  const value = process.env[name];
  if (!value || !/^[a-zA-Z0-9_-]+$/.test(value)) {
    throw new Error(`Missing or invalid ${name}`);
  }
  return value;
}

async function readWork() {
  if (smoke) return { id: "smoke", env: {} };

  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error("Work item exceeded 1 MiB");
    chunks.push(chunk);
  }

  let item;
  try {
    item = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("The claimed work item is invalid JSON");
  }
  const secret = item?.secret;
  if (typeof secret !== "string" || secret.length === 0) {
    throw new Error("The claimed work item has no session secret");
  }

  const id = getId("ANTHROPIC_WORK_ID");
  const env = {
    ANTHROPIC_ENVIRONMENT_ID: getId("ANTHROPIC_ENVIRONMENT_ID"),
    ANTHROPIC_SESSION_ID: getId("ANTHROPIC_SESSION_ID"),
    ANTHROPIC_WORK_ID: id,
    ANTHROPIC_WORK_SECRET: secret,
  };
  if (process.env.ANTHROPIC_BASE_URL) {
    env.ANTHROPIC_BASE_URL = process.env.ANTHROPIC_BASE_URL;
  }
  return { id, env };
}

async function run(sandbox, command, options = {}) {
  const result = await sandbox.exec(command, {
    ephemeral: true,
    maxOutputBytes: 4096,
    signal: abort.signal,
    timeoutSec: 90,
    ...options,
  });
  if (result.exitCode !== 0 || result.timedOut) {
    throw new Error(`Sandbox ${sandbox.id} command failed: ${result.timedOut ? "timeout" : result.exitCode}`);
  }
}

const installWorker = `set -eu
version=2.15.0
case "$(uname -m)" in
  x86_64) arch=amd64 ;;
  aarch64|arm64) arch=arm64 ;;
  *) exit 1 ;;
esac
archive="$(printf 'ant_%s_linux_%s.tar.gz' "$version" "$arch")"
checksums="$(printf 'ant_%s_checksums.txt' "$version")"
base="https://github.com/anthropics/anthropic-cli/releases/download/v$version"
mkdir -p /tmp/ant-bin
cd /tmp/ant-bin
curl -fsSLO "$base/$archive"
curl -fsSLO "$base/$checksums"
awk -v name="$archive" '$2 == name || $2 == "*" name' "$checksums" | sha256sum -c -
tar -xzf "$archive" ant
./ant --version`;

async function main() {
  const work = await readWork();
  abort.signal.throwIfAborted();
  const sandbox = await Sandbox.create({
    idleTimeoutMinutes: 5,
    networkIsolation: "ISOLATED",
  });

  try {
    console.info(`Started Railway sandbox ${sandbox.id} for ${work.id}`);
    await run(sandbox, installWorker);
    const input = await readFile(new URL("./release-notes.txt", import.meta.url));
    await sandbox.files.write(`${workspace}/release-notes.txt`, input);

    if (smoke) {
      await run(sandbox, [
        'printf "Worker fixture on %s\\n" "$(hostname)" > summary.md',
        'cat release-notes.txt >> summary.md',
      ].join(" && "), { cwd: workspace });
    } else {
      await run(sandbox, "/tmp/ant-bin/ant beta:worker run --workdir /workspace", {
        cwd: workspace,
        env: work.env,
        timeoutSec: 900,
      });
    }

    await run(sandbox, "test -f /workspace/summary.md && test ! -L /workspace/summary.md");
    const output = await sandbox.files.read(outputPath, {
      format: "bytes",
      length: outputLimit + 1,
    });
    if (output.length > outputLimit) throw new Error("summary.md exceeded 64 KiB");

    await mkdir(outputDirectory, { recursive: true, mode: 0o700 });
    const fileName = smoke ? `smoke-${sandbox.id}` : work.id;
    const file = await open(new URL(`${fileName}.md`, outputDirectory), "wx", 0o600);
    try {
      await file.writeFile(output);
    } finally {
      await file.close();
    }
    console.info(`Saved summary.md for ${work.id}`);
  } finally {
    try {
      await sandbox.destroy();
      console.info(`Destroyed Railway sandbox ${sandbox.id}`);
    } catch {
      throw new Error(`Could not destroy Railway sandbox ${sandbox.id}; destroy it in the target environment`);
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
