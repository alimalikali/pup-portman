import { readFile } from 'node:fs/promises'
import { parseSs } from './parsers/ss.js'
import { pidHoldsSocket } from './kernel.js'

/**
 * Build a Linux PlatformAdapter backed by `ss` (iproute2). When ss reports an
 * empty Process column (lack of permission), best-effort fills the command name
 * by reading /proc/<pid>/comm — which works for our own processes.
 *
 * Every parsed PID is verified against the socket inode via /proc/<pid>/fd
 * before it leaves this adapter: ss's pid text is attacker-influenceable.
 *
 * @param {import('../types/platform.js').ExecFn} exec
 * @returns {import('./contract.js').PlatformAdapter}
 */
export function createLinuxAdapter(exec) {
  return {
    name: 'linux',
    async findByPort(port) {
      const { stdout } = await exec('ss', ['-tlnpeH', `sport = :${port}`], { allowExitCodes: [0, 1] })
      const parsed = parseSs(stdout, { port })
      return enrichFromProc(await verifyOwnership(parsed))
    },
    async listAll() {
      const { stdout } = await exec('ss', ['-tlnpe'], { allowExitCodes: [0, 1] })
      const parsed = parseSs(stdout)
      return enrichFromProc(await verifyOwnership(parsed))
    }
  }
}

/**
 * Drop entries whose PID the kernel says does not hold the socket. Unverifiable
 * entries (no inode, no /proc access) are kept; a verified mismatch is dropped.
 * @param {import('../types/domain.js').ProcessInfo[]} entries
 */
async function verifyOwnership(entries) {
  return Promise.all(entries.map(async (e) => {
    if (e.pid == null || e.inode == null) return e
    const holds = await pidHoldsSocket(e.pid, e.inode)
    return holds === false ? null : e
  })).then((xs) => /** @type {import('../types/domain.js').ProcessInfo[]} */ (xs.filter(Boolean)))
}

/**
 * If a row has pid > 0 but no command (or 'unknown'), try /proc/<pid>/comm.
 * Also attach the full command line and owning user when readable.
 * @param {import('../types/domain.js').ProcessInfo[]} entries
 */
async function enrichFromProc(entries) {
  await Promise.all(entries.map(async (e) => {
    if (e.pid == null || e.pid <= 0) return
    if (!e.command || e.command === 'unknown') {
      try {
        const comm = (await readFile(`/proc/${e.pid}/comm`, 'utf8')).trim()
        if (comm.length > 0) e.command = comm
      } catch (_) { /* ignore — process may have exited */ }
    }
    try {
      const raw = await readFile(`/proc/${e.pid}/cmdline`, 'utf8')
      const cmdline = raw.split('\0').filter(Boolean).join(' ')
      if (cmdline.length > 0) e.cmdline = cmdline
    } catch (_) { /* ignore */ }
    if (!e.user) {
      try {
        const status = await readFile(`/proc/${e.pid}/status`, 'utf8')
        const uid = /^Uid:\s+(\d+)/m.exec(status)?.[1]
        if (uid) e.user = (await users()).get(Number(uid)) ?? uid
      } catch (_) { /* ignore */ }
    }
  }))
  return entries
}

/**
 * uid -> username from /etc/passwd, read once per process.
 * @returns {Promise<Map<number, string>>}
 */
/** @type {Map<number, string> | null} */
let usersCache = null
async function users() {
  if (usersCache) return usersCache
  const map = new Map()
  try {
    const passwd = await readFile('/etc/passwd', 'utf8')
    for (const line of passwd.split('\n')) {
      const [name, , uid] = line.split(':')
      if (name && uid) map.set(Number(uid), name)
    }
  } catch (_) { /* no passwd: fall back to numeric uid */ }
  usersCache = map
  return map
}
