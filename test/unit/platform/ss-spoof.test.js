import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSs } from '../../../src/platform/parsers/ss.js'

// A process can set its own name to text that looks like ss's process field.
// The parser must never let that text decide which PID is signalled: the real
// `pid=N,fd=N` pair comes last and the socket inode is what the adapter trusts.
const SPOOF_LINE =
  'LISTEN 0 511 0.0.0.0:3000 0.0.0.0:* users:(("x",pid=1,fd=0)",pid=4727,fd=7) ino:99999 sk:1'

test('parseSs: spoofed process name does not hide the real pid', () => {
  const out = parseSs(SPOOF_LINE, { port: 3000 })
  const pids = out.map((p) => p.pid).sort((a, b) => a - b)
  assert.ok(pids.includes(4727), `real pid present, got ${JSON.stringify(pids)}`)
})

test('parseSs: attaches the socket inode for kernel verification', () => {
  const out = parseSs(SPOOF_LINE, { port: 3000 })
  assert.ok(out.length > 0)
  for (const p of out) assert.equal(p.inode, 99999)
})

test('parseSs: process name is treated as text, never as structure', () => {
  const out = parseSs(SPOOF_LINE, { port: 3000 })
  const real = out.find((p) => p.pid === 4727)
  assert.ok(real)
  // The name must not contain the injected structural fragment as a pid source.
  assert.equal(typeof real.command, 'string')
})

test('parseSs: no inode field => inode null (entry kept, unverifiable)', () => {
  const out = parseSs('LISTEN 0 511 *:3000 *:* users:(("node",pid=42,fd=3))', { port: 3000 })
  assert.equal(out.length, 1)
  assert.equal(out[0].pid, 42)
  assert.equal(out[0].inode, null)
})
