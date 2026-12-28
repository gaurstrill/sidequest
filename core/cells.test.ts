import test from 'node:test'
import assert from 'node:assert/strict'
import { boundary, cell, neighbours, validHex } from './cells.ts'
import { decode, encode, explorationXP } from './progress.ts'

test('H3 neighbours and boundary at the configured resolution', () => {
  const id = cell(0, 0)
  assert.ok(validHex(id))
  assert.equal(boundary(id).length, 6)
  assert.equal(neighbours(id, 1).length, 7)
  assert.ok(!validHex('131072/131072'))
})

test('only sorted unique hexes and default progress survive reload', () => {
  const a = cell(0, 0), b = cell(1, 1)
  const raw = encode([b,a,b])
  assert.equal(raw, encode([a,b]))
  assert.deepEqual(JSON.parse(raw), { hexes: [a,b].sort(), level: 1, badges: ['first'], missions: [], respect: 0 })
  assert.equal(explorationXP(decode(raw).size), explorationXP(2))
  assert.equal(decode('["131072/131072"]').size, 0)
})
