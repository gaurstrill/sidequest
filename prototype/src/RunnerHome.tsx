import {Rifts,type RiftView} from './Rifts'
import {useEffect,useRef,useState} from 'react'
import { allPaid, orders, today, type Kind } from '../../core/dispatch'
import { riftRules, dispatchConfig as rules } from '../../core/rewards.config'
import type { runner } from '../../core/progress'
import { Crest } from './Field'
import type {useJournal} from './Missions'
import './runner.css'

type Runner=ReturnType<typeof runner>
type Props=RiftView & {
  model:ReturnType<typeof useJournal>, stats:Runner, training:boolean, previous?:{from:number,to:number},
  open:boolean, map:()=>void, switchTrack:()=>void
}
function Insignia({rank}:{rank:string}) {
  return <div className="insignia" aria-label={'Rank '+rank}>
    <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor">
      <path strokeWidth="3" d="M50 4 91 24v42L50 96 9 66V24Z"/>
      <path strokeWidth="5" d="M4 36v17m92-17v17M23 71l27 18 27-18"/>
      <path fill="currentColor" d="m38 16 12-6 12 6-12 5Z"/>
    </svg>
    <b>{rank}</b>
  </div>
}

export function RunnerHome({scene,ready,status,model,stats:p,training,previous,open,map,switchTrack}:Props) {
  const panel=useRef<HTMLDialogElement>(null)
  const [selected,select]=useState<Kind>()
  const day=model.journal.dispatch??today(Date.now())
  const list=orders(day)
  const done=allPaid(day)
  const current=list.find(item=>item.kind===selected)
  const quests=()=>document.querySelector<HTMLButtonElement>('.mission-launch button')?.click()
  useEffect(()=>{
    if(open) panel.current?.showModal()
    else panel.current?.close()
  },[open])
  useEffect(()=>select(undefined),[day.date,training,open])
  function act(kind:'reportOrder'|'swap',order:Kind){
    model.dispatch({kind,order,date:day.date})
    select(undefined)
  }
  return <dialog ref={panel} className="runner-home" aria-label="Runner home" onCancel={map}>
    <header><Crest/><b>SIDEQUEST</b>
      <button onClick={()=>document.querySelector<HTMLButtonElement>('.help-button')?.click()} aria-label="How to play">?</button>
      <button onClick={map}>Map ↗</button>
    </header>
    <div className="runner-card">
      <Insignia rank={p.rank}/>
      <div>
        <small>{training?'Training · ':''}Runner · Rank {p.rank}</small>
        <h2>Level {p.level}</h2>
        <progress aria-label="Level progress" max={p.step} value={p.within}/>
        <span>{p.within} / {p.step} points · {p.step-p.within} to go</span>
      </div>
    </div>
    {!training&&previous&&<p role="status">New level scale · Level {previous.from} → {previous.to}. Your points are intact.</p>}
    <div className="runner-stats">{Object.entries(p.stats).map(([name,value])=>
      <div key={name}><b>{value}</b>{name}</div>)}</div>
    <Rifts key={String(training)} scene={scene} ready={ready} status={status} model={model} map={map} open={open}>
    <div className="dispatch-title"><h2>Dispatch</h2><span>Today · {Object.keys(day.paid).length}/3</span></div>
    <div className="orders">
      {list.map(({kind,title,goal})=>{
        const paid=day.paid[kind]
        return <button key={kind} aria-expanded={selected===kind} onClick={()=>select(selected===kind?undefined:kind)}>
          <span className="order-symbol" aria-hidden="true">{paid?'✓':kind==='Explore'?'◎':kind==='Routine'?'◷':'⌂'}</span>
          <span><small>{kind}{kind==='Explore'?' · '+day.explored+'/'+goal:''}</small>{title}</span>
          <b>{paid?'+'+paid+' RP':kind==='Indoor'?rules.reported+' RP':rules.verified+' RP'}</b>
        </button>
      })}
    </div>
    {current && <div className="order-detail">
      <b>{current.title}</b>
      {day.paid[current.kind]?<p>{day.paid[current.kind]===rules.reported?'Self-reported':'Verified'} · Paid today.</p>:<>
        <p>{current.kind==='Explore'?'Only newly cleared hexes count. Stay in safe public areas.':
          current.kind==='Routine'?'Complete an Arrive quest for verification, or check off your routine yourself.':
          'Check this off when you finish.'}</p>
        <div>
          {current.kind==='Explore'&&<button onClick={map}>Open map</button>}
          {current.kind==='Routine'&&<button onClick={quests}>Quests</button>}
          {current.kind!=='Explore'&&<button onClick={()=>act('reportOrder',current.kind)}>Done · +{rules.reported} RP</button>}
          {!day.swapped&&<button onClick={()=>act('swap',current.kind)}>Swap</button>}
        </div>
      </>}
    </div>}
    <p className="dispatch-note" role="status">{done?'Dispatch complete · +'+rules.bonus+' RP bonus paid':
      'All three +'+rules.bonus+' RP · '+(day.swapped?'Swap used':'One swap left')+' · Resets at midnight'}</p>
    <button className="next-move" onClick={()=>{
      const pending=list.filter(o=>!day.paid[o.kind])
      if(!pending.length || (selected==='Explore'&&!day.paid.Explore))return map()
      const index=pending.findIndex(o=>o.kind===selected)
      select(index===0&&pending.length===1?undefined:pending[(index+1)%pending.length].kind)
    }}>Next move <span aria-hidden="true">→</span></button>
    </Rifts>
    <nav aria-label="Runner tools">
      <button onClick={quests}>Quests</button>
      <button onClick={()=>document.querySelector<HTMLDialogElement>('dialog.profile')?.showModal()}>Profile</button>
      <button onClick={switchTrack}>{training?'Real play':'Training'}</button>
    </nav>
  </dialog>
}

export function Promotion({stats,training}:{stats:Runner,training:boolean}) {
  const previous=useRef(stats)
  const panel=useRef<HTMLDialogElement>(null)
  const [starter,setStarter]=useState(false)
  const [moment,setMoment]=useState<'rank'|'level'>()
  useEffect(()=>{
    const before=previous.current
    previous.current=stats
    if(stats.level<=before.level)return
    const rank=before.rank!==stats.rank
    setStarter(!before.stats.Power && stats.stats.Power===1)
    setMoment(rank?'rank':'level')
    const dialog=panel.current!
    dialog.showModal()
    const timer=setTimeout(()=>dialog.close(),rank?rules.rankMs:rules.levelMs)
    return ()=>clearTimeout(timer)
  },[stats.level])
  return <dialog className={'promotion '+moment} ref={panel} aria-label="Runner progress">
    <small>{training?'Training · ':''}{moment==='rank'?'Rank up':'Level up'}</small>
    <Insignia rank={stats.rank}/>
    <h2>Level {stats.level}</h2>
    {starter&&<p>Starter rift closed · +{riftRules.starter} RP</p>}
    <button onClick={()=>panel.current?.close()}>Skip</button>
  </dialog>
}
