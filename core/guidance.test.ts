import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, begin, canReroute, guidanceInfo, simulatedFix, simulatePoint } from './guidance.ts'
import { plan, type Route } from './navigation.ts'
import { cell, type Point } from './cells.ts'
import { evaluate } from './accuracy.ts'
import { explore, type Fix } from './exploration.ts'

const start:Point=[0,0], turn:Point=[.002,0], end:Point=[.002,.002]
const route:Route={path:[start,turn,end],metres:445,seconds:40,
  steps:['Depart','Left','Arrive'].map((instruction,index)=>({instruction,index,type:[11,0,10][index],road:'Oak',seconds:index===2?0:20}))}
const reading=(point:Point,time:number,accuracy=10)=>({point,time,accuracy})

test('provider instructions keep their geometry indices, names and times',async()=>{
  const steps=route.steps!.map(s=>({way_points:[s.index,s.index+1],instruction:s.instruction,name:s.road,type:s.type,duration:s.seconds}))
  const result=await plan(async(_,body)=>{
    assert.equal(body?.instructions,true)
    return {status:200,data:{features:[{geometry:{coordinates:route.path},
      properties:{segments:[{steps}],summary:{distance:445,duration:40}}}]}}
  },start,end,'Walking')
  assert.deepEqual(result.items?.[0],route)
})

test('turns advance without regression and only precise readings arrive',()=>{
  let g=begin(route)
  assert.equal(guidanceInfo(g).turn,1)
  for (const accuracy of [135,300]) {
    g=advance(g,reading(end,accuracy,accuracy),'Driving',end)
    assert.ok(g.paused)
    assert.equal(g.along,0)
    assert.ok(!g.arrived && !canReroute(g,50000))
  }
  g=advance(g,reading(turn,301),'Driving',end)
  assert.equal(guidanceInfo(g).turn,2)
  g=advance(g,reading(start,302),'Driving',end)
  assert.equal(guidanceInfo(g).turn,2)
  assert.ok(!advance(g,reading(end,303,80),'Driving',end).arrived)
  assert.ok(!advance(g,reading([.002,.0017],303),'Driving',end).arrived)
  assert.ok(advance(g,reading([.002,.00175],304,40),'Driving',end).arrived)
})

test('only consecutive fresh precise fixes count and retries respect the cooldown',()=>{
  const point:Point=[0,.00036]
  let g=begin(route,1000)
  assert.equal(advance(g,reading(point,1),'Driving',end).off,0)
  for (const [i,accuracy] of [10,135,40,10,40].entries()) {
    const fix=reading(point,i+1,accuracy)
    g=advance(g,fix,'Walking',end)
    assert.equal(advance(g,fix,'Walking',end),g)
    assert.equal(canReroute(g,16000),i===4)
  }
  assert.ok(!canReroute(g,15999))
  assert.ok(canReroute(g,16000))
  assert.equal(advance(g,reading(start,7),'Walking',end).off,0)
})

test('drive, take a wrong turn, reroute and arrive with raw exploration intact',()=>{
  let g=begin(route),previous:Fix|undefined,reroutes=0
  const visited=new Set<string>()
  for (let i=1;i<80 && !g.arrived;i++) {
    const point=simulatePoint(g.course,g.along,60,i>=6 && !reroutes)
    const time=i*1000
    const step=explore(previous,evaluate({},...point,time,10),point)
    step.ids.forEach(id=>visited.add(id))
    previous=step.previous
    g=advance(g,reading(point,time),'Driving',end)
    if (canReroute(g,time)) {
      assert.equal(i,8)
      assert.ok(visited.has(cell(...point)))
      reroutes++
      g=begin({...route,path:[point,turn,end]},time)
    }
  }
  assert.equal(reroutes,1)
  assert.ok(g.arrived)
  const earned=visited.size
  assert.ok(earned>1)
  g=begin(route)
  assert.equal(visited.size,earned)
})

test('a road ending 40 m short of the pin does not strand simulated GPS or grant early arrival',()=>{
  const pin:Point=[end[0],end[1]+.00036]
  const g=advance(begin(route),reading(end,1),'Driving',pin)
  assert.equal(g.arrived,false)
  assert.equal(guidanceInfo(g).atRoadEnd,true)
  assert.equal(Math.round(guidanceInfo(g).metres),40)
  const p=simulatedFix(g,60,false,end,pin)
  assert.equal(advance(g,reading(p,2,135),'Driving',pin).arrived,false)
  assert.ok(advance(g,reading(p,2,10),'Driving',pin).arrived)
})
