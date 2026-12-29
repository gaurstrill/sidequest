import test from 'node:test'
import assert from 'node:assert/strict'
import { canRestoreGps, introSeen, rememberIntro, rememberMode, watchGps } from './src/locationMode.ts'

test('first visit, return visit and preference changes leave existing progress alone',async t=>{
  const store=new Map([['sidequest.progress.v3','existing progress']])
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:(key:string)=>store.get(key),setItem:(key:string,value:string)=>store.set(key,value),
  }})
  t.after(()=>Reflect.deleteProperty(globalThis,'localStorage'))
  let state='granted', queries=0
  Object.defineProperty(navigator,'permissions',{configurable:true,value:{
    async query({name}:{name:string}){assert.equal(name,'geolocation');queries++;return {state}},
  }})
  t.after(()=>Reflect.deleteProperty(navigator,'permissions'))
  assert.equal(introSeen(),false)
  assert.equal(await canRestoreGps(),false)
  rememberIntro()
  assert.equal(introSeen(),true)
  rememberMode('simulated')
  assert.equal(await canRestoreGps(),false)
  assert.equal(queries,0)
  rememberMode('gps')
  assert.equal(await canRestoreGps(),true)
  for(state of ['denied','prompt']) assert.equal(await canRestoreGps(),false)
  state='granted'
  rememberMode('paused')
  assert.equal(await canRestoreGps(),false)
  rememberMode('gps')
  Reflect.deleteProperty(navigator,'permissions')
  assert.equal(await canRestoreGps(),false)
  rememberMode('simulated')
  assert.equal(store.get('sidequest.progress.v3'),'existing progress')
  assert.equal(introSeen(),true)
})

test('blocked, unavailable and timeout allow retry, with no late fixes after switching',t=>{
  let success:PositionCallback, error:PositionErrorCallback
  const active=new Set<number>()
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
    watchPosition(ok:PositionCallback,fail:PositionErrorCallback,options:PositionOptions) {
      assert.equal(options.enableHighAccuracy,true)
      assert.equal(options.maximumAge,0)
      assert.equal(active.size,0)
      active.add(0)
      success=ok;error=fail
      return 0
    },
    clearWatch(id:number){active.delete(id)},
  }})
  t.after(()=>Reflect.deleteProperty(navigator,'geolocation'))
  let fixes=0
  const messages:string[]=[]
  for(const code of [1,2,3]){
    const stop=watchGps(()=>fixes++,msg=>messages.push(msg))
    error!({code} as GeolocationPositionError)
    if(code===3) success!({} as GeolocationPosition)
    stop()
    success!({} as GeolocationPosition)
    error!({code} as GeolocationPositionError)
    assert.equal(active.size,0)
  }
  assert.equal(fixes,1)
  assert.equal(messages.length,3)
  assert.match(messages[0],/blocked.*settings/)
  assert.match(messages[1],/can't provide/)
  assert.match(messages[2],/Still trying/)
})

test('no storage, permissions or geolocation API fails safely',async()=>{
  assert.equal(introSeen(),false)
  rememberIntro()
  rememberMode('gps')
  assert.equal(await canRestoreGps(),false)
  let failure=''
  const stop=watchGps(()=>assert.fail(),msg=>failure=msg)
  assert.match(failure,/can't provide/)
  stop()
})
