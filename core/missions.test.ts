import test from 'node:test'
import assert from 'node:assert/strict'
import { inside, update, type Journal, type Draft } from './missions.ts'
import { encode, readJournal } from './progress.ts'
import { evaluate } from './accuracy.ts'
import { rewards } from './rewards.config.ts'

const empty: Journal = { missions: [], respect: 0 }
const base = { id: 'a', title: 'First quest' }
const visit: Draft = { ...base, type: 'visit', target: [0,0] }
const create = (draft: Draft) => update(empty,{ kind:'create', draft },0)
function read(j: Journal, lon = 0, accuracy = 10, newHexes = 0) {
  const fix = evaluate({},lon,0,1,accuracy)
  return update(j,{ kind:'reading', point:[lon,0], visit:fix.visit, newHexes },1)
}
const reload = (j: Journal) => readJournal(encode([],j))

test('visit radius is inclusive and a low accuracy fix cannot complete', () => {
  assert.deepEqual([74,75,76].map(inside),[true,true,false])
  const j = create(visit)
  assert.equal(read(j,0,135).respect,0)
  assert.equal(read(j,76/111195).respect,0)
  assert.equal(read(j,74/111195,40).respect,rewards.visit)
})
test('start inside requires a verified departure and return, even across reload', () => {
  let j = update(empty,{kind:'create', draft:visit, position:[0,0]},0)
  j = read(read(j,.01,135))
  assert.equal(j.respect,0)
  j = read(reload(read(j,.01)))
  assert.equal(j.respect,rewards.visit)
  assert.equal(read(reload(j)).respect,rewards.visit)
  const deleted = update(j,{kind:'delete',id:base.id},2)
  assert.equal(reload(deleted).respect,rewards.visit)
  assert.equal(deleted.missions.length,0)
})
test('deadline is inclusive, expiration final, manual rewards paid once', () => {
  const j = create({...base,type:'manual',deadline:100})
  const done = {kind:'manual',id:base.id} as const
  for (const t of [99,100]) {
    const paid = update(j,done,t)
    assert.equal(update(reload(paid),done,101).respect,rewards.manual)
  }
  const expired = update(j,done,101)
  assert.equal(expired.missions[0].status,'expired')
  assert.equal(update(expired,done,99).respect,0)
  assert.ok(rewards.manual < rewards.visit && rewards.manual < rewards.explore)
})
test('only new hexes since creation count and repeated visits pay nothing', () => {
  const prior = read(empty,0,10,9)
  const j = update(prior,{kind:'create',draft:{...base,type:'explore',goal:5}},0)
  const partial = read(read(j,0,10,3))
  assert.equal(partial.missions[0].progress,3)
  assert.equal(partial.respect,0)
  const paid = read(reload(partial),0,10,2)
  assert.equal(read(reload(paid),0,10,3).respect,rewards.explore)
})

test('old exploration saves load with an empty journal and mission saves preserve hexes', () => {
  const id = '8a754e64992ffff'
  assert.deepEqual(readJournal(JSON.stringify({hexes:[id],missions:[]})),empty)
  const j = create({...base,type:'explore',goal:2})
  const partial = read(j,.123456,10,1)
  const saved = encode([id],partial)
  assert.deepEqual(JSON.parse(saved).hexes,[id])
  assert.equal(saved.includes('.123456'),false)
  assert.equal(readJournal(saved).missions[0].progress,1)
})

test('expired visit and exploration missions cannot pay on a later reading', () => {
  for (const draft of [visit, {...base,type:'explore' as const,goal:1}]) {
    const j = create({...draft,deadline:10})
    const late = update(j,{kind:'reading',point:[0,0],visit:true,newHexes:2},11)
    assert.equal(late.respect,0)
    assert.equal(late.missions[0].status,'expired')
  }
})
