import { color as defaultColor } from './color.js'
import { renderTable } from './table.js'
import { box } from './box.js'
import { sanitizeText, truncate, visibleWidth } from '../utils/string.js'

/**
 * @typedef {import('../types/domain.js').ProcessInfo} ProcessInfo
 * @typedef {import('../types/domain.js').ProjectEntry} ProjectEntry
 */

/**
 * Render a single process detail card (used by the inspect command).
 * Process names and users are attacker-controlled, so they are sanitized.
 * @param {ProcessInfo} p
 * @param {{ color?: typeof defaultColor, savedName?: string, ascii?: boolean }} [opts]
 */
export function formatProcessBlock(p, opts = {}) {
  const c = opts.color ?? defaultColor
  const unknown = p.pid == null
  const status = unknown
    ? c.yellow('● occupied') + c.dim(' · owner hidden')
    : c.green('● listening')
  const saved = opts.savedName ? c.cyan(sanitizeText(opts.savedName)) : ''

  const kv = [
    ['process', sanitizeText(p.command)],
    ['pid', unknown ? c.yellow('unavailable (try elevated privileges)') : String(p.pid)],
    ['user', p.user ? sanitizeText(p.user) : c.dim('—')],
    ['proto', `${p.protocol} · ${p.family}`],
    ...(p.cmdline ? [['cmd', truncate(sanitizeText(p.cmdline), 60)]] : [])
  ]
  const labelWidth = Math.max(...kv.map(([k]) => k.length))

  const right = saved ? `  ${c.dim('name')} ${saved}` : ''
  const lines = [
    `${status}${right}`,
    '',
    ...kv.map(([k, v]) => `${c.dim(k.padEnd(labelWidth))}  ${v}`)
  ]
  return box(lines, { title: c.bold(`PORT ${p.port}`), ascii: opts.ascii })
}

/**
 * Render the `list` table, sorted by port, inside a frame.
 * @param {ProcessInfo[]} occupied
 * @param {ProjectEntry[]} saved
 * @param {{ color?: typeof defaultColor, maxCommandWidth?: number, ascii?: boolean }} [opts]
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
    rows.push([
      unknown ? c.yellow('●') : c.green('●'),
      c.bold(String(p.port)),
      unknown ? c.yellow('unknown') : truncate(sanitizeText(p.command), maxCmd),
      unknown ? c.yellow('?') : String(p.pid),
      p.user ? c.dim(sanitizeText(p.user)) : c.dim(''),
      savedEntry ? c.cyan(sanitizeText(savedEntry.name)) : c.dim('')
    ])
  }
  for (const e of saved.filter((x) => !occupiedPorts.has(x.port)).sort((a, b) => a.port - b.port)) {
    rows.push([c.blue('○'), String(e.port), c.dim('— free —'), c.dim(''), c.dim(''), c.cyan(sanitizeText(e.name))])
  }

  if (rows.length === 0) {
    return box([c.dim('no listening ports detected'), c.dim('run a server, then `pup-portman list` again')], {
      title: c.bold('PORTS'), ascii: opts.ascii
    })
  }

  const table = renderTable(['', 'PORT', 'PROCESS', 'PID', 'USER', 'NAME'], rows, {
    headerTransform: (h) => c.dim(h)
  })
  const legend = `${c.green('●')} ${c.dim('owned')}   ${c.yellow('●')} ${c.dim('pid hidden')}   ${c.blue('○')} ${c.dim('saved, free')}`
  const count = c.dim(`${occupied.length} listening · ${saved.length} saved`)
  const sep = c.dim('─'.repeat(Math.max(visibleWidth(count) + 10, 30)))
  return box([...table.split('\n'), sep, `${legend}    ${count}`], {
    title: c.bold('PORTS'), ascii: opts.ascii
  })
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
