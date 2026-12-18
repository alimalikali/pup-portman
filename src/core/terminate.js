import { killProcess } from './process-killer.js'

/**
 * Kill every process on a port, isolating failures per process: one
 * permission error no longer aborts the rest. Duplicate PIDs (a process
 * listening on TCP and UDP) are signalled once.
 *
 * @param {number} port
 * @param {import('../types/domain.js').ProcessInfo[]} processes
 * @param {object} opts
 * @param {string} opts.platform
 * @param {import('../types/platform.js').ExecFn} opts.exec
 * @param {boolean} [opts.force]
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<{ pid: number, ok: boolean, escalated?: boolean, error?: unknown }[]>}
 */
export async function terminateProcesses(port, processes, opts) {
  const unique = [...new Map(processes.filter((p) => p.pid != null && p.pid > 0).map((p) => [p.pid, p])).values()]
  /** @type {{ pid: number, ok: boolean, escalated?: boolean, error?: unknown }[]} */
  const results = []
  for (const p of unique) {
    const pid = /** @type {number} */ (p.pid)
    try {
      const r = await killProcess(pid, { platform: opts.platform, exec: opts.exec, force: opts.force, signal: opts.signal })
      results.push({ pid, ok: true, escalated: r.escalated })
    } catch (error) {
      results.push({ pid, ok: false, error })
    }
  }
  return results
}
