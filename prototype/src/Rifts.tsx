import { useEffect, useRef, useState } from 'react'
import type { Map as LibreMap } from 'maplibre-gl'
import { centre, distance } from '../../core/cells'
import { daylight, tiers, type Tier } from '../../core/rifts'
import { riftRules } from '../../core/rewards.config'
import { glowRifts, loadedRoads, nearbyRoads, showHex } from './questMap'
import type { useJournal } from './Missions'

type RiftView={
  scene:{current:{map:LibreMap}|null}, ready:boolean
}
type Props=RiftView & {detail?:string,select:(id?:string)=>void,model:ReturnType<typeof useJournal>,map:()=>void}

export function Rifts({detail,select,scene,ready,model,map}:Props) {
  const {journal,position,cells,dispatch}=model
  const r=journal.rifts
  const [light,setLight]=useState(()=>daylight(Date.now()))
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const request=useRef<AbortController | undefined>(undefined)
  const latest=useRef(position)
  latest.current=position
  const attempted=useRef<string | undefined>(undefined)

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
    if(!light||!date||!ready||!hasPoint||!missing||attempted.current===date)return
    attempted.current=date

    void search()
  },[date,light,hasPoint,ready,missing])

  // Retry missing tiers when more tiles arrive, without moving the camera.
  useEffect(()=>{
    const map=scene.current?.map
    if(!map||!ready||!light||!missing||!date||!hasPoint||busy)return
    const sub=map.on('idle',()=>{
      const origin=latest.current.point
      if(!origin||!daylight(Date.now()))return
      try{
        const roads=loadedRoads(map)
        if(dispatch({kind:'scan',origin,date,roads,explored:cells,random:Math.random()}))setMessage('')
      }catch{setMessage('Road data unavailable.')}
    })
    return ()=>sub.unsubscribe()
  },[scene,ready,light,missing,date,hasPoint,busy,cells])

  if(!light)return <p>Rifts are hidden until 6 am.</p>
  if(!r)return <p>Start GPS or Training to find your first rift.</p>
  return <>
    {tiers.map(tier=>{
      const s=slots?.[tier]
      if(!s)return null
      const id='rift'+tier
      const name=tier+'-rank rift'
      const reward=riftRules.bands[tier].reward+' RP'
      if('closed' in s)return <p key={tier}>{name} · Closed · +{reward}</p>
      const range=position.point?Math.round(distance(position.point,centre(s.hex)))+' m':'Distance unavailable'
      return <div key={tier}>
        <button className="item" aria-expanded={detail===id} onClick={()=>select(detail===id?undefined:id)}>
          <i>{tier}</i><span>{name}<small>{range} · {reward}</small></span>
        </button>
        {detail===id&&<article>
          <b>{s.entered?'Entered':'Enter this hex'} · {s.count}/{s.goal} new hexes</b>
          <p>Explore {s.goal} new {s.goal===1?'hex':'hexes'}, including this one, before midnight. Don't enter private or unsafe areas.</p>
          <nav><button onClick={()=>{
            if(!scene.current||!daylight(Date.now()))return
            map()
            showHex(scene.current.map,s.hex)
          }}>Show on map</button>
          <button disabled={!hasPoint||busy||s.swapped||!ready} onClick={()=>search(tier)}>{s.swapped?'Swapped':'Swap'}</button></nav>
        </article>}
      </div>
    })}
    {(!hasPoint||!ready||busy||message||missing)&&<p role="status">{!hasPoint?'Waiting for location.':!ready?'Waiting for road data.':busy?'Checking roads…':message||(missing?'No other eligible roads nearby.':'')}</p>}
  </>
}
