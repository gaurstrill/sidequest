import test from 'node:test'
import assert from 'node:assert/strict'
import { themes, readTheme, attachTheme, selectTheme, previewTheme, guidanceTheme, theme } from './src/routeTheme.ts'

function luminance(hex:string) {
  return hex.slice(1,7).match(/../g)!.reduce((l,p,i)=>{
    const v=parseInt(p,16)/255
    return l+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  },0)
}
function contrast(a:string,b:string) {
  const x=luminance(a)+.05,y=luminance(b)+.05
  return Math.max(x/y,y/x)
}
test('theme choice survives reload and inaccessible or unknown preferences default to Classic',()=>{
  for(const name of ['Classic','Sunset','unknown',null])
    assert.equal(readTheme(()=>({getItem:()=>name})),name==='Sunset'?'Sunset':'Classic')
  assert.equal(readTheme(()=>{throw Error()}),'Classic')
})
test('both palettes supply all colour roles with readable text and route strokes',()=>{
  assert.deepEqual(Object.keys(themes.Classic),Object.keys(themes.Sunset))
  for(const p of Object.values(themes)){
    for(const color of Object.values(p)) assert.match(color,/^#(?:[a-f0-9]{4}|[a-f0-9]{6}|[a-f0-9]{8})$/i)
    for(const [a,b] of [[p.levelText,p.levelCard],[p.text,p.surface],[p.muted,p.panel],[p.ink,p.grass],[p.error,p.danger],
      [p.white,p.selected],[p.grass,p.tile],[p.white,p.stop],[p.grass,p.levelCard]])
      assert.ok(contrast(a,b)>=4.5,a+' on '+b)
    for(const [a,b] of [[p.selected,p.white],[p.other,p.white],[p.route,p.casing],[p.controlEdge,p.tile]])
      assert.ok(contrast(a,b)>=3)
  }
})

test('theme changes preserve progress and route source in every mode, including session-only changes',t=>{
  const progress=JSON.stringify({hexes:['fixture'],xp:1,missions:[{progress:1}]})
  const store=new Map([['sidequest.progress.v2',progress]])
  let blocked=false
  const storage={
    getItem:(key:string)=>store.get(key)??null,
    setItem:(key:string,value:string)=>{
      if (blocked) throw Error('not available')
      store.set(key,value)
    },
  }
  const globals={
    document:{documentElement:{dataset:{},style:{setProperty(){}}}},
    localStorage:storage, matchMedia:()=>({matches:blocked}),
  }
  for (const [key,value] of Object.entries(globals)) {
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>original ? Object.defineProperty(globalThis,key,original) : Reflect.deleteProperty(globalThis,key))
  }
  const paint=new Map<string,unknown>()
  const layers=new Set(['exploration','navigation-selected'])
  let source:unknown
  let detach=()=>{}
  const map={
    getStyle:()=>({layers:[{id:'land',type:'background'},{id:'roads',type:'line','source-layer':'transportation'}]}),
    on:(_:string,off:()=>void)=>{detach=off},
    getLayer:(id:string)=>layers.has(id),
    setPaintProperty:(id:string,name:string,value:unknown)=>paint.set(id+'/'+name,value),
    addLayer:({id}:{id:string})=>layers.add(id),
    removeLayer:(id:string)=>layers.delete(id),
    addSource:(_:string,data:unknown)=>{source=data},
    removeSource:()=>{source=undefined},
  } as unknown as Parameters<typeof attachTheme>[0]
  attachTheme(map)
  const classicRoads=paint.get('roads/line-color')
  assert.equal(paint.get('land/background-color'),'#95b3b0')
  selectTheme('Sunset')
  assert.equal(readTheme(()=>storage),'Sunset')
  assert.equal(paint.get('land/background-color'),themes.Sunset.land)
  const close=previewTheme(map)
  selectTheme('Classic')
  assert.equal(paint.get('navigation-selected/line-color'),themes.Classic.selected)
  assert.equal(paint.get('exploration/raster-opacity'),0)
  close()
  assert.deepEqual(paint.get('roads/line-color'),classicRoads)
  const stop=guidanceTheme(map)
  const route=source
  blocked=true
  selectTheme('Sunset')
  assert.equal(theme,'Sunset')
  assert.equal(readTheme(()=>storage),'Classic')
  assert.equal(paint.get('guidance/line-color'),themes.Sunset.route)
  assert.deepEqual(paint.get('guidance/line-color-transition'),{duration:0})
  assert.equal(source,route)
  assert.equal(store.get('sidequest.progress.v2'),progress)
  selectTheme('Classic')
  stop()
  detach()
})
