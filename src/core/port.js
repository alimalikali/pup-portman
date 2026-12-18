import { InvalidPortError } from '../errors/port-errors.js'
import { PORT_MIN, PORT_MAX, PRIVILEGED_PORT_MAX } from '../constants/defaults.js'

/**
 * Expand port specs: "3000", "3000,5173", "3000-3010", or repeated args.
 * Deduplicated, order preserved. A range wider than `maxRange` is rejected.
 * @param {string[]} specs
 * @param {{ maxRange?: number }} [opts]
 * @returns {number[]}
 */
export function expandPorts(specs, opts = {}) {
  const maxRange = opts.maxRange ?? 1000
  /** @type {number[]} */
  const out = []
  const seen = new Set()
  const push = (/** @type {number} */ n) => {
    if (!seen.has(n)) { seen.add(n); out.push(n) }
  }
  for (const spec of specs) {
    for (const part of String(spec).split(',')) {
      const s = part.trim()
      if (s.length === 0) continue
      const range = /^(\d+)-(\d+)$/.exec(s)
      if (range) {
        const lo = validatePort(Number.parseInt(range[1], 10), s)
        const hi = validatePort(Number.parseInt(range[2], 10), s)
        if (hi < lo) throw new InvalidPortError(s, 'range start must be <= end')
        if (hi - lo + 1 > maxRange) throw new InvalidPortError(s, `range wider than ${maxRange}`)
        for (let n = lo; n <= hi; n++) push(n)
        continue
      }
      push(parsePort(s))
    }
  }
  return out
}

/**
 * Strictly parse a port from a string. Rejects signs, decimals, non-digits.
 * @param {unknown} value
 * @returns {number}
 */
export function parsePort(value) {
  if (typeof value === 'number' && Number.isInteger(value)) {
    return validatePort(value, value)
  }
  if (typeof value !== 'string') {
    throw new InvalidPortError(value, 'must be a number or string')
  }
  const trimmed = value.trim()
  if (!/^[0-9]+$/.test(trimmed)) {
    throw new InvalidPortError(value, 'must contain only digits')
  }
  const n = Number.parseInt(trimmed, 10)
  return validatePort(n, value)
}

/**
 * Validate that a number is a legal port. Returns it on success.
 * @param {number} n
 * @param {unknown} originalValue used for the error message
 * @returns {number}
 */
export function validatePort(n, originalValue = n) {
  if (!Number.isInteger(n)) throw new InvalidPortError(originalValue, 'must be an integer')
  if (n < PORT_MIN || n > PORT_MAX) {
    throw new InvalidPortError(originalValue, `out of range ${PORT_MIN}-${PORT_MAX}`)
  }
  return n
}

/**
 * @param {number} port
 * @returns {boolean}
 */
export function isPrivileged(port) {
  return Number.isInteger(port) && port > 0 && port <= PRIVILEGED_PORT_MAX
}
