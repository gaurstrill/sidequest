import test from 'node:test'
import assert from 'node:assert/strict'
import { cell, centre, distance, neighbours, type Point } from './cells.ts'
import { advance } from './dispatch.ts'
import { evaluate } from './accuracy.ts'
import type { Journal,Action } from './missions.ts'
import { encode, readJournal, runner } from './progress.ts'
import { daylight, tiers, type Scan } from './rifts.ts'
import { riftRules } from './rewards.config.ts'

const at=(hour:number,min=0)=>new Date(2026,3,12,hour,min).getTime()
const now=at(12)
const origin:Point=[1,2]
const start=cell(...origin)
const empty:Journal={missions:[],respect:0}
function reading(id:string,added:string[]=[id],accuracy=10):Action {
  const point=centre(id)
  const fix=evaluate({},...point,now,accuracy)
  return {kind:'reading',point,unlocked:fix.unlock,visit:fix.visit,newHexes:fix.unlock?added.length:0,added:fix.unlock?added:[]}
}
const starter=advance(empty,reading(start),now)
const roads=[{tags:{class:'path',subclass:'footway'},points:[[.978,2],[1.022,2]] as Point[]}]
const scan:Scan={kind:'scan',date:starter.rifts!.date,origin,roads,random:0,explored:new Set([start])}
const live=advance(starter,scan,now)
const reload=(j:Journal)=>readJournal(encode([start],j))
function active(j:Journal,tier:'E'|'D'|'C'='E'){
  const slot=j.rifts!.slots[tier]
  assert.ok(slot&&'hex' in slot)
  return slot
}

test('Awakening needs an unlock, crosses level 2 once, and ignores weak readings',()=>{
  assert.equal(advance(empty,reading(start,[start],135),now).rifts,undefined)
  assert.equal(advance(empty,reading(start,[start],80),now).rifts,undefined)
  assert.equal(runner(1,starter).level,2)
  assert.equal(starter.rifts!.power,1)
  const again=advance(reload(starter),reading(start,[]),now)
  assert.equal(again.respect,starter.respect)
  assert.equal(again.rifts!.power,1)
})
test('each tier uses walkable roads in its own band, avoids explored and restricted hexes',()=>{
  const ids=new Set<string>()
  for(const tier of tiers){
    const {hex}=active(live,tier)
    const d=distance(origin,centre(hex))
    const {minMetres,maxMetres}=riftRules.bands[tier]
    assert.ok(d>=minMetres&&d<=maxMetres)
    ids.add(hex)
  }
  assert.equal(ids.size,3)
  const excluded=advance(starter,{...scan,explored:ids},now)
  for(const t of tiers)assert.ok(!ids.has(active(excluded,t).hex))
  assert.equal(advance(starter,{...scan,roads:[{...roads[0],tags:{...roads[0].tags,access:'private'}}]},now),starter)
  assert.ok(!JSON.stringify(live.rifts).includes('points'))
})
test('one successful swap per tier, failure costs nothing, refresh cannot refill',()=>{
  let j=live
  for(const swap of tiers){
    const old=active(j,swap)
    assert.equal(advance(j,{...scan,swap,roads:[]},now),j)
    j=reload(advance(j,{...scan,swap},now))
    assert.notEqual(active(j,swap).hex,old.hex)
    assert.equal(advance(j,{...scan,swap},now),j)
  }
  assert.equal(advance(j,scan,now),j)
})
test('night blocks starter, scans and swaps, midnight expires targets and preserves Power',()=>{
  for(const time of [at(5,59),at(21),at(23,59)]){
    assert.equal(daylight(time),false)
    assert.equal(advance(empty,reading(start),time).rifts,undefined)
    assert.equal(advance(starter,scan,time),starter)
    assert.equal(advance(live,{...scan,swap:'E'},time),live)
  }
  assert.ok(daylight(at(6))&&daylight(at(20,59)))
  const next=advance(reload(live),{kind:'tick'},at(24))
  assert.deepEqual(next.rifts!.slots,{})
  assert.equal(next.rifts!.power,1)
  assert.equal(next.respect,live.respect)
  assert.equal(advance(next,scan,at(31)),next)
})
test('a line through a target never replaces entry, three new hexes and one payout per tier',()=>{
  let j=live
  const ids=tiers.map(t=>active(j,t).hex)
  const beyond=cell(1.03,2)
  j=advance(j,reading(beyond,[...ids,beyond]),now)
  assert.equal(j.rifts!.power,1)
  let expected=j.respect
  for(const [i,tier] of tiers.entries()){
    const id=ids[i]
    j=advance(j,reading(id,[],135),now)
    assert.equal(j.respect,expected)
    j=advance(j,reading(id,[]),now)
    expected+=[20,35,60][i]
    assert.equal(j.respect,expected)
    assert.deepEqual(j.rifts!.slots[tier],{closed:true})
    j=advance(reload(j),reading(id,[]),now)
    assert.equal(j.respect,expected)
    assert.equal(advance(j,scan,now),j)
  }
  assert.equal(runner(5,j).stats.Power,4)
})
test('target first needs two more new hexes, depleted neighbourhood can finish in one',()=>{
  const id=active(live).hex
  const around=neighbours(id,1).filter(h=>h!==id)
  let j=advance(live,reading(id),now)
  j=advance(j,reading(id,[]),now)
  assert.equal(active(j).count,1)
  j=advance(j,reading(around[0]),now)
  assert.equal(active(j).count,2)
  assert.equal(advance(j,reading(around[1]),now).rifts!.power,2)
  const nearby=advance(starter,{...scan,explored:new Set(around),roads:[{
    tags:roads[0].tags,points:[centre(id),[centre(id)[0]+.00001,centre(id)[1]]]
  }]},now)
  assert.equal(active(nearby).goal,1)
  assert.equal(advance(nearby,reading(id),now).rifts!.power,2)
})
