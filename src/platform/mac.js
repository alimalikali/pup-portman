import { parseLsof } from './parsers/lsof.js'

/**
 * Build a macOS PlatformAdapter backed by `lsof`.
 *
 * @param {import('../types/platform.js').ExecFn} exec
 * @returns {import('./contract.js').PlatformAdapter}
 */
export function createMacAdapter(exec) {
  return {
    name: 'mac',
    async findByPort(port) {
      // lsof exits 1 when nothing matches; allow that exit code only, so a
      // genuine failure (permission, bad flag) still surfaces as an error.
      const { stdout } = await exec('lsof', ['-i', `:${port}`, '-P', '-n'], { allowExitCodes: [0, 1] })
      return parseLsof(stdout, { port })
    },
    async listAll() {
      const { stdout } = await exec('lsof', ['-iTCP', '-sTCP:LISTEN', '-P', '-n'], { allowExitCodes: [0, 1] })
      return parseLsof(stdout)
    }
  }
}
