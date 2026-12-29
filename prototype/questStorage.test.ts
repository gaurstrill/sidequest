import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProgress,saveProgress } from './src/questStorage.ts'
import { legacyKey,progressKey,encode } from '../core/progress.ts'
import { cell } from '../core/cells.ts'

test('migration writes v3 before deleting v2, survives failed writes and never resurrects deleted quests',()=>{
  const old=encode([cell(0,0)],{missions:[{id:'a',type:'manual',title:'Test',progress:0,
    status:'active',mustLeave:false,reward:5}],respect:20})
  const values=new Map([[legacyKey,old]])
  let full=true
  const store={
    getItem:(k:string)=>values.get(k)??null,
    setItem(k:string,v:string){if(full)throw Error('quota');values.set(k,v)},
    removeItem(k:string){assert.ok(values.has(progressKey));values.delete(k)},
  }
  const result=loadProgress(()=>store,1)
  assert.equal(result.saved,false)
  assert.equal(result.journal.respect,20)
  assert.equal(values.get(legacyKey),old)
  full=false
  assert.equal(loadProgress(()=>store,2).journal.missions.length,1)
  assert.ok(!values.has(legacyKey))
  values.set(legacyKey,old)
  saveProgress(store,encode([]))
  assert.deepEqual(loadProgress(()=>store,3).journal,{missions:[],respect:0})
  assert.ok(!values.has(legacyKey))
})

test('Training stays separate from existing real progress and reset clears both',async()=>{
  const {trainingRepository,trainingKey,clearProgress}=await import('./src/questStorage.ts')
  const id=cell(1,2)
  const values=new Map([[progressKey,JSON.stringify({hexes:[id],level:5,respect:100,missions:[]})]])
  const store={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>{values.delete(k)}}
  const train=trainingRepository(()=>store)
  const real=loadProgress(()=>store,1)
  assert.equal(real.previousLevel,5)
  assert.deepEqual([...real.cells],[id])
  assert.equal(train.load(1).cells.size,0)
  train.save(new Set([cell(2,3)]),{missions:[],respect:999,
    rifts:{date:'2026-01-02',power:2,slots:{E:{closed:true}}}})
  assert.equal(train.load(1).journal.rifts?.power,2)
  assert.equal(loadProgress(()=>store,1).journal.rifts,undefined)
  assert.equal(train.load(1).journal.respect,999)
  assert.equal(loadProgress(()=>store,1).journal.respect,100)
  assert.ok(values.has(trainingKey))
  clearProgress(store)
  assert.equal(values.size,0)
  assert.equal(train.load(1).journal.respect,0)
  assert.equal(train.load(1).journal.rifts,undefined)
  assert.equal(loadProgress(()=>store,1).cells.size,0)
})
