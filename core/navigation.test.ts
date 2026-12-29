import test from 'node:test'
import assert from 'node:assert/strict'
import { directions, failure, lookup, plan, preview, searchable, type Transport } from './navigation.ts'
import { navigation } from './navigation.config.ts'
import { cell, type Point } from './cells.ts'
import { encode } from './progress.ts'

const start:Point = [0,0], end:Point = [.01,.02]
const feature = {geometry:{coordinates:[start,end]}, properties:{summary:{distance:2400,duration:600}}}
const mock:Transport = async()=>({status:200,data:{features:[
  feature,feature,
  {...feature,geometry:{coordinates:[start,[.00501,.01],end]}},
  {...feature,geometry:{coordinates:[start,[.01,0],end]}},
  {...feature,geometry:{coordinates:[start,[0,.02],end]}},
]}})

test('search requires three characters and biases geocoding toward the player',async()=>{
  assert.equal(searchable('  ab '),false)
  assert.ok(searchable('abc'))
  assert.equal(navigation.debounceMs,400)
  const result = await lookup(async path=>{
    assert.ok(path.startsWith('/photon/v1/api?'))
    const params = new URL(path,'https://example.invalid').searchParams
    assert.equal(params.get('q'),'A & B')
    assert.equal(params.get('lon'),'0.01')
    assert.equal(params.get('lat'),'0.02')
    return {status:200,data:{features:[{geometry:{coordinates:start},properties:{name:'Test park',city:'West'}}]}}
  },'A & B',end)
  assert.deepEqual(result.items,[{name:'Test park, West',point:start}])
})

test('all profiles preview up to three routes without exploring or changing rewards', async()=>{
  const visited = new Set([cell(...start)])
  const saved = encode(visited)
  for (const mode of ['Driving','Walking','Cycling'] as const) {
    const {items} = await plan(async(path,body)=>{
      assert.equal(path,'/openrouteservice/v2/directions/'+navigation.profiles[mode]+'/geojson')
      assert.equal(body?.alternative_routes?.target_count,3)
      return mock(path,body)
    },start,end,mode)
    assert.deepEqual(items?.map(r=>r.path),[
      [start,end],[start,[.01,0],end],[start,[0,.02],end],
    ])
    assert.deepEqual(preview(items![1],1000),{duration:'10 min',length:'2.4 km',arrival:601000})
    assert.equal(encode(visited),saved)
  }
})

test('long trips omit alternatives and provider distance errors retry just once',async()=>{
  assert.equal(directions(start,[1,0]).alternative_routes,undefined)
  let calls = 0
  const result = await plan(async(path,body)=>{
    if (++calls === 1) return {status:400,data:{error:{code:2004}}}
    assert.equal(body?.alternative_routes,undefined)
    return mock(path,body)
  },start,end,'Walking')
  assert.equal(calls,2)
  assert.ok(result.items?.length)
})
test('empty responses, routing errors, timeouts and rate limits stay distinct',async()=>{
  const empty:Transport = async()=>({status:200,data:{features:[]}})
  assert.deepEqual((await lookup(empty,'nowhere',start)).items,[])
  assert.deepEqual((await plan(empty,start,end,'Cycling')).items,[])
  assert.match(failure(504),/timed out/)
  assert.match(failure(400,2010),/No route/)
  const limited:Transport = async()=>({status:429,data:{}})
  assert.match((await plan(limited,start,end,'Driving')).message!,/limit reached/)
})

test('duplicate shapes never pad a single option',async()=>{
  const send:Transport = async()=>({status:200,data:{features:[feature,feature,feature]}})
  assert.equal((await plan(send,start,end,'Driving')).items?.length,1)
})
