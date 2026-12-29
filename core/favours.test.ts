import { cell } from './cells.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { sharedText,operations,otherPlayer,wallet,type Favour,type Operation,type Player } from './favours.ts'
import { update,type Journal } from './missions.ts'
import { encode,readJournal,migrateProgress } from './progress.ts'
import { favourConfig as config } from './missions.config.ts'
import { rewards } from './rewards.config.ts'

const empty:Journal={respect:37,missions:[]}
const draft={id:'one',title:'Get me a coffee',place:'Test café',hex:cell(1,2),deadline:100}
function send(sender:Player='You',j=empty,id='one'){
  return update(j,{kind:'send',actor:sender,draft:{...draft,id}},0)
}
function act(j:Journal,actor:Player,operation:Operation,now=50,offer='A slice of pie',id='one'){
  return update(j,{kind:'favour',id,actor,operation,offer},now)
}
function first(j:Journal) {
  const f=j.missions[0]
  assert.ok(f.type==='favour')
  return f
}
const reload=(j:Journal)=>readJournal(migrateProgress(encode([],j),50))
const all:Operation[]=['accept','decline','counter','cancel','deliver','confirm','redeem']
const allowed:Record<Favour['phase'],[Operation[],Operation[]]>={
  sent:[['cancel'],['accept','counter','decline']],
  countered:[['accept','decline','cancel'],[]],
  accepted:[['cancel'],['deliver']],
  delivered:[['confirm'],[]],
  confirmed:[[],['redeem']],
  declined:[[],[]],cancelled:[[],[]],expired:[[],[]],
}
const next:Record<Operation,Favour['phase']>={
  accept:'accepted',decline:'declined',counter:'countered',cancel:'cancelled',
  deliver:'delivered',confirm:'confirmed',redeem:'confirmed',
}

for(const sender of config.players) {
  const helper=otherPlayer(sender)
  test(sender+' sends: every legal and blocked action for both players',()=>{
    const sent=send(sender)
    assert.equal(first(sent).offer,'I owe you one')
    const counter=act(sent,helper,'counter')
    const accepted=act(counter,sender,'accept')
    const delivered=act(accepted,helper,'deliver')
    const confirmed=act(delivered,sender,'confirm')
    const redeemed=act(confirmed,helper,'redeem')
    const cases=[sent,counter,accepted,act(sent,helper,'accept'),delivered,confirmed,redeemed,
      act(sent,helper,'decline'),act(counter,sender,'decline'),act(accepted,sender,'cancel'),
      update(sent,{kind:'tick'},101)]
    for (const j of cases) {
      const f=first(j)
      for(const actor of config.players) {
        const valid=f.redeemed?[]:allowed[f.phase][actor===sender?0:1]
        assert.deepEqual(operations(f,actor),valid)
        for(const op of all) {
          const changed=act(j,actor,op)
          if (!valid.includes(op)) assert.equal(changed,j,[actor,op,f.phase].join(' '))
          else {
            assert.notEqual(changed,j)
            assert.equal(first(changed).phase,next[op])
          }
          assert.equal(changed.respect,empty.respect)
          if(first(changed).status!=='active') assert.ok(!encode([],changed).includes(draft.place))
        }
      }
    }
  })

  test(sender+' sends: one counter, late delivery, confirmation and redemption survive refresh',()=>{
    const sent=send(sender)
    assert.equal(act(sent,helper,'counter',20,'  '),sent)
    const counter=reload(act(sent,helper,'counter'))
    const accepted=reload(act(counter,sender,'accept',100))
    assert.equal(first(accepted).offer,'A slice of pie')
    assert.equal(act(accepted,helper,'counter'),accepted)
    const late=act(update(accepted,{kind:'tick'},120),helper,'deliver',121)
    assert.ok(first(late).late)
    assert.equal(wallet(late,helper).points,0)
    assert.equal(act(late,helper,'confirm',122),late)
    const confirmed=reload(act(late,sender,'confirm',123))
    assert.equal(wallet(confirmed,sender).points,0)
    assert.equal(wallet(confirmed,helper).points,10)
    assert.equal(act(confirmed,sender,'confirm',124),confirmed)
    assert.equal(wallet(confirmed,helper).ious.length,1)
    assert.equal(act(confirmed,sender,'redeem'),confirmed)
    const redeemed=reload(act(confirmed,helper,'redeem'))
    assert.equal(act(redeemed,helper,'redeem'),redeemed)
    assert.ok(wallet(redeemed,helper).ious[0].redeemed)
    assert.equal(wallet(redeemed,helper).points,rewards.favour)
    assert.deepEqual(update(redeemed,{kind:'delete',id:draft.id},200),redeemed)
  })
}

test('expiry applies to both pending decisions, never to accepted or delivered favours',()=>{
  const sent=send()
  const counter=act(sent,'Alex','counter')
  assert.equal(first(act(sent,'Alex','accept',101)).phase,'expired')
  assert.equal(first(act(counter,'You','accept',101)).phase,'expired')
  const accepted=act(sent,'Alex','accept',100)
  const delivered=act(accepted,'Alex','deliver',100)
  const confirmed=act(delivered,'You','confirm',300)
  assert.equal(first(confirmed).late,false)
  assert.equal(wallet(confirmed,'Alex').points,10)
  assert.throws(()=>update(empty,{kind:'send',actor:'You',draft},100))
  assert.throws(()=>update(empty,{kind:'send',actor:'You',draft:{...draft,title:' '}},0))
})
test('independent balances and IOUs in one journal with no change to map progress',()=>{
  let j=empty
  for (const id of ['a','b','c']){
    const sender=id==='c'?'Alex':'You'
    j=send(sender,j,id)
    j=act(j,otherPlayer(sender),'accept',10,'',id)
    j=act(j,otherPlayer(sender),'deliver',20,'',id)
    j=act(j,sender,'confirm',30,'',id)
    j=send(sender,j,id)
  }
  const saved=reload(j)
  assert.equal(wallet(saved,'Alex').points,20)
  assert.equal(wallet(saved,'You').points,10)
  assert.deepEqual(wallet(saved,'You').ious.map(f=>f.id),['c'])
  assert.equal(saved.respect,37)
  for(const player of config.players)assert.deepEqual(wallet(readJournal(encode([])),player),{ious:[],points:0})
})

test('required place and a single accepted helper arrival notice for either sender',()=>{
  assert.throws(()=>update(empty,{kind:'send',actor:'Alex',draft:{...draft,hex:undefined}},0))
  assert.throws(()=>update(empty,{kind:'send',actor:'Alex',draft:{...draft,place:''}},0))
  for (const sender of config.players) {
    const sent=send(sender)
    const reading={kind:sender==='You'?'alex' as const:'reading' as const,point:[1,2] as [number,number],visit:true,newHexes:0}
    assert.equal(update(sent,reading,1),sent)
    const accepted=act(sent,otherPlayer(sender),'accept')
    assert.equal(update(accepted,{...reading,visit:false},51),accepted)
    assert.equal(update(accepted,{...reading,point:[2,3]},52),accepted)
    assert.equal(update(accepted,{...reading,kind:sender==='You'?'reading':'alex'},53),accepted)
    const reached=reload(update(accepted,reading,54))
    assert.ok(first(reached).reached)
    assert.equal(update(reached,reading,55),reached)
    assert.equal(wallet(reached,otherPlayer(sender)).points,0)
    assert.ok(!encode([],act(reached,sender,'cancel')).includes(draft.hex))
  }
})

test('shared free text rejects pasted coordinate pairs',()=>{
  assert.equal(sharedText(' Gate 3 '),'Gate 3')
  for(const value of ['1.234, -2.345','Pin: -1.234 2.345','[1,2]']) assert.throws(()=>sharedText(value))
})
