import test from 'node:test'
import assert from 'node:assert/strict'
import { cell, corner, reading, width } from './cells.ts'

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
test('only valid fixes up to and including 50 metres unlock cells', () => {
  assert.equal(reading(0, 0, 50), '131072/131072')
  assert.equal(reading(0, 0, 2), reading(.0001, -.0001, 5))
  for (const accuracy of [50.01, NaN, -1]) assert.equal(reading(0, 0, accuracy), null)
  assert.equal(reading(0, 91, 1), null)
})
