import { theme, themes, selectTheme, subscribe, type Theme } from './routeTheme'
import { type ReactNode, useSyncExternalStore } from 'react'
import type { runner } from '../../core/progress'
import { progression, rewards } from '../../core/rewards.config'
import { Insignia } from './Runner'
import { wallet } from '../../core/favours'
import { FavourCard } from './Favours'
import type {Go} from './screens'
import type { useJournal } from './Missions'
import './profile.css'

const symbols = {
  first: 'M5 20V3l7 2 7-2v10l-7 2-7-2',
  scout: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2 6-6 2 2-6Z',
  pathfinder: 'M2 19 9 5l4 8 3-5 6 11ZM6 11l3 2 2-2',
  promise: 'M4 12l5 5L20 6M13 17l2 2 7-8',
  reliable: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
}

type Props={ p:ReturnType<typeof runner>, training:boolean, model:ReturnType<typeof useJournal>,
  go:Go, settings:boolean, play:ReactNode,sound:boolean,toggle:()=>void,reset:()=>void, previous?:{from:number,to:number} }
export function Profile({p,training,model,go,settings,play,sound,toggle,reset,previous}:Props){
  const selected=useSyncExternalStore(subscribe,()=>theme)
  const earned=p.collection.filter(b=>b.earned).length
  const ious=wallet(model.journal,'You').ious
  const online=wallet({missions:model.remote.missions,respect:0},'You').ious
  const units=['hex','arrival','confirmed Favour','rift']
  return <dialog open className="profile screen" aria-label={settings?'Settings':'Me'} key={String(settings)}>
    {settings?<><header><h2>Settings</h2><button onClick={()=>history.back()}>Back</button></header>
      <h3>Play</h3>
      {play}
      <fieldset className="theme-switch"><legend>Appearance</legend>
        {(Object.keys(themes) as Theme[]).map(name=>{
          const p=themes[name]
          return <button key={name} type="button" aria-pressed={selected===name} onClick={()=>selectTheme(name)}>
            <span aria-hidden="true" style={{background:p.surface}}>
              {[p.grass,p.ice,p.respect].map(color=><i key={color} style={{background:color}}/>)}
            </span>{name}
          </button>
        })}
      </fieldset>

      <button className="line" role="switch" aria-checked={sound} onClick={toggle}>Sound <b>{sound?'On':'Off'}</b></button>
      <h3>Help</h3>
      <button className="line" onClick={()=>go('settings','help')}>How to play <span>›</span></button>
      <details><summary>How points work</summary>
        <p>Each new hex earns {progression.xpPerHex} XP. Visit and Explore pay {rewards.visit} RP. Manual missions pay {rewards.manual} RP. Bond counts confirmed Favours on both sides. Only the helper earns {rewards.favour} Connection Points and an IOU.</p>
        <p>Your XP, Respect and Connection Points total {p.total}. This level costs {p.step} points. The next costs {progression.stepIncrease} more.</p>
      </details>
      <h3>Privacy</h3>
      <p>This browser saves explored hex IDs, active destinations, quests and rewards. Training is separate. No GPS history or routes are saved. OpenFreeMap receives requests for map tiles.{model.server&&' Online Favours, Connection Points and IOUs sync with Supabase.'}</p>
      <button className="wipe" onClick={reset}>Delete my data</button>
      <h3>About</h3><p>Sidequest · Prototype · Build {import.meta.env.SQ_VERSION}<br/>OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors</p>
    </>:<>
      <header><h2>Me</h2><button aria-label="Settings" onClick={()=>go('settings')}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M10 2h4l.7 2.6 2.1.9 2.4-1.3 2.6 3-1.4 2.3.7 1.9 2 1-.7 3.5-2.4.4-1.3 1.9.4 2.1-3.4 1.5-1.7-1.9h-3l-1.7 1.9-3.4-1.5.4-2.1-1.3-1.9-2.4-.4-.7-3.5 2-1 .7-1.9-1.4-2.3 2.6-3 2.4 1.3 2.1-.9Z"/><circle cx="12" cy="12" r="3.4"/>
        </svg>
      </button></header>
      <div className="runner-card"><Insignia rank={p.rank}/><div>
        <small>{training?'Training':'Runner'} · Rank {p.rank}</small>
        <h2>Level {p.level}</h2><progress value={p.within} max={p.step} aria-label="Level progress"/>
        <small>{p.within} / {p.step} points · {p.step-p.within} to go</small>
      </div></div>
      {!training&&previous&&<p>New level scale · Level {previous.from} → {previous.to}. Your points are intact.</p>}
      <div className="totals">{p.xp} XP · {p.respect} Respect · {p.connections} Connection Points</div>
      <div className="stats">{Object.entries(p.stats).map(([key,n],i)=><div key={key}><b>{key}</b>
        <small>{n} {i===0&&n!==1?'hexes':units[i]+(n===1?'':'s')}{i===3?' closed':''}</small></div>)}</div>
      <h3>Badges <small>{earned} of {p.collection.length} earned</small></h3>
      <ul>{p.collection.map(b => <li key={b.id} className={b.earned ? 'earned' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[b.id]}/></svg>
        <div><b>{b.name}</b><small>{b.metric === 'hexes' ? 'Explore '+b.goal+(b.goal===1?' hex':' hexes') : 'Earn '+b.goal+' Respect Points'}</small></div>
        <span>{b.earned ? '✓ Earned' : b.value+' / '+b.goal}</span>
      </li>)}</ul>

      <h3>IOUs</h3>
      {!ious.length&&!online.length&&<p>Help someone with a Favour to earn an IOU.</p>}
      {[...ious,...online].map(f=><FavourCard key={f.id} f={f} actor="You" now={Date.now()} iou show={()=>{}}
        dispatch={online.includes(f)?model.remote.dispatch:model.dispatch}/>)}
    </>}
  </dialog>
}
