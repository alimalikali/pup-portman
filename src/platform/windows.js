import { parseNetstat } from './parsers/netstat.js'
import { parseTasklistAll } from './parsers/tasklist.js'

/**
 * Build a Windows PlatformAdapter backed by `netstat` + `tasklist`.
 *
 * @param {import('../types/platform.js').ExecFn} exec
 * @returns {import('./contract.js').PlatformAdapter}
 */
export function createWindowsAdapter(exec) {
  return {
    name: 'win',
    async findByPort(port) {
      const [{ stdout }, images] = await Promise.all([
        exec('netstat', ['-ano']),
        tasklistImages(exec)
      ])
      return enrich(parseNetstat(stdout, { port }), images)
    },
    async listAll() {
      const [{ stdout }, images] = await Promise.all([
        exec('netstat', ['-ano']),
        tasklistImages(exec)
      ])
      return enrich(parseNetstat(stdout), images)
    }
  }
}

/**
 * One `tasklist /FO CSV /NH` call for every process, instead of one per PID.
 * Best-effort: image names are display-only, so failure yields an empty map.
 *
 * @param {import('../types/platform.js').ExecFn} exec
 * @returns {Promise<Map<number, string>>}
 */
async function tasklistImages(exec) {
  try {
    const { stdout } = await exec('tasklist', ['/FO', 'CSV', '/NH'], { allowExitCodes: [0, 1] })
    return parseTasklistAll(stdout)
  } catch (_) {
    return new Map()
  }
}

/**
 * @param {import('../types/domain.js').ProcessInfo[]} rows
 * @param {Map<number, string>} images
 */
function enrich(rows, images) {
  for (const r of rows) {
    if (r.pid != null && r.command === 'unknown' && images.has(r.pid)) {
      r.command = /** @type {string} */ (images.get(r.pid))
    }
  }
  return rows
}
