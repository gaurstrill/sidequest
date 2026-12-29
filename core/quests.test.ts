import test from 'node:test'
import assert from 'node:assert/strict'
import { cell, centre, distance, type Point } from './cells.ts'
import { update, type Journal, type Action } from './missions.ts'
import { questConfig } from './missions.config.ts'
import { mysteryHex, walkable, type Road } from './mystery.ts'
import { rewards } from './rewards.config.ts'
import { encode, readJournal, decode, migrateProgress, explorationXP } from './progress.ts'

const empty:Journal={missions:[],respect:0}
const origin:Point=[0,0]
const tags={class:'path',subclass:'footway'}
const roads:Road[]=[{tags,points:[[0,0],[.012,0]]}]
const mystery={kind:'mystery',id:'test',origin,roads,random:0,swap:false,explored:new Set<string>()} as const
function target(j:Journal) {
  const q=j.missions[0]
  assert.ok(q.status==='active' && q.mystery)
  return q.mystery
}
function reading(added:string[]):Action {
  return {kind:'reading',point:origin,visit:true,newHexes:added.length,added}
}

test('mystery hexes have a qualifying road and a centre in range, excluding explored or restricted areas',()=>{
  const used=new Set<string>()
  for(let i=0;i<100;i++) {
    const id=mysteryHex(origin,roads,used,i/100)
    if (!id) break
    const metres=distance(origin,centre(id))
    assert.ok(metres>=400 && metres<=1000)
    assert.ok(!used.has(id))
    used.add(id)
  }
  assert.ok(used.size>=2)
  assert.equal(mysteryHex(origin,roads,used,0),undefined)
  for(const extra of [{access:'private'},{access:false},{access:'no'},{foot:'no'},{indoor:1},
    {service:'driveway'},{class:'motorway'},{subclass:'cycleway'},{brunnel:'tunnel'}])
    assert.equal(walkable({...tags,...extra}),false)
  assert.throws(()=>update(empty,{...mystery,roads:[]},0))
})

test('swap retires the old target and only newly unlocked target IDs pay, once across reloads',()=>{
  const first=update(empty,mystery,0)
  const swapped=update(first,{...mystery,swap:true},1)
  const old=target(first),id=target(swapped)
  assert.notEqual(id,old)
  assert.ok(!encode([],swapped).includes(old))
  const reloaded=readJournal(encode([],swapped))
  assert.equal(target(reloaded),id)
  assert.equal(update(reloaded,reading([old]),2).respect,0)
  assert.equal(update(reloaded,reading([]),3).respect,0)
  const paid=update(reloaded,reading([old,id]),4)
  assert.equal(paid.respect,rewards.explore)
  assert.ok(!('mystery' in paid.missions[0]))
  assert.equal(update(readJournal(encode([id],paid)),reading([id]),5).respect,rewards.explore)
  assert.deepEqual(update(swapped,{kind:'delete',id:'test'},4),empty)
})

test('Explore offers the configured goals and excludes previous discoveries',()=>{
  assert.deepEqual(questConfig.goals,[3,5,10])
  for(const goal of questConfig.goals) {
    const j=update(empty,{kind:'explore',id:'goal',goal},1)
    const partial=update(j,reading(Array.from({length:goal-1},(_,i)=>cell(i*.01,0))),2)
    assert.equal(partial.respect,0)
    assert.equal(partial.missions[0].progress,goal-1)
    assert.equal(update(partial,reading([cell(.5,0)]),3).respect,rewards.explore)
  }
  assert.throws(()=>update(empty,{kind:'explore',id:'x',goal:4},1))
})

test('v2 migration retains hexes, XP, Respect, badges and legacy quest state while recalculating level',()=>{
  const ids=Array.from({length:12},(_,i)=>cell(0,i*.01))
  const old={hexes:ids,level:5,respect:100,badges:['first','scout','promise','reliable'],
    missions:[
      {type:'visit',id:'v',title:'Park',status:'active',target:origin,progress:0,reward:20,mustLeave:true},
      {type:'explore',id:'e',title:'Tour',status:'active',goal:4,progress:3,reward:20,mustLeave:false},
      {type:'manual',id:'m',title:'Gym',status:'completed',progress:0,reward:5,mustLeave:false},
    ]}
  const saved=migrateProgress(JSON.stringify(old),1)
  assert.deepEqual(JSON.parse(saved),{...old,level:4,hexes:[...ids].sort()})
  assert.equal(explorationXP(decode(saved).size),explorationXP(ids.length))
  assert.equal(migrateProgress(saved,2),saved)
  const j=update(readJournal(saved),reading([cell(1,1)]),3)
  assert.equal(j.respect,120)
  assert.equal(j.missions[0].status,'active')
})

test('visit destination disappears on expiry, completion, deletion or migration of a finished visit',()=>{
  const draft={id:'a',title:'Park',type:'visit',target:origin,deadline:10} as const
  const j=update(empty,{kind:'create',draft},1)
  for(const ended of [update(j,reading([]),2),update(j,{kind:'tick'},11),update(j,{kind:'delete',id:'a'},3)])
    assert.ok(!encode([],ended).includes('"target"'))
  const old=JSON.stringify({missions:[{...j.missions[0],status:'completed'}]})
  assert.ok(!migrateProgress(old,2).includes('"target"'))
})
