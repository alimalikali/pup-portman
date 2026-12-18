import { EXIT_CODES } from '../constants/exit-codes.js'
import { print, printJson } from '../ui/output.js'
import { formatProcessBlock } from '../ui/format.js'
import { createColor, shouldUseColor } from '../ui/color.js'
import { expandPorts } from '../core/port.js'
import { terminateProcesses } from '../core/terminate.js'
import { waitForPortRelease } from '../core/port-release.js'
import { PortNotFoundError, InvalidPortError } from '../errors/port-errors.js'
import { PermissionDeniedError } from '../errors/permission-errors.js'
import { PortmanError } from '../errors/base.js'
import { isTTY } from '../utils/env.js'

/**
 * `pup-portman <ports...>` — show what's on each port and prompt once to kill all.
 * Accepts `3000`, `3000,5173`, `3000-3010`.
 *
 * @param {import('../types/domain.js').ParsedArgs} parsed
 * @param {import('../cli/router.js').CliContext} ctx
 * @returns {Promise<number>}
 */
export async function inspect(parsed, ctx) {
  const json = parsed.flags.json === true
  const noColor = parsed.flags['no-color'] === true
  const assumeYes = parsed.flags.yes === true
  const force = parsed.flags.force === true
  const dryRun = parsed.flags['dry-run'] === true

  const ports = expandPorts(parsed.positionals)
  if (ports.length === 0) throw new InvalidPortError(undefined, 'no port given')

  /** @type {{ port: number, processes: import('../types/domain.js').ProcessInfo[] }[]} */
  const found = []
  /** @type {number[]} */
  const empty = []
  for (const port of ports) {
    const processes = await ctx.adapter.findByPort(port)
    if (processes.length === 0) empty.push(port)
    else found.push({ port, processes })
  }

  if (found.length === 0) {
    if (json) {
      printJson(ctx, { ports, occupied: false, processes: [] })
      return EXIT_CODES.NOT_FOUND
    }
    throw new PortNotFoundError(ports[0])
  }

  if (json) {
    // JSON mode: read-only. Killing requires the `kill` verb.
    printJson(ctx, { occupied: true, ports: found.map((f) => ({ port: f.port, processes: f.processes })), empty })
    return EXIT_CODES.OK
  }

  const color = createColor(shouldUseColor({ env: ctx.env, stream: ctx.stdout, disabled: noColor }))
  const saved = await ctx.store.list().catch(() => [])
  for (const { processes } of found) {
    for (const p of processes) {
      const savedName = saved.find((e) => e.port === p.port)?.name
      print(ctx, formatProcessBlock(p, { color, savedName }))
    }
  }
  if (empty.length > 0) print(ctx, color.dim(`  no listener on port${empty.length > 1 ? 's' : ''} ${empty.join(', ')}`))
  print(ctx, '')

  const actionable = found.flatMap((f) => f.processes).filter((p) => p.pid != null && p.pid > 0)
  if (actionable.length === 0) {
    throw new PermissionDeniedError(`identify the process listening on port ${ports[0]}`, { port: ports[0] })
  }

  if (dryRun) {
    for (const p of actionable) print(ctx, `  would kill pid ${p.pid} (${p.command}) with ${force ? 'SIGKILL' : 'SIGTERM'}`)
    return EXIT_CODES.OK
  }

  if (!assumeYes && !isTTY(ctx.stdin)) {
    print(ctx, color.dim('  stdin is not a TTY: re-run with --yes to kill, or --json to inspect.'))
    print(ctx, color.dim('  aborted — nothing killed.'))
    return EXIT_CODES.OK
  }

  const target = actionable.length === 1 ? `pid ${actionable[0].pid}` : `${actionable.length} processes`
  const portLabel = ports.length === 1 ? `port ${ports[0]}` : `ports ${ports.join(', ')}`
  const proceed = await ctx.prompt(`kill ${target} on ${portLabel}?`, {
    default: false,
    assumeYes,
    input: ctx.stdin,
    output: ctx.stdout
  })

  if (!proceed) {
    print(ctx, color.dim('  aborted — nothing killed.'))
    return EXIT_CODES.OK
  }

  const results = await terminateProcesses(ports[0], actionable, { platform: ctx.platform, exec: ctx.exec, force })
  for (const r of results) {
    if (r.ok) print(ctx, color.green(`  ✓ killed pid ${r.pid}${r.escalated ? color.yellow(' (escalated to SIGKILL)') : ''}`))
    else print(ctx, color.red(`  ✗ pid ${r.pid}: ${r.error instanceof Error ? r.error.message : String(r.error)}`))
  }
  const failures = results.filter((r) => !r.ok)
  for (const port of found.map((f) => f.port)) {
    const finalState = await waitForPortRelease(port, { adapter: ctx.adapter })
    if (finalState.free) print(ctx, color.green(`  port ${port} is free.`))
    else if (failures.length === 0) {
      throw new PortmanError(`Port ${port} is still occupied after termination`, {
        code: 'ERR_PORT_STILL_IN_USE', exitCode: EXIT_CODES.GENERAL,
        userMessage: `Signals were sent, but port ${port} is still occupied.`,
        details: { port, remaining: finalState.processes }
      })
    }
  }
  return failures.length > 0 ? EXIT_CODES.PERMISSION : EXIT_CODES.OK
}
