import { test } from 'node:test'
import assert from 'node:assert/strict'
import { watch } from '../../../src/commands/watch.js'
import { makeCtx } from '../../helpers/capture-io.js'
import { parseArgv } from '../../../src/cli/parser.js'

test('watch returns OK when port becomes free', async () => {
  let calls = 0
  const ctx = makeCtx({
    adapter: {
      name: 'linux',
      findByPort: async () => {
        calls++
        if (calls === 1) return [{ pid: 1, command: 'node', port: 3000, protocol: 'tcp', family: 'ipv4' }]
        return []
      },
      listAll: async () => []
    }
  })
  const code = await watch(parseArgv(['watch', '3000', '--no-beep', '--interval=20']), ctx)
  assert.equal(code, 0)
  assert.match(/** @type {any} */ (ctx.stdout).text, /is now free/)
})

test('watch says "already free" when port is free at first tick', async () => {
  const ctx = makeCtx({
    adapter: { name: 'linux', findByPort: async () => [], listAll: async () => [] }
  })
  const code = await watch(parseArgv(['watch', '3000', '--no-beep', '--interval=20']), ctx)
  assert.equal(code, 0)
  assert.match(/** @type {any} */ (ctx.stdout).text, /already free/)
})

test('watch --json emits a final stopped record without a bell byte', async () => {
  let calls = 0
  const ctx = makeCtx({
    adapter: {
      name: 'linux',
      findByPort: async () => {
        calls++
        if (calls === 1) return [{ pid: 1, command: 'node', port: 3000, protocol: 'tcp', family: 'ipv4' }]
        return []
      },
      listAll: async () => []
    }
  })
  const code = await watch(parseArgv(['watch', '3000', '--json', '--interval=20']), ctx)
  assert.equal(code, 0)
  const text = /** @type {any} */ (ctx.stdout).text
  assert.ok(!text.includes('\x07'), 'no bell byte in json output')
  const out = JSON.parse(text)
  assert.equal(out.stopped, true)
  assert.equal(out.occupied, false)
})

test('watch --interval 0 clamps to the 50ms floor, not 500ms', async () => {
  let calls = 0
  const ctx = makeCtx({
    adapter: {
      name: 'linux',
      findByPort: async () => { calls++; return calls === 1 ? [{ pid: 1, command: 'n', port: 3000, protocol: 'tcp', family: 'ipv4' }] : [] },
      listAll: async () => []
    }
  })
  const t0 = Date.now()
  await watch(parseArgv(['watch', '3000', '--no-beep', '--interval=0']), ctx)
  // With 500ms it would take >=500ms for the second tick; with 50ms it is fast.
  assert.ok(Date.now() - t0 < 450)
})
