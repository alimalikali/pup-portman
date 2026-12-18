/**
 * Helpers shared by the platform parsers.
 */

/**
 * Extract the local port from an address like "0.0.0.0:3000", "[::]:3000",
 * "*:3000" or "127.0.0.53%lo:53". Port is the text after the last colon.
 * @param {string} addr
 * @returns {number | null}
 */
export function extractPortFromAddress(addr) {
  if (!addr) return null
  const idx = addr.lastIndexOf(':')
  if (idx === -1) return null
  const port = Number.parseInt(addr.slice(idx + 1), 10)
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null
}

/**
 * Collapse duplicate (pid, port, protocol) entries that differ only by family
 * into a single entry with family='both'.
 * @param {import('../../types/domain.js').ProcessInfo[]} entries
 * @returns {import('../../types/domain.js').ProcessInfo[]}
 */
export function mergeFamilies(entries) {
  const map = new Map()
  for (const e of entries) {
    const key = `${e.pid}|${e.port}|${e.protocol}`
    const existing = map.get(key)
    if (!existing) {
      map.set(key, { ...e })
      continue
    }
    if (existing.family !== e.family) existing.family = 'both'
  }
  return Array.from(map.values())
}
