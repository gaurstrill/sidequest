import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate } from './accuracy.ts'
import { cell, neighbours, type Point } from './cells.ts'
import { explore, opacity } from './exploration.ts'
import { encode, decode, explorationXP } from './progress.ts'

test('gradient stops, monotonicity, accuracy shift and loss of location', () => {
  assert.deepEqual([0,50,150,500,1000,5000].map(d => opacity(d)), [0,0,.1,.45,.9,.9])
  for (let i = 1; i <= 5000; i++) assert.ok(opacity(i) >= opacity(i-1))
  assert.equal(opacity(135,135),0)
  assert.equal(opacity(235,135),.1)
  assert.equal(opacity(null),.9)
})

const sample = (lon: number, time: number, accuracy = 10) => {
  const point: Point = [lon,0]
  return { point, result: evaluate({}, ...point, time, accuracy) }
}
test('visible but unvisited fog returns, visits persist without route data or repeat XP', () => {
  const a = sample(0,0)
  const { ids } = explore(undefined,a.result,a.point)
  const visited = decode(encode([...ids,...ids]))
  assert.equal(explorationXP(visited.size),1)
  assert.equal(opacity(5000,0,visited.has(cell(0,0))),0)
  assert.equal(opacity(30),0)
  assert.equal(opacity(5000,0,visited.has(cell(.002,0))),.9)
  const low = sample(.002,1000,135)
  assert.deepEqual(explore(undefined,low.result,low.point).ids,[])
})
test('60 km/h at ten-second intervals fills adjacent hexes but never large or stale gaps', () => {
  let prev
  const ids = new Set<string>()
  for (let i=0; i<=12; i++) {
    const fix = sample(i * (60/3.6*10)/111195, i*10000, i%2 ? 40 : 10)
    const step = explore(prev,fix.result,fix.point)
    prev = step.previous
    step.ids.forEach(id => ids.add(id))
  }
  const path = [...ids]
  assert.ok(path.length > 13)
  for (let i=1; i<path.length; i++) assert.ok(neighbours(path[i-1],1).includes(path[i]))
  for (const fix of [sample(prev!.point[0]+.009,121000),sample(prev!.point[0]+.0025,130001)])
    assert.deepEqual(explore(prev,fix.result,fix.point).ids,[fix.result.unlock])
  const poor = sample(0,121000,300)
  assert.equal(explore(prev,poor.result,poor.point).previous,undefined)
})
