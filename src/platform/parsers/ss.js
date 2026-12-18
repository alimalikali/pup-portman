import { extractPortFromAddress, mergeFamilies } from './shared.js'

/**
 * Parse `ss -tlnpeH` / `ss -tlnpe` (Linux) output.
 * Pure function — no I/O, no throws.
 *
 * Sample lines:
 *   State  Recv-Q Send-Q Local Address:Port  Peer Address:PortProcess
 *   LISTEN 0      511          0.0.0.0:8080       0.0.0.0:*    users:(("MainThread",pid=4206,fd=26))
 *   LISTEN 0      511                *:3000             *:*    users:(("node",pid=4727,fd=25),("node",pid=4728,fd=27))
 *   LISTEN 0      4096       127.0.0.1:631        0.0.0.0:*
 *
 * With `-e` each line also carries `ino:<inode>`. The inode is the only
 * trustworthy link to a PID: names are attacker-controlled text, so a name
 * containing `",pid=1,fd=0)` can inject a bogus pid pair. Entries carry
 * `inode` so the adapter can verify every pid against /proc before use.
 *
 * Process column may be empty when the user lacks permission to inspect the socket owner.
 *
 * @param {string} stdout
 * @param {{ port?: number }} [opts]
 * @returns {import('../../types/domain.js').ProcessInfo[]}
 */
export function parseSs(stdout, opts = {}) {
  if (typeof stdout !== 'string' || stdout.length === 0) return []
  /** @type {import('../../types/domain.js').ProcessInfo[]} */
  const out = []

  const lines = stdout.split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim()
    if (line.length === 0) continue
    if (/^State\s/i.test(line)) continue
    if (!/^LISTEN\b/i.test(line)) continue

    // Columns: State Recv-Q Send-Q Local-Addr:Port Peer-Addr:Port [Process] [extended]
    const cols = line.split(/\s+/)
    if (cols.length < 5) continue

    const localAddr = cols[3]
    const port = extractPortFromAddress(localAddr)
    if (port == null) continue
    if (opts.port != null && port !== opts.port) continue

    const family = inferFamilyFromAddress(localAddr)
    const rest = cols.slice(5).join(' ')
    const inoMatch = /\bino:(\d+)/.exec(rest)
    const inode = inoMatch ? Number.parseInt(inoMatch[1], 10) : null

    const procs = parseProcessField(rest)
    if (procs.length === 0) {
      // No process info available (likely lacking permission). Still surface the port
      // so the user knows it's occupied.
      out.push({
        pid: null,
        command: 'unknown',
        port,
        protocol: 'tcp',
        family,
        inode
      })
      continue
    }
    for (const { pid, command } of procs) {
      out.push({
        pid,
        command,
        port,
        protocol: 'tcp',
        family,
        inode
      })
    }
  }
  return mergeFamilies(out)
}

/**
 * @param {string} addr
 * @returns {'ipv4'|'ipv6'|'both'}
 */
function inferFamilyFromAddress(addr) {
  if (addr.startsWith('[') || /:[0-9a-f]+:/i.test(addr.slice(0, addr.lastIndexOf(':')))) return 'ipv6'
  if (addr.startsWith('*:')) return 'both'
  return 'ipv4'
}

/**
 * Parse `users:(("name",pid=N,fd=N),("name2",pid=M,fd=K))`.
 * Names are untrusted: this extracts every pid=N pair and its preceding name,
 * duplicates included; the adapter verifies each pid against the socket inode.
 * @param {string} field
 * @returns {{ pid: number, command: string }[]}
 */
function parseProcessField(field) {
  if (!field) return []
  const result = []
  // Walk all pid=N,fd=M pairs; name = nearest preceding quoted string.
  const pairRe = /pid=(\d+),fd=\d+/g
  let m
  while ((m = pairRe.exec(field)) !== null) {
    const pid = Number.parseInt(m[1], 10)
    if (!Number.isInteger(pid) || pid <= 0) continue
    const before = field.slice(0, m.index)
    const nameMatch = /"([^"]*)"$/.exec(before.replace(/,?\s*$/, ''))
    result.push({ pid, command: nameMatch ? nameMatch[1] : 'unknown' })
  }
  return result
}
