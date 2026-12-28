import test from 'node:test'
import assert from 'node:assert/strict'
import { update,type Journal } from './missions.ts'
import { encode, readJournal } from './progress.ts'
import { evaluate } from './accuracy.ts'
import { rewards } from './rewards.config.ts'
import type { Point } from './cells.ts'

const target:Point=[1,2]
const when=(day=5,hour=9,minute=0)=>new Date(2026,0,day,hour,minute).getTime()
const empty:Journal={respect:0,missions:[]}
function add(j=empty,id='a',goal=4) {
  return update(j,{kind:'schedule',draft:{id,title:'Office',place:'Test',target,goal,
    days:[1,2,3,4,5,6,0],start:'08:00',end:'10:00'}},when(5,7))
}
function gps(j:Journal,now=when(),accuracy=10,point=target) {
  const {visit}=evaluate({},...point,now,accuracy)
  return update(j,{kind:'reading',visit,point,newHexes:0},now)
}
const report=(j:Journal,day:number)=>update(j,{kind:'report',id:'a',weak:true},when(day))
const reload=(j:Journal)=>readJournal(encode([],j))
function first(j:Journal){
  const m=j.missions[0]
  assert.ok(m.type==='arrive')
  return m
}
test('already there, local window inclusive, distance, weak GPS and duplicate readings',()=>{
  const j=add()
  assert.equal(gps(j,when(5,7,59)),j)
  assert.equal(gps(j,when(5,10,1)),j)
  assert.equal(gps(j,when(),10,[1,2.001]),j)
  assert.equal(gps(j,when(),135),j)
  assert.equal(gps(j,when(5,10),40).respect,rewards.arrive)
  const paid=reload(gps(j,when(5,8)))
  assert.equal(paid.respect,rewards.arrive)
  assert.equal(gps(paid),paid)
  assert.equal(report(paid,5),paid)
  const self=reload(report(j,5))
  assert.equal(first(self).selfReported,true)
  assert.equal(self.respect,0)
  assert.equal(gps(self),self)
  assert.equal(update(j,{kind:'report',id:'a',weak:false},when()),j)
})
test('weekly reward at half verified, once only, local Monday clears counts',()=>{
  const j=report(report(gps(add()),6),7)
  assert.equal(gps(j,when(8)).respect,2*rewards.arrive+rewards.weekly)
  const missed=report(j,8)
  assert.equal(missed.respect,rewards.arrive)
  const qualified=reload(gps(gps(missed,when(9)),when(10)))
  assert.equal(qualified.respect,3*rewards.arrive+rewards.weekly)
  const sunday=gps(qualified,when(11))
  assert.equal(sunday.respect,qualified.respect+rewards.arrive)
  const monday=update(sunday,{kind:'tick'},when(12,0))
  assert.equal(first(monday).count,0)
  assert.equal(first(monday).bonus,false)
  assert.equal(first(gps(sunday,when(12))).count,1)
  assert.equal(first(gps(sunday,when(12))).verified,1)
})
test('three daily payments even after deletion and reload, next day resets',()=>{
  const paid=gps(add(add(add(add(),'b'),'c'),'d'))
  assert.equal(paid.respect,3*rewards.arrive)
  const deleted=update(paid,{kind:'delete',id:'d'},when())
  assert.equal(gps(add(reload(deleted),'e')).respect,paid.respect)
  assert.equal(gps(deleted,when(6)).respect,6*rewards.arrive)
  const removed=update(add(),{kind:'delete',id:'a'},when())
  assert.ok(!encode([],removed).includes('target'))
})

test('weekly bonuses share the daily cap, including after deleting paid quests',()=>{
  let j=empty
  for(const id of ['a','b','c','d']){
    j=gps(add(j,id,1))
    j=reload(update(j,{kind:'delete',id},when()))
  }
  assert.equal(j.respect,3*(rewards.arrive+rewards.weekly))
})
test('self-report at goal can earn only the weekly bonus, selected days only',()=>{
  const j=add(empty,'a',2)
  const weekday={...first(j),days:[1,2]}
  const monday=gps({...j,missions:[weekday]})
  const tuesday=report(monday,6)
  assert.equal(tuesday.respect,rewards.arrive+rewards.weekly)
  assert.equal(gps(tuesday,when(7)),tuesday)
  assert.equal(report(tuesday,7),tuesday)
})
