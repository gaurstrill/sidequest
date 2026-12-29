import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Map as LibreMap } from 'maplibre-gl'
import { centre, distance } from '../../core/cells'
import { daylight, tiers, type Tier } from '../../core/rifts'
import { riftRules } from '../../core/rewards.config'
import { glowRifts, nearbyRoads, showHex } from './questMap'
import type { useJournal } from './Missions'

export type RiftView={
  scene:{current:{map:LibreMap}|null}, ready:boolean, status:string
}
type Props=RiftView & {children:ReactNode,model:ReturnType<typeof useJournal>,map:()=>void,open:boolean}

export function Rifts({children,scene,ready,status,model,map,open}:Props) {
  const {journal,position,cells,dispatch}=model
  const r=journal.rifts
  const [light,setLight]=useState(()=>daylight(Date.now()))
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const request=useRef<AbortController | undefined>(undefined)
  const latest=useRef(position)
  latest.current=position
  const attempted=useRef<string | undefined>(undefined)
  const [expanded,expand]=useState(false)
  const slots=r?.slots
  const missing=tiers.some(t=>!slots?.[t])
  const date=r?.date
  const hasPoint=!!position.point
  useEffect(()=>{
    const check=()=>setLight(daylight(Date.now()))
    const timer=setInterval(check,1000)
    document.addEventListener('visibilitychange',check)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)}
  },[])
  useEffect(()=>{
    attempted.current=undefined
    setBusy(false)
    setMessage('')
    return ()=>request.current?.abort()
  },[date,light])
  const targets=tiers.flatMap(tier=>{
    const s=slots?.[tier]
    return s&&'hex' in s?[{tier,hex:s.hex}]:[]
  })
  const targetKey=targets.map(t=>t.tier+t.hex).join()
  useEffect(()=>{
    const view=scene.current
    if(!view||!ready||!light||!daylight(Date.now()))return
    return glowRifts(view.map,targets)
  },[scene,ready,targetKey,light])

  async function search(swap?:Tier) {
    const view=scene.current
    if(!view||!ready||!r||!position.point||!daylight(Date.now())||busy)return
    const controller=new AbortController()
    request.current=controller
    setBusy(true)
    setMessage('')
    try {
      const roads=await nearbyRoads(view.map,position.point,controller.signal)
      const origin=latest.current.point
      if(!origin||controller.signal.aborted||!daylight(Date.now()))return
      const result=dispatch({kind:'scan',origin,date:r.date,roads,explored:cells,random:Math.random(),swap})
      if(!result)setMessage(swap?'No replacement found. Swap kept.':'No more eligible roads found here.')
    } catch {
      if(!controller.signal.aborted)setMessage('Road data unavailable. Try again.')
    } finally {
      if(!controller.signal.aborted)setBusy(false)
    }
  }
  useEffect(()=>{
    if(!light||!open||!date||!ready||!hasPoint||!missing||attempted.current===date)return
    attempted.current=date
    expand(true)
    void search()
  },[date,light,hasPoint,ready,open,missing])

  if(!light)return <><p className="rift-note">Rifts are hidden until 6 am.</p>{children}</>
  if(!r)return <><p className="rift-note">Starter rift · One qualifying reading closes it. {status}</p>{children}</>
  function show(hex:string){
    if(!scene.current||!daylight(Date.now()))return
    map()
    showHex(scene.current.map,hex)
  }
  return <><div className="rifts">
    <button className="rift-toggle" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
      <b>Rifts · {targets.length} open</b><span>{expanded?'Daily orders ↩':'Show +'}</span>
    </button>
    {expanded&&<>
      <p>Enter the target and explore the listed number of new hexes, including it. Rifts close at midnight. Don't enter private or unsafe areas.</p>
      {tiers.map(tier=>{
        const s=slots?.[tier]
        if(!s)return null
        if('closed' in s)return <p key={tier}>{tier} · Closed · +{riftRules.bands[tier].reward} RP</p>
        const metres=position.point?Math.round(distance(position.point,centre(s.hex))):undefined
        return <div key={tier} className="rift-row">
          <button onClick={()=>show(s.hex)}>
            <b>{tier} · {metres===undefined?'Show on map':metres+' m'} · {riftRules.bands[tier].reward} RP</b>
            <small>{s.entered?'Entered':'Enter hex'} · {s.count}/{s.goal} new</small>
          </button>
          <button disabled={!hasPoint||busy||s.swapped||!ready} onClick={()=>search(tier)}>{s.swapped?'Swapped':'Swap'}</button>
        </div>
      })}
      <p role="status">{!hasPoint?'Open Map and start GPS or Training.':!ready?'Waiting for road data.':busy?'Checking roads…':message}</p>
      {missing&&<button disabled={!ready||busy||!hasPoint} onClick={()=>search()}>Check nearby roads</button>}
    </>}
  </div>
  {expanded?<button className="next-move" onClick={()=>targets.length?show(targets[0].hex):expand(false)}>Next move →</button>:children}</>
}
