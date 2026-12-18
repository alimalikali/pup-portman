import { readdir, readlink, readFile } from 'node:fs/promises'

/**
 * Kernel-backed PID verification (Linux only). Tool output (ss, netstat, ps) is
 * untrusted text: a process can choose its own name, so a PID parsed out of the
 * same field as a name must be checked against the kernel before it is signalled.
 *
 * Two facts the kernel owns:
 *  - socket ownership: /proc/<pid>/fd/* -> socket:[<inode>]
 *  - process identity: /proc/<pid>/stat field 22 (starttime in clock ticks)
 */

/**
 * Does `pid` hold a socket with this inode? Returns null when it cannot be
 * determined (permission denied, process gone, no /proc) so callers keep the
 * entry rather than dropping a real listener.
 *
 * @param {number} pid
 * @param {number} inode
 * @returns {Promise<boolean | null>}
 */
export async function pidHoldsSocket(pid, inode) {
  if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(inode) || inode <= 0) return null
  let fds
  try {
    fds = await readdir(`/proc/${pid}/fd`)
  } catch (_) {
    return null
  }
  const target = `socket:[${inode}]`
  for (const fd of fds) {
    try {
      if (await readlink(`/proc/${pid}/fd/${fd}`) === target) return true
    } catch (_) { /* fd closed between readdir and readlink */ }
  }
  return false
}

/**
 * Identity token for a process: its kernel start time, so a recycled PID can be
 * told apart from the original. Returns null where unavailable (Windows, gone).
 *
 * @param {number} pid
 * @param {string} [platform] 'linux' | 'mac' | 'win'
 * @returns {Promise<string | null>}
 */
export async function processStartTime(pid, platform = 'linux') {
  if (platform === 'linux') {
    try {
      const stat = await readFile(`/proc/${pid}/stat`, 'utf8')
      // Field 22 (1-based) counting from pid; command may contain spaces/parens,
      // so slice after the last ')' first.
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
      return fields[19] ?? null // starttime is field 22 overall = index 19 here
    } catch (_) {
      return null
    }
  }
  return null
}
