import { useEffect, useState } from 'react'
import { type Arrive, windowState } from '../../core/arrive'
import { arriveConfig as config, visitRadius, questConfig } from '../../core/missions.config'
import { rewards } from '../../core/rewards.config'
import { searchable, type Place } from '../../core/navigation'
import { navigation } from '../../core/navigation.config'
import type { Point } from '../../core/cells'
import type { Action } from '../../core/missions'
import { provider } from './Navigation'

export type Picker = {place?:Place, choose:(place?:Place)=>void, pick:()=>void, near?:Point}
export function Destination({place,choose,pick,near}:Picker) {
  const search=import.meta.env.DEV && import.meta.env.SQ_ROUTES
  const [text,setText]=useState('')
  const [results,setResults]=useState<Place[]>([])
  const [message,setMessage]=useState('')
  const [origin]=useState(near)
  const start=origin??near
  useEffect(()=>{
    setResults([]);setMessage('')
    if (!search || place || !searchable(text)) return
    if (!start) return setMessage('Waiting for location. You can still pick on the map.')
    const controller=new AbortController()
    const timer=setTimeout(async()=>{
      try {
        const items=await provider.search(text,start,controller.signal)
        if (!controller.signal.aborted) {
          setResults(items)
          if (!items.length) setMessage('No places found.')
        }
      } catch(e) { if (!controller.signal.aborted) setMessage((e as Error).message) }
    },navigation.debounceMs)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[text,place,start])
  return <div className="destination-field">
    {search?<label>Place · required<input placeholder="Search nearby" value={place?.name??text}
      onFocus={e=>e.target.select()} maxLength={navigation.maximumQuery} onChange={e=>{choose(undefined);setText(e.target.value)}}/></label>:<p>Place · {place?.name??"Pick a point on the map"}</p>}
    {message && <small role="status">{message}</small>}
    {results.map((p,i)=><button type="button" key={i} onClick={()=>choose(p)}>{p.name}</button>)}
    <button type="button" className="quiet" onClick={pick}>{place?'Change on map':'Pick on map'}</button>
    {search && <small>© <a href="https://openrouteservice.org/" target="_blank" rel="noreferrer">openrouteservice.org</a> by HeiGIT | Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small>}
  </div>
}

type Dispatch={dispatch:(a:Action)=>void}
export function ArriveForm({picker,dispatch,sent}:Dispatch & {picker:Picker,sent:()=>void}) {
  const [title,setTitle]=useState<string>(config.quickPicks[0])
  const [days,setDays]=useState<number[]>([...config.defaults.days])
  const [goal,setGoal]=useState<number>(config.defaults.goal)
  const [error,setError]=useState('')
  return <form onSubmit={e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    if (!picker.place) return setError('Choose a place.')
    try {
      dispatch({kind:'schedule',draft:{id:crypto.randomUUID(),title,days,goal,
        place:picker.place.name,target:picker.place.point,start:String(fields.get('start')),end:String(fields.get('end'))}})
      sent()
    } catch(e){setError((e as Error).message)}
  }}>
    <p>Keep Sidequest open to detect arrival within {visitRadius} m.</p>
    <div className="quick-picks">{config.quickPicks.map(p=><button type="button" key={p}
      aria-pressed={p===title} onClick={()=>setTitle(p==='Custom'?'':p)}>{p}</button>)}</div>
    <label>Name<input required maxLength={questConfig.titleLimit} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <Destination {...picker}/>
    <div className="week">{[1,2,3,4,5,6,0].map(d=><button type="button" key={d} aria-pressed={days.includes(d)}
      onClick={()=>{
        const next=days.includes(d)?days.filter(n=>n!==d):[...days,d]
        if(next.length){setDays(next);setGoal(Math.min(next.length,goal))}
      }}>{config.days[d]}</button>)}</div>
    <div className="quick-picks">
      <label>From<input name="start" type="time" required defaultValue={config.defaults.start}/></label>
      <label>Until<input name="end" type="time" required defaultValue={config.defaults.end}/></label>
    </div>
    <label>Weekly goal<select value={goal} onChange={e=>setGoal(Number(e.target.value))}>
      {days.map((_,i)=><option key={i} value={i+1}>{i+1} per week</option>)}
    </select></label>
    <small>Local time · +{rewards.arrive} RP per verified day. Up to {config.dailyCap} quests can earn points each day, including bonuses.
      Reach your goal with at least half verified for +{rewards.weekly} RP.</small>
    {error && <p role="alert">{error}</p>}
    <button disabled={!picker.place}>Create Arrive quest</button>
  </form>
}

export function ArriveCard({m,now,weak,dispatch}:Dispatch & {m:Arrive,now:number,weak:boolean}) {
  const {done,open}=windowState(m,now)
  return <article>
    <small>Arrive · {m.days.map(d=>config.days[d]).join(' ')} · {m.start}–{m.end}</small>
    <h3>{m.title}</h3><div>{m.place}</div>
    <b>{m.count} of {m.goal} this week</b><progress value={m.count} max={m.goal}/>
    <small>{m.verified} GPS-verified · {m.count-m.verified} Self-reported {m.bonus && '· Weekly bonus earned'}</small>
    {done?<b>Today · {m.selfReported?'Self-reported':'GPS-verified'}</b>:open&&weak?
      <><small>Weak GPS. Self-report for weekly progress only.</small>
      <button onClick={()=>dispatch({kind:'report',id:m.id,weak})}>I'm here</button></>:
      <small>Keep the app open within {visitRadius} m during your window.</small>}
    <footer><button className="quiet" onClick={()=>{if(confirm('Delete this quest? Earned points stay.')) dispatch({kind:'delete',id:m.id})}}>Delete</button></footer>
  </article>
}
