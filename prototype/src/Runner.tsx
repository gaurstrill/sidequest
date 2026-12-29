import {useEffect,useRef,useState} from 'react'
import {riftRules,dispatchConfig as rules} from '../../core/rewards.config'
import type {runner} from '../../core/progress'
import './runner.css'
type Runner=ReturnType<typeof runner>
export function Insignia({rank}:{rank:string}) {
  return <div className="insignia" aria-label={'Rank '+rank}>
    <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor">
      <path strokeWidth="3" d="M50 4 91 24v42L50 96 9 66V24Z"/>
      <path strokeWidth="5" d="M4 36v17m92-17v17M23 71l27 18 27-18"/>
      <path fill="currentColor" d="m38 16 12-6 12 6-12 5Z"/>
    </svg>
    <b>{rank}</b>
  </div>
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
