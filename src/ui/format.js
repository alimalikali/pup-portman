import { color as defaultColor } from './color.js'
import { renderTable } from './table.js'
import { sanitizeText, truncate } from '../utils/string.js'

/**
 * @typedef {import('../types/domain.js').ProcessInfo} ProcessInfo
 * @typedef {import('../types/domain.js').ProjectEntry} ProjectEntry
 */

/**
 * Render a single process detail block (used by the inspect command).
 * Process names and users are attacker-controlled, so they are sanitized.
 * @param {ProcessInfo} p
 * @param {{ color?: typeof defaultColor, savedName?: string }} [opts]
 */
export function formatProcessBlock(p, opts = {}) {
  const c = opts.color ?? defaultColor
  const label = opts.savedName ? ` ${c.cyan(`(${sanitizeText(opts.savedName)})`)}` : ''
  const lines = [
    `  ${c.yellow('●')} port ${c.bold(String(p.port))}${label}`,
    `    process   ${sanitizeText(p.command)}`,
    `    pid       ${p.pid ?? c.yellow('unavailable (try elevated privileges)')}`,
    `    protocol  ${p.protocol}/${p.family}`
  ]
  if (p.user) lines.push(`    user      ${sanitizeText(p.user)}`)
  if (p.cmdline) lines.push(`    cmd       ${sanitizeText(p.cmdline)}`)
  return lines.join('\n')
}

/**
 * Render the `list` table, sorted by port.
 * @param {ProcessInfo[]} occupied
 * @param {ProjectEntry[]} saved
 * @param {{ color?: typeof defaultColor, maxCommandWidth?: number }} [opts]
 * @returns {string}
 */
export function formatList(occupied, saved, opts = {}) {
  const c = opts.color ?? defaultColor
  const maxCmd = opts.maxCommandWidth ?? 24
  const occupiedPorts = new Set(occupied.map((p) => p.port))
  const sorted = [...occupied].sort((a, b) => a.port - b.port || String(a.pid).localeCompare(String(b.pid)))

  const rows = []
  for (const p of sorted) {
    const savedEntry = saved.find((e) => e.port === p.port)
    const unknown = p.pid == null
    const label = savedEntry ? c.cyan(sanitizeText(savedEntry.name)) : c.dim('—')
    rows.push([
      unknown ? c.yellow('●') : c.green('●'),
      c.bold(String(p.port)),
      unknown ? c.yellow('unknown') : truncate(sanitizeText(p.command), maxCmd),
      unknown ? c.yellow('?') : String(p.pid),
      p.user ? c.dim(sanitizeText(p.user)) : '',
      label
    ])
  }
  const freeSaved = saved.filter((e) => !occupiedPorts.has(e.port)).sort((a, b) => a.port - b.port)
  for (const e of freeSaved) {
    rows.push([
      c.blue('○'),
      String(e.port),
      c.dim('— free —'),
      '',
      '',
      c.cyan(sanitizeText(e.name))
    ])
  }

  if (rows.length === 0) {
    return c.dim('  no listening ports detected') + '\n' + c.dim('  (run a server, then `pup-portman list` again)')
  }

  const table = renderTable(
    ['', 'PORT', 'PROCESS', 'PID', 'USER', 'NAME'],
    rows,
    { headerTransform: (h) => c.dim(h) }
  )
  const legend = c.dim('  ● listening (green = owned, yellow = pid hidden)   ○ saved, free')
  const count = c.dim(`  ${occupied.length} listening, ${saved.length} saved`)
  return table.split('\n').map((l) => '  ' + l).join('\n') + '\n' + legend + '\n' + count
}

/**
 * Render the `projects` table.
 * @param {ProjectEntry[]} entries
 * @param {{ color?: typeof defaultColor }} [opts]
 */
export function formatProjects(entries, opts = {}) {
  const c = opts.color ?? defaultColor
  if (entries.length === 0) {
    return c.dim('  no saved projects yet — use `pup-portman save <port> <name>` to add one')
  }
  const rows = [...entries]
    .sort((a, b) => a.port - b.port)
    .map((e) => [String(e.port), c.cyan(sanitizeText(e.name)), c.dim(formatRelativeTime(e.savedAt))])
  return renderTable(['PORT', 'NAME', 'SAVED'], rows, { headerTransform: (h) => c.dim(h) })
    .split('\n')
    .map((l) => '  ' + l)
    .join('\n')
}

/**
 * @param {string} iso
 * @returns {string}
 */
export function formatRelativeTime(iso) {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return iso
  const ms = Date.now() - t
  if (ms < 0) return 'just now'
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}
