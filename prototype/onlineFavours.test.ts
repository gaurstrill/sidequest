import test from 'node:test'
import assert from 'node:assert/strict'
import { connect,fromRow } from './src/onlineFavours.ts'
import { operations,wallet } from '../core/favours.ts'

const row={id:'one',sender:'one',helper:'two',sender_name:'Sam',helper_name:'Kim',
  title:'Coffee',place:null,deadline:null,offer:'Tea',counter:null,phase:'confirmed' as const,
  points:10,late:false,redeemed:false}

test('only the helper sees their confirmed credit and can redeem',()=>{
  const a=fromRow(row,'one'),b=fromRow(row,'two')
  assert.equal(a.peer,'Kim')
  assert.equal(b.peer,'Sam')
  assert.equal(wallet({missions:[a],respect:0},'You').points,0)
  assert.equal(wallet({missions:[b],respect:0},'You').points,10)
  assert.deepEqual(operations(b,'You'),['redeem'])
  assert.throws(()=>fromRow(row,'three'))
})

test('anonymous auth, RPC payload isolation, preview and restored wallet',async t=>{
  const calls:{path:string,body:unknown}[]=[]
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  globalThis.fetch=async(input,init)=>{
    const url=new URL(String(input))
    const path=url.pathname.split('/').pop()!
    calls.push({path,body:init?.body?JSON.parse(String(init.body)):null})
    if(path==='signup') return Response.json({user:{id:'two',is_anonymous:true},
      access_token:'synthetic',refresh_token:'synthetic',expires_in:3600,token_type:'bearer'})
    if(path==='favours') return Response.json(url.searchParams.get('offset')==='0'?[row]:[])
    if(path==='sq_preview') return Response.json('Sam')
    if(path==='sq_balance') return Response.json(20)
    if(path==='sq_send') return Response.json('test-code')
    if(path==='sq_act') return new Response(null,{status:204})
    return Response.json('Kim')
  }
  const server=connect('https://example.invalid','sb_publishable_'+'mock')
  assert.deepEqual(await server.load(),{missions:[]})
  assert.equal(await server.preview('a'.repeat(64)),'Sam')
  assert.deepEqual(calls.map(c=>c.path),['sq_preview'])
  await server.register('Kim')
  const draft={title:'Coffee',place:'Cafe',offer:'Books',hex:'local',target:[1,2],gps:[1,2],missions:[],respect:12}
  await assert.rejects(server.send({...draft,place:'1.234, 2.345'}),/coordinates/)
  await server.send(draft)
  assert.deepEqual(calls.at(-1),{path:'sq_send',body:{title:'Coffee',place:'Cafe',offer:'Books',deadline:null}})
  await server.act({kind:'favour',actor:'Alex',id:'one',operation:'redeem'})
  assert.deepEqual(calls.at(-1),{path:'sq_act',body:{fid:'one',op:'redeem',proposed:null}})
  assert.equal((await server.load()).missions[0].reward,10)
  assert.equal((await server.load()).points,20)
  await server.report('one','Spam')
  assert.deepEqual(calls.at(-1),{path:'sq_report',body:{fid:'one',reason:'Spam'}})
  await server.block('one')
  assert.deepEqual(calls.at(-1),{path:'sq_block',body:{fid:'one'}})
  assert.equal((await server.load()).nickname,'Kim')
  assert.equal(calls.filter(c=>c.path==='signup').length,1)
  await server.erase()
  assert.deepEqual(calls.slice(-2).map(c=>c.path),['sq_delete_me','logout'])
  assert.deepEqual(await server.load(),{missions:[]})
  assert.ok(!JSON.stringify(calls).match(/email|phone|gps|target|hex|respect|missions/))
})
