import { useEffect, useRef } from 'react'
import { Crest } from './Field'
import { rememberIntro, type Mode } from './locationMode'
import './intro.css'

type Props={
  first:boolean
  saved:boolean
  online:boolean
  choose:(mode:Mode)=>void
}

export function Intro({first,saved,online,choose}:Props) {
  const dialog=useRef<HTMLDialogElement>(null)
  const info=useRef<HTMLButtonElement>(null)
  function open(){
    dialog.current?.showModal()
    rememberIntro()
  }
  useEffect(()=>{if(first) open()},[first])
  function select(mode:Mode){
    dialog.current?.close()
    choose(mode)
  }
  return <>
    <button ref={info} className="help-button" aria-label="How to play" title="How to play"
      aria-haspopup="dialog" onClick={open}>
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>
      </svg>
    </button>
    <dialog ref={dialog} className="intro" aria-labelledby="intro-title" onClose={()=>info.current?.focus()}>
      <header><Crest/><b>SIDEQUEST</b>
        <button aria-label="Close help" onClick={()=>dialog.current?.close()}>×</button>
      </header>
      <h2 id="intro-title">Your city is now a game</h2>
      <ol>
        <li><b>Move</b> · Walk to clear the fog and earn XP.</li>
        <li><b>Quest</b> · Explore new areas, reach places or do favours.</li>
        <li><b>Level up</b> · Earn points, badges and IOUs.</li>
      </ol>
      <button className="primary" onClick={()=>select('gps')}>Use my location</button>
      <button onClick={()=>select('simulated')}>Try Training</button>
      <p>{saved?(online?'Your map progress stays in this browser.':'Your progress stays in this browser.'):'Progress can’t be saved in this browser.'} Map tiles load from OpenFreeMap.</p>
      {online && <p>Online Favours, Connection Points and IOUs sync with Supabase.</p>}
      <details>
        <summary>How to play</summary>
        <p>In Training, tap the map or hold an arrow key to move. Open Training to adjust speed and accuracy. Training has its own progress.</p>
        <p>Choose Quests → New quest. For a local Favour, switch between You and Alex to play both sides. Alex is a pretend second player.</p>
        <p>Keep the app open to explore and record arrivals.</p>
      </details>
    </dialog>
  </>
}
