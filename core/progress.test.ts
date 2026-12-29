import test from 'node:test'
import assert from 'node:assert/strict'
import { profile, unlocks, encode, decode, readJournal } from './progress.ts'
import { cell } from './cells.ts'
import { badges, progression } from './rewards.config.ts'

test('XP and Respect advance a shared level without merging balances', () => {
  const { pointsPerLevel: step } = progression
  assert.equal(profile(0,step-1).level,1)
  const p = profile(1,step-progression.xpPerHex)
  assert.equal(p.level,2)
  assert.equal(p.within,0)
  assert.equal(p.xp,progression.xpPerHex)
  assert.equal(p.respect,step-p.xp)
  assert.equal(profile(0,step*3+3*progression.stepIncrease+2).within,2)
})
test('each of five badges unlocks at its threshold and never repeats', () => {
  assert.equal(badges.length,5)
  for (const badge of badges) {
    const at = (n:number) => badge.metric === 'hexes' ? profile(n,0) : profile(0,n)
    assert.ok(unlocks(at(badge.goal-1),at(badge.goal)).some(s=>s.includes(badge.name)))
    assert.deepEqual(unlocks(at(badge.goal),at(badge.goal)),[])
  }
})
test('saved unique hexes and earned respect reconstruct all rewards, reset clears them', () => {
  const id = cell(0,0)
  const raw = encode([id,id],{missions:[],respect:100})
  const p = profile(decode(raw).size, readJournal(raw).respect)
  assert.deepEqual(p,profile(1,100))
  assert.equal(JSON.parse(raw).level,p.level)
  assert.deepEqual(JSON.parse(raw).badges,p.collection.filter(b=>b.earned).map(b=>b.id))
  assert.deepEqual(unlocks(p,profile(0,0)),[])
  assert.deepEqual(JSON.parse(encode([])).badges,[])
})
