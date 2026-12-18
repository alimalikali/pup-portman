import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pidHoldsSocket, processStartTime } from '../../../src/platform/kernel.js'

// These only exercise the Linux /proc path; skip elsewhere.
const isLinux = process.platform === 'linux'

test('processStartTime: own pid yields a stable token', { skip: !isLinux }, async () => {
  const a = await processStartTime(process.pid, 'linux')
  const b = await processStartTime(process.pid, 'linux')
  assert.ok(a != null)
  assert.equal(a, b)
})

test('processStartTime: missing pid yields null', { skip: !isLinux }, async () => {
  // pid_max is 4M on 64-bit Linux; this cannot exist.
  assert.equal(await processStartTime(4_000_000, 'linux'), null)
})

test('processStartTime: non-linux platform yields null', async () => {
  assert.equal(await processStartTime(process.pid, 'win'), null)
})

test('pidHoldsSocket: invalid args yield null', async () => {
  assert.equal(await pidHoldsSocket(0, 1), null)
  assert.equal(await pidHoldsSocket(1, 0), null)
})

test('pidHoldsSocket: gone pid yields null (kept, not dropped)', { skip: !isLinux }, async () => {
  assert.equal(await pidHoldsSocket(4_000_000, 12345), null)
})

test('pidHoldsSocket: real pid without that socket yields false', { skip: !isLinux }, async () => {
  // Own process surely has no socket with this unlikely inode.
  assert.equal(await pidHoldsSocket(process.pid, 999_999_999), false)
})
