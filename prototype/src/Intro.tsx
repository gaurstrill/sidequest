import { daylight } from '../../core/rifts'
import { useEffect, useRef } from 'react'
import { Crest } from './Field'

import {ui} from './ui.config'
import './intro.css'

type Props={
  welcome?:boolean
  awakened:boolean
  rank:string
  close:()=>void
  saved:boolean
  online:boolean
}

export function Intro({welcome,awakened,rank,close,saved,online}:Props) {
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  return <>
    <dialog ref={dialog} className="intro" onCancel={e=>{e.preventDefault();if(!welcome)close()}} aria-labelledby="intro-title">
      <header><Crest/><b>SIDEQUEST</b>
        {!welcome&&<button aria-label="Close help" onClick={close}>×</button>}
      </header>
      <h2 id="intro-title">You are Rank {rank}.</h2>
      {awakened?<p>Open Rifts in Quests. Enter a marked hex and meet its exploration goal before midnight.</p>:<ol>
        <li>Walk to clear the fog and earn XP.</li>
        <li>Your first accurate reading closes a starter rift right where you are.</li>
        <li>Level 2 unlocks on a fresh save. Check Quests for nearby rifts.</li>
      </ol>}
      {!daylight(Date.now())&&<p>Rifts open at 6 am. You can still explore.</p>}
      <p>Don't enter private or unsafe areas.</p>
      <p>{saved?(online?'Your map progress stays in this browser.':'Your progress stays in this browser.'):'Progress can’t be saved in this browser.'} Map tiles load from OpenFreeMap.</p>
      {online && <p>Online Favours, Connection Points and IOUs sync with Supabase.</p>}
      {welcome?<><p>Sidequest will request your location when you continue. You can decline and try simulation from {ui.showDevButton?'Dev':'Me → Settings'}.</p>
        <button className="primary" onClick={close}>Continue to GPS</button></>:<>
      <h3>How to play</h3>
        <p>In Training, tap the map or hold an arrow key to move. Adjust speed in Me → Settings. Training has its own progress.</p>
        <p>Choose Quests → New quest. For a Training Favour, switch between You and Alex to play both sides. Alex is a pretend second player.</p>
        <p>Keep the app open to explore and record arrivals.</p>

      </>}
    </dialog>
  </>
}
