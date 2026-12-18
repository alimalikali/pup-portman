import { EXIT_CODES } from '../constants/exit-codes.js'
import { print, printJson } from '../ui/output.js'
import { createColor, shouldUseColor } from '../ui/color.js'
import { expandPorts } from '../core/port.js'
import { terminateProcesses } from '../core/terminate.js'
import { waitForPortRelease } from '../core/port-release.js'
import { PortNotFoundError, InvalidPortError } from '../errors/port-errors.js'
import { PermissionDeniedError } from '../errors/permission-errors.js'
import { PortmanError } from '../errors/base.js'

/**
 * `pup-portman kill <ports...>` or `kill --pid <pids...>`.
 * Accepts `3000`, `3000,5173`, `3000-3010`, or repeated args.
 *
 * @param {import('../types/domain.js').ParsedArgs} parsed
 * @param {import('../cli/router.js').CliContext} ctx
 * @returns {Promise<number>}
 */
export async function kill(parsed, ctx) {
  const json = parsed.flags.json === true
  const noColor = parsed.flags['no-color'] === true
  const force = parsed.flags.force === true
  const dryRun = parsed.flags['dry-run'] === true

  const pidArgs = typeof parsed.flags.pid === 'string' ? parsed.flags.pid : null
  if (pidArgs != null) return killByPid(pidArgs, { parsed, ctx, json, noColor, force, dryRun })

  const ports = expandPorts(parsed.positionals)
  if (ports.length === 0) throw new InvalidPortError(undefined, 'no port given')

  const color = createColor(shouldUseColor({ env: ctx.env, stream: ctx.stdout, disabled: noColor }))
  /** @type {number} */
  let worst = EXIT_CODES.OK
  for (const port of ports) {
    const code = await killOnePort(port, { ctx, json, color, force, dryRun })
    if (code !== EXIT_CODES.OK && (worst === EXIT_CODES.OK || code > worst)) worst = code
  }
  return worst
}

/**
 * @param {number} port
 * @param {{ ctx: import('../cli/router.js').CliContext, json: boolean, color: ReturnType<typeof createColor>, force: boolean, dryRun: boolean }} o
 * @returns {Promise<number>}
 */
async function killOnePort(port, o) {
  const { ctx, json, color, force, dryRun } = o
  const processes = await ctx.adapter.findByPort(port)
  if (processes.length === 0) {
    if (json) {
      printJson(ctx, { port, killed: [], notFound: true })
      return EXIT_CODES.NOT_FOUND
    }
    throw new PortNotFoundError(port)
  }

  const actionable = processes.filter((p) => p.pid != null && p.pid > 0)
  if (actionable.length === 0) {
    if (json) {
      printJson(ctx, {
        port, killed: [], free: false, remaining: processes,
        error: { code: 'ERR_PERMISSION_DENIED', message: `Unable to identify the process listening on port ${port}.` }
      })
      return EXIT_CODES.PERMISSION
    }
    throw new PermissionDeniedError(`identify the process listening on port ${port}`, { port })
  }

  if (dryRun) {
    const plan = actionable.map((p) => ({ pid: p.pid, command: p.command, port, signal: force ? 'SIGKILL' : 'SIGTERM' }))
    if (json) printJson(ctx, { port, dryRun: true, wouldKill: plan })
    else for (const p of plan) print(ctx, `  would kill pid ${p.pid} (${p.command}) on port ${port} with ${p.signal}`)
    return EXIT_CODES.OK
  }

  const results = await terminateProcesses(port, actionable, { platform: ctx.platform, exec: ctx.exec, force })
  const finalState = await waitForPortRelease(port, { adapter: ctx.adapter })
  const failures = results.filter((r) => !r.ok)

  if (json) {
    printJson(ctx, {
      port,
      killed: results.filter((r) => r.ok).map(({ pid, escalated }) => ({ pid, escalated: Boolean(escalated) })),
      failed: failures.map(({ pid, error }) => ({ pid, error: error instanceof Error ? error.message : String(error) })),
      free: finalState.free,
      remaining: finalState.processes
    })
    if (failures.length > 0) return EXIT_CODES.PERMISSION
    return finalState.free ? EXIT_CODES.OK : EXIT_CODES.GENERAL
  }

  for (const r of results) {
    if (r.ok) {
      const tag = r.escalated ? color.yellow(' (escalated to SIGKILL)') : ''
      print(ctx, color.green(`  ✓ killed pid ${r.pid}${tag}`))
    } else {
      const msg = r.error instanceof Error ? r.error.message : String(r.error)
      print(ctx, color.red(`  ✗ pid ${r.pid}: ${msg}`))
    }
  }
  if (failures.length > 0) {
    throw new PortmanError(`Could not kill every process on port ${port}`, {
      code: 'ERR_PERMISSION_DENIED', exitCode: EXIT_CODES.PERMISSION,
      userMessage: `Some processes on port ${port} could not be killed.`,
      details: { port }
    })
  }
  if (!finalState.free) {
    throw new PortmanError(`Port ${port} is still occupied after termination`, {
      code: 'ERR_PORT_STILL_IN_USE', exitCode: EXIT_CODES.GENERAL,
      userMessage: `Signals were sent, but port ${port} is still occupied.`,
      details: { port, remaining: finalState.processes }
    })
  }
  print(ctx, color.green(`  port ${port} is free.`))
  return EXIT_CODES.OK
}

/**
 * `kill --pid 12345` / `kill --pid 12345,12346`: signal PIDs directly.
 * @param {string} pidArgs
 * @param {{ parsed: import('../types/domain.js').ParsedArgs, ctx: import('../cli/router.js').CliContext, json: boolean, noColor: boolean, force: boolean, dryRun: boolean }} o
 * @returns {Promise<number>}
 */
async function killByPid(pidArgs, o) {
  const { ctx, json, noColor, force, dryRun } = o
  const pids = String(pidArgs).split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    if (!/^\d+$/.test(s)) throw new InvalidPortError(s, 'pid must be a positive integer')
    const n = Number(s)
    if (!Number.isSafeInteger(n) || n <= 0) throw new InvalidPortError(s, 'pid must be a positive integer')
    return n
  })
  const color = createColor(shouldUseColor({ env: ctx.env, stream: ctx.stdout, disabled: noColor }))

  if (dryRun) {
    if (json) printJson(ctx, { dryRun: true, wouldKill: pids.map((pid) => ({ pid, signal: force ? 'SIGKILL' : 'SIGTERM' })) })
    else for (const pid of pids) print(ctx, `  would kill pid ${pid} with ${force ? 'SIGKILL' : 'SIGTERM'}`)
    return EXIT_CODES.OK
  }

  const results = await terminateProcesses(0, pids.map((pid) => ({ pid, command: '', port: 0, protocol: 'tcp', family: 'ipv4' })), {
    platform: ctx.platform, exec: ctx.exec, force
  })
  const failures = results.filter((r) => !r.ok)
  if (json) {
    printJson(ctx, {
      killed: results.filter((r) => r.ok).map(({ pid, escalated }) => ({ pid, escalated: Boolean(escalated) })),
      failed: failures.map(({ pid, error }) => ({ pid, error: error instanceof Error ? error.message : String(error) }))
    })
  } else {
    for (const r of results) {
      if (r.ok) print(ctx, color.green(`  ✓ killed pid ${r.pid}${r.escalated ? color.yellow(' (escalated to SIGKILL)') : ''}`))
      else print(ctx, color.red(`  ✗ pid ${r.pid}: ${r.error instanceof Error ? r.error.message : String(r.error)}`))
    }
  }
  return failures.length > 0 ? EXIT_CODES.PERMISSION : EXIT_CODES.OK
}
