import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,allPaid,orders,today,type Kind} from './dispatch.ts'
import {encode,readJournal,runner,profile,levelStart} from './progress.ts'
import type {Action,Journal} from './missions.ts'
import {cell} from './cells.ts'
import {ranks} from './rewards.config.ts'

const time=new Date(2026,2,7,23,59,59).getTime()
const day=today(time)
const empty:Journal={missions:[],respect:0}
const fresh=()=>advance(empty,{kind:'tick'},time)
const action=(order:Kind,kind:'reportOrder'|'swap'='reportOrder')=>({kind,order,date:day.date})
const reload=(j:Journal)=>readJournal(encode([],j))
const read=(n:number):Action=>({kind:'reading',point:[1,2],visit:true,newHexes:n})

test('level costs, all six ranks, and separate balances',()=>{
  let total=0
  for(let level=1;level<=100;level++){
    const cost=25+5*(level-1)
    const p=profile(0,total)
    assert.equal(levelStart(level),total)
    assert.equal(p.level,level)
    assert.equal(p.step,cost)
    assert.equal(p.within,0)
    assert.equal(profile(0,total+cost-1).within,cost-1)
    total+=cost
  }
  for(const [i,r] of ranks.entries()){
    assert.equal(profile(0,levelStart(r.level)).rank,r.name)
    if(i)assert.equal(profile(0,levelStart(r.level)-1).rank,ranks[i-1].name)
  }
  assert.equal(profile(5,10,10).level,2)
  assert.equal(profile(12,100).level,4)
})
test('one swap and three orders, no manual exploration, single bonus across reload',()=>{
  let j=fresh()
  assert.equal(advance(j,action('Explore'),time),j)
  const original=orders(j.dispatch!)
  j=reload(advance(j,action('Explore','swap'),time))
  assert.notEqual(orders(j.dispatch!)[0].title,original[0].title)
  assert.equal(advance(j,action('Indoor','swap'),time),j)
  j=advance(j,read(0),time)
  assert.equal(j.respect,0)
  j=advance(j,read(2),time)
  assert.equal(j.respect,10)
  j=advance(j,action('Routine'),time)
  assert.equal(j.respect,15)
  j=reload(advance(j,action('Indoor'),time))
  assert.equal(j.respect,35)
  assert.equal(allPaid(j.dispatch!),true)
  assert.equal(advance(j,action('Indoor'),time),j)
  assert.equal(advance(j,read(2),time),j)
})
test('local midnight renews orders and swap, no stale payment or penalty',()=>{
  const a=advance(advance(fresh(),action('Indoor'),time),action('Routine','swap'),time)
  const b=advance(a,action('Routine'),time+1000)
  assert.deepEqual(b.dispatch,today(time+1000))
  assert.equal(b.respect,5)
  const c=advance(b,{kind:'tick'},time+86400000*8)
  assert.equal(c.respect,5)
  assert.equal(c.dispatch?.swapped,undefined)
})
test('verified and reported arrivals count once and discipline survives quest deletion',()=>{
  const now=new Date(2026,2,2,9).getTime()
  const j=advance(empty,{kind:'schedule',draft:{id:'a',title:'Test',place:'Park',target:[1,2],
    start:'08:00',end:'11:00',days:[1,2],goal:2}},now)
  for(const verified of [false,true]){
    const a:Action=verified?read(0):{kind:'report',weak:true,id:'a'}
    const paid=advance(j,a,now)
    assert.equal(paid.respect,verified?15:5)
    assert.equal(paid.dispatch?.paid.Routine,verified?10:5)
    const twice=advance(reload(paid),a,now)
    const deleted=advance(twice,{kind:'delete',id:'a'},now)
    assert.equal(runner(3,deleted).stats.Discipline,1)
    assert.equal(deleted.respect,paid.respect)
  }
})
test('confirmed Favour credits the helper once, preserves bonds on redemption',()=>{
  let j=advance(fresh(),{kind:'send',actor:'Alex',draft:{title:'Test',id:'b',place:'Gate',hex:cell(1,2)}},time)
  for(const operation of ['accept','deliver','confirm','confirm','redeem'] as const)
    j=advance(reload(j),{kind:'favour',operation,id:'b',actor:operation==='confirm'?'Alex':'You'},time)
  const p=runner(15,j)
  assert.equal(p.level,2)
  assert.equal(p.connections,10)
  assert.deepEqual(p.stats,{Scout:15,Discipline:0,Bond:1,Power:0})
})
