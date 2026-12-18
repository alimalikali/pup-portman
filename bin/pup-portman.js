#!/usr/bin/env node
import { parseArgv } from '../src/cli/parser.js'
import { route } from '../src/cli/router.js'
import { handle } from '../src/errors/index.js'
import { detectPlatform, getAdapter } from '../src/platform/index.js'
import { defaultExec } from '../src/infra/exec.js'
import { ProjectStore } from '../src/infra/store.js'
import { getStorePath } from '../src/infra/fs-paths.js'
import { confirm } from '../src/infra/prompt.js'

// `pup-portman list | head -1` closes the pipe early; without a listener the
// EPIPE becomes an uncaught exception with a stack trace.
process.stdout.on('error', () => {})
process.stderr.on('error', () => {})

async function main() {
  let exitCode = 0
  /** @type {import('../src/cli/router.js').CliContext | { stdout: NodeJS.WriteStream, stderr: NodeJS.WriteStream, env: NodeJS.ProcessEnv }} */
  let ctx = { stdout: process.stdout, stderr: process.stderr, env: process.env }
  try {
    const platform = detectPlatform()
    ctx = {
      stdout: process.stdout,
      stderr: process.stderr,
      stdin: process.stdin,
      env: process.env,
      cwd: process.cwd(),
      exec: defaultExec,
      adapter: getAdapter(platform, defaultExec),
      store: new ProjectStore({ path: getStorePath(process.env) }),
      prompt: confirm,
      platform
    }
    const parsed = parseArgv(process.argv.slice(2))
    exitCode = await route(parsed, ctx)
  } catch (err) {
    const { exitCode: code, message } = handle(err, { debug: Boolean(ctx.env.DEBUG && /pup-portman/i.test(ctx.env.DEBUG)) })
    ctx.stderr.write(message + '\n')
    exitCode = code
  }
  // Set exitCode instead of process.exit(): lets pending stream writes flush.
  process.exitCode = exitCode
}

main()
