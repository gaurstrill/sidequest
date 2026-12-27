import test from 'node:test'
import assert from 'node:assert/strict'
import { cell, corner, width } from './cells.ts'

test('zoom 18 XYZ boundaries and travel across a cell edge', () => {
  assert.deepEqual(cell(0, 0), [131072, 131072])
  assert.deepEqual(cell(-0.0001, 0.0001), [131071, 131071])
  assert.deepEqual(cell(180, -90), [262143, 262143])
  assert.deepEqual(cell(-180, 90), [0, 0])
  assert.deepEqual(cell(360 / width, 0), [131073, 131072])
})
test('cell centres round trip through Web Mercator', () => {
  for (const i of [0, 12345, 220000, width - 1])
    assert.deepEqual(cell(...corner(i + .5, i + .5)), [i, i])
})
