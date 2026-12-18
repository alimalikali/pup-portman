import { test } from 'node:test'
import assert from 'node:assert/strict'
import { box } from '../../../src/ui/box.js'

test('box: draws rounded frame with title', () => {
  const out = box(['a', 'bb'], { title: 'T' })
  const lines = out.split('\n')
  assert.ok(lines[0].startsWith('╭─ T ─'))
  assert.ok(lines[0].endsWith('╮'))
  assert.ok(lines[1].startsWith('│ a'))
  assert.equal(lines.at(-1).startsWith('╰'), true)
})

test('box: all content lines share the same visible width', () => {
  const out = box(['x', 'a much longer line'], {})
  const widths = out.split('\n').map((l) => l.length)
  assert.equal(new Set(widths).size, 1)
})

test('box: ascii mode uses + and -', () => {
  const out = box(['hi'], { ascii: true })
  assert.ok(out.split('\n')[0].startsWith('+'))
  assert.ok(!out.includes('╭'))
})

test('box: ANSI in content does not break alignment', () => {
  const out = box(['\x1b[31mred\x1b[0m', 'plain'], {})
  // eslint-disable-next-line no-control-regex
  const plain = out.split('\n').map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').length)
  assert.equal(new Set(plain).size, 1)
})
