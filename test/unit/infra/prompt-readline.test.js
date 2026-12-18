import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { confirm } from '../../../src/infra/prompt.js'

/** A fake TTY pair that drives the real readline path. */
function ttyPair() {
  const input = new PassThrough()
  input.isTTY = true
  input.setRawMode = () => {}
  const output = new PassThrough()
  output.isTTY = true
  return { input, output }
}

test('confirm: "y" resolves true via readline', async () => {
  const { input, output } = ttyPair()
  const p = confirm('go?', { input, output })
  input.write('y\n')
  assert.equal(await p, true)
})

test('confirm: "yes" resolves true', async () => {
  const { input, output } = ttyPair()
  const p = confirm('go?', { input, output })
  input.write('yes\n')
  assert.equal(await p, true)
})

test('confirm: empty answer resolves to default', async () => {
  const { input, output } = ttyPair()
  const p = confirm('go?', { input, output, default: true })
  input.write('\n')
  assert.equal(await p, true)
})

test('confirm: EOF (Ctrl-D) resolves to default instead of hanging', async () => {
  const { input, output } = ttyPair()
  const p = confirm('go?', { input, output })
  input.end()
  assert.equal(await p, false)
})

test('confirm: unrecognized answer re-asks, then "n" resolves false', async () => {
  const { input, output } = ttyPair()
  const p = confirm('go?', { input, output })
  input.write('maybe\n')
  input.write('n\n')
  assert.equal(await p, false)
})
