import test from 'node:test'
import assert from 'node:assert/strict'
import { actionCard } from './src/action.ts'
import { cell, type Point } from '../core/cells.ts'
import { today } from '../core/dispatch.ts'
import { runner, encode } from '../core/progress.ts'
import { advance } from '../core/dispatch.ts'
import type { Journal } from '../core/missions.ts'

const now=new Date(2026,3,12,12).getTime()
const point:Point=[1,2]
const hex=cell(1,2.004)
const day=today(now)
const input={now,point,day,quests:[],off:false,weak:false,status:'Finding your location…'}
const rifts={date:day.date,power:1,slots:{E:{hex,goal:3,count:1,entered:false,swapped:false}}}
test('action priority and fallback guidance leave the save untouched',()=>{
  const j=advance({missions:[],respect:50,rifts},{kind:'explore',goal:3,id:'test'},now)
  const before=encode([hex],j)
  const off={...input,rifts,off:true,weak:true}
  assert.equal(actionCard({...off,quests:j.missions}).kind,'quest')
  assert.equal(actionCard(off).kind,'off')
  assert.equal(actionCard({...off,off:false}).kind,'waiting')
  assert.equal(actionCard({...input,point:undefined}).title,input.status)
  assert.equal(actionCard({...input,rifts}).label,'Go there')
  assert.match(actionCard({...input,rifts,tracking:hex}).note,/m N · Closes at midnight/)
  assert.equal(actionCard({...input,rifts,now:new Date(2026,3,12,21).getTime()}).kind,'order')
  assert.equal(actionCard(input).label,'Start')
  assert.equal(actionCard({...input,day:{...day,paid:{Routine:5,Indoor:5,Explore:10}}}).kind,'free')
  assert.equal(encode([hex],j),before)
})
test('a confirmed Favour counts for Bond on both sides, only the helper gets points',()=>{
  for(const sender of ['You','Alex'] as const){
    const helper=sender==='You'?'Alex':'You'
    let j:Journal=advance({missions:[],respect:0},{kind:'send',actor:sender,draft:{id:'test',title:'Coffee',place:'Cafe',hex}},now)
    for(const operation of ['accept','deliver','confirm'] as const)
      j=advance(j,{kind:'favour',id:'test',operation,actor:operation==='confirm'?sender:helper},now)
    assert.equal(runner(0,j).stats.Bond,1)
    assert.equal(runner(0,j).connections,sender==='You'?0:10)
  }
})

test('a location failure takes priority over an active quest until retry succeeds',()=>{
  const j=advance({missions:[],respect:0},{kind:'explore',goal:3,id:'test'},now)
  const params={...input,quests:j.missions,weak:true,status:'Allow Location in site settings.'}
  for(const failure of ['Location blocked','Location unavailable']){
    const card=actionCard({...params,failure})
    assert.equal(card.kind,'error')
    assert.equal(card.label,'Try again')
    assert.equal(card.note,params.status)
  }
  assert.equal(actionCard(params).kind,'quest')
})
