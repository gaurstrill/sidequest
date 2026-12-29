import { useEffect, useRef, useState } from 'react'
import { Marker, type GeoJSONSource, type Map as LibreMap } from 'maplibre-gl'
import type { Point } from '../../core/cells'
import { advance, bearing, begin, canReroute, guidanceInfo, position, simulatedFix, type Reading } from '../../core/guidance'
import { navigation as config } from '../../core/navigation.config'
import { preview, type Mode, type Provider, type Route } from '../../core/navigation'
import { guidanceTheme, palette } from './routeTheme'

import './guidance.css'

export type Trip = {route:Route,mode:Mode,end:Point}
export type Feed = {
  latest?:Reading
  receive?:(fix?:Reading)=>void
  simulate?:(point:Point)=>void
  guide?:(direction?:number)=>void
}
type Props = {trip:Trip,feed:Feed,map:LibreMap,api:Provider,speed:{current:number},stop:()=>void}
const arrows = ['←','→','↰','↱','↖','↗','↑','⟳','⟳','↶','⚑','↑','↖','↗']

function screenLock() {
  let disposed=false, lock:WakeLockSentinel|undefined
  async function acquire() {
    if (!navigator.wakeLock || document.hidden || (lock && !lock.released)) return
    try {
      const next=await navigator.wakeLock.request('screen')
      if (disposed) await next.release()
      else lock=next
    } catch { /* Battery settings and permissions can prevent screen locks. */ }
  }
  void acquire()
  document.addEventListener('visibilitychange',acquire)
  return ()=>{
    disposed=true
    document.removeEventListener('visibilitychange',acquire)
    void lock?.release()
  }
}

export function Guidance({trip,feed,map,api,speed,stop}:Props) {
  const [state,setState]=useState(()=>begin(trip.route))
  const current=useRef(state)
  const [now,setNow]=useState(Date.now)
  const [request,setRequest]=useState<'idle'|'pending'|'failed'>('idle')
  const [running,setRunning]=useState(false)
  const [compact,collapse]=useState(false)
  const [wrong,setWrong]=useState(false)
  const footer=useRef<HTMLDivElement>(null)
  const list=useRef<HTMLDialogElement>(null)
  const {course,along,paused}=state
  const {turn,toTurn,metres,seconds,atRoadEnd}=guidanceInfo(state)
  const next=course.steps[turn], then=course.steps[turn+1]
  const info=preview({...course.route,metres,seconds},now)
  const eta=new Date(info.arrival).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  const controller=useRef<AbortController|null>(null)

  function update(value:typeof state) {
    current.current=value
    setState(value)
  }

  useEffect(()=>{
    const bar=footer.current!
    const root=map.getContainer().parentElement!
    const observer=new ResizeObserver(()=>root.style.setProperty('--footer-height',bar.offsetHeight+'px'))
    observer.observe(bar)
    const restore=guidanceTheme(map)
    const pin=new Marker({color:palette.route,scale:.8}).setLngLat(trip.end).addTo(map)
    pin.getElement().classList.add('guide-pin')
    const release=screenLock()
    const path=trip.route.path
    feed.guide?.(bearing(path[0],path[1]))
    const timer=setInterval(()=>setNow(Date.now()),config.clockMs)
    feed.receive=fix=>{
      const g=current.current
      if (!fix) return update({...g,off:0,precise:false,paused:'GPS unavailable · Turns paused.'})
      const result=advance(g,fix,trip.mode,trip.end)
      if (result.arrived) return stop()
      update(result)
    }
    feed.receive(feed.latest)
    return ()=>{
      controller.current?.abort()
      feed.receive=undefined
      clearInterval(timer)
      observer.disconnect()
      root.style.removeProperty('--footer-height')
      release()
      pin.remove()
      restore()
      feed.guide?.()
    }
  },[map,feed,trip])

  useEffect(()=>{
    const split=course.lengths.findIndex(m=>m>along)
    const p=position(course,along)
    const path=course.route.path
    const parts=split<0 ? [path,[]] : [[...path.slice(0,split),p],[p,...path.slice(split)]]
    map.getSource<GeoJSONSource>('guidance')?.setData({
      type:'FeatureCollection',features:parts.map((coordinates,i)=>({
        type:'Feature' as const,properties:{past:i===0},geometry:{type:'LineString' as const,coordinates},
      })).filter(f=>f.geometry.coordinates.length>1),
    })
  },[map,course,along])

  async function reroute() {
    const g=current.current, fix=feed.latest, time=Date.now()
    if (!fix || controller.current || !canReroute(g,time)) return
    const abort=new AbortController()
    controller.current=abort
    update({...g,lastRequest:time})
    setRequest('pending')
    try {
      const routes=await api.routes(fix.point,trip.end,trip.mode,abort.signal)
      if (abort.signal.aborted) return
      const route=routes.find(r=>r.steps?.length)
      if (!route) throw Error()
      const latest=feed.latest
      if (latest && current.current.off) {
        update(advance(begin(route,time),latest,trip.mode,trip.end))
        setWrong(false)
      }
      setRequest('idle')
    } catch {
      if (!abort.signal.aborted) setRequest('failed')
    } finally { controller.current=null }
  }

  useEffect(()=>{
    if (request==='idle' && canReroute(state,Date.now())) void reroute()
    if (request==='failed' && !state.off && state.precise) setRequest('idle')
  },[state,now,request])

  useEffect(()=>{
    if (!running || !feed.simulate) return
    const timer=setInterval(()=>{
      const g=current.current
      feed.simulate?.(simulatedFix(g,speed.current,wrong,feed.latest?.point,trip.end))
    },config.simulationMs)
    return ()=>clearInterval(timer)
  },[running,feed,speed,wrong])

  return <div className="guiding">
    <div className="trip-footer" ref={footer}>
    <button className="trip-fold" aria-expanded={!compact} onClick={()=>collapse(!compact)}>
      <span>{compact?next.instruction:'Navigation'}</span>{compact?'⌃':'⌄'}
    </button>
    <div hidden={compact}>
    <button className="turn-banner"  onClick={()=>list.current?.showModal()} aria-label="Show all steps">
      <span className="arrow" aria-hidden="true">{arrows[next.type] ?? '•'}</span>
      <span><strong>{preview({...course.route,metres:atRoadEnd ? metres : toTurn},now).length}</strong>
        <b>{atRoadEnd ? 'Road ends before the destination' : next.instruction}</b>
        {atRoadEnd && <small>Straight-line distance to the pin</small>}
        {next.road && <span>{next.road}</span>}
        {then && <small>Then · {then.instruction}</small>}
      </span>
    </button>
    <dialog ref={list} aria-label="Route steps">
      <button onClick={()=>list.current?.close()}>Back to map</button>
      <ol>{course.steps.map((step,i)=><li key={i} aria-current={i===turn?'step':undefined}>
        {step.instruction}</li>)}</ol>
    </dialog>
      {paused && <div role="status">{paused}</div>}
      {request==='pending' && <div role="status">Finding a new route…</div>}
      {request==='failed' && <div role="alert">Reroute failed. Keeping your route.
        <button disabled={!canReroute(state,now)} onClick={reroute}>Retry</button></div>}
      {import.meta.env.DEV && feed.simulate && <div className="drive-tools">
        <button onClick={()=>setRunning(!running)}>{running?'Pause':'Follow route'}</button>
        <button aria-pressed={wrong} onClick={()=>{setWrong(!wrong);setRunning(true)}}>{wrong?'Return':'Wrong turn'}</button>
      </div>}
      <div className="trip-stats">
        <span>{atRoadEnd ? "—" : eta}<small>Arrival</small></span>
        <span>{atRoadEnd ? "—" : info.duration}<small>Time left</small></span>
        <span>{info.length}<small>Distance left</small></span>
        <button onClick={stop}>Stop</button>
      </div>
      <small>Without live traffic · may take longer · © <a href="https://openrouteservice.org/">openrouteservice.org</a> by HeiGIT</small>
    </div></div>
  </div>
}
