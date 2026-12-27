import test from 'node:test'
import assert from 'node:assert/strict'
import { classify, evaluate, type Tracking } from './accuracy.ts'

test('inclusive limits and fractional readings', () => {
  assert.deepEqual([25,25.4,50,51,100,101,200,201].map(a => classify(a)?.level),
    ['Excellent','Good','Good','Moderate','Moderate','Low','Low','Poor'])
  for (const a of [undefined, null, -1, Infinity, -Infinity, NaN]) {
    assert.equal(classify(a), null)
    assert.equal(evaluate({},0,0,0,a).show, false)
  }
  assert.equal(evaluate({},0,91,0,10).unlock, null)
})
function sequence() {
  let state: Tracking = {}
  return (time: number, accuracy = 80, lon = 0) => {
    const result = evaluate(state, lon, 0, time, accuracy)
    state = result.state
    return result
  }
}
test('only new, spaced samples confirm the same cell', () => {
  const read = sequence()
  for (const t of [0,0,4999,5000,5000,9999]) assert.equal(read(t).unlock, null)
  const result = read(10000)
  assert.equal(result.unlock, '8a754e64992ffff')
  assert.equal(result.visit, false)
  assert.equal(result.xp, true)
})
test('moving cells or losing accuracy breaks confirmation', () => {
  const read = sequence()
  read(0)
  read(5000)
  assert.equal(read(6000,80,1).unlock, null)
  assert.equal(read(10000).unlock, null)
  read(15000,135)
  assert.equal(read(20000).unlock, null)
  assert.equal(read(25000).unlock, null)
})
test('provisional readings display without rewards, poor retains last fix', () => {
  const read = sequence()
  const low = read(0,135)
  assert.equal(low.show, true)
  assert.equal(low.unlock, null)
  assert.equal(low.xp, false)
  assert.equal(low.visit, false)
  const poor = read(5000,300)
  assert.equal(poor.show, false)
  assert.equal(poor.state.last?.time, 0)
})
test('precise fixes permit visits and resist provisional replacements until expiry', () => {
  for (const accuracy of [10,40]) {
    const read = sequence()
    const fix = read(0,accuracy)
    assert.ok(fix.visit && fix.unlock && fix.xp)
    assert.equal(read(29999,135).show, false)
    assert.equal(read(30000,135).show, true)
  }
})
