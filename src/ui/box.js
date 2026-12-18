import { visibleWidth, padRight } from '../utils/string.js'

/**
 * Rounded-border card. Falls back to plain ASCII on request (e.g. --no-unicode).
 *
 *   ╭─ title ─────────────╮
 *   │ content            │
 *   ╰────────────────────╯
 *
 * @param {string[]} lines  already-formatted (may contain ANSI) content lines
 * @param {object} [opts]
 * @param {string} [opts.title]
 * @param {boolean} [opts.ascii]   use +--| instead of box-drawing
 * @param {number} [opts.minWidth]
 * @returns {string}
 */
export function box(lines, opts = {}) {
  const ascii = Boolean(opts.ascii)
  const [tl, tr, bl, br, h, v] = ascii
    ? ['+', '+', '+', '+', '-', '|']
    : ['╭', '╮', '╰', '╯', '─', '│']
  const title = opts.title ? ` ${opts.title} ` : ''
  const contentWidth = Math.max(
    opts.minWidth ?? 0,
    ...lines.map((l) => visibleWidth(l)),
    visibleWidth(title)
  )
  const top = title
    ? `${tl}${h}${title}${h.repeat(Math.max(0, contentWidth - visibleWidth(title) + 1))}${tr}`
    : `${tl}${h.repeat(contentWidth + 2)}${tr}`
  const body = lines.map((l) => `${v} ${padRight(l, contentWidth)} ${v}`)
  const bottom = `${bl}${h.repeat(contentWidth + 2)}${br}`
  return [top, ...body, bottom].join('\n')
}
