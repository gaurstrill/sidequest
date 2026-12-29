import { theme, themes, selectTheme, subscribe, type Theme } from './routeTheme'
import { useRef, useSyncExternalStore } from 'react'
import type { runner } from '../../core/progress'
import { progression, rewards } from '../../core/rewards.config'
import { Icon } from './Field'
import { Celebration } from './Missions'
import './profile.css'

const symbols = {
  first: 'M5 20V3l7 2 7-2v10l-7 2-7-2',
  scout: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2 6-6 2 2-6Z',
  pathfinder: 'M2 19 9 5l4 8 3-5 6 11ZM6 11l3 2 2-2',
  promise: 'M4 12l5 5L20 6M13 17l2 2 7-8',
  reliable: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
}

type Props = { p:ReturnType<typeof runner>, training:boolean, award?: string[], reset: () => void }
export function Profile({ p, training, award, reset }: Props) {
  const selected = useSyncExternalStore(subscribe,()=>theme)
  const panel = useRef<HTMLDialogElement>(null)
  const {hexes:count,respect}=p
  const earned = p.collection.filter(b => b.earned).length
  return <>
    <button className="profile-link" onClick={() => panel.current?.showModal()}>
      <Icon name="profile"/>Profile
    </button>
    <dialog className="profile" ref={panel} aria-label="Profile">
      <Celebration award={award}/>
      <header><h2>{training?'Training':'Runner'} · Rank {p.rank}</h2><button onClick={() => panel.current?.close()}>Close</button></header>
      <fieldset className="theme-switch"><legend>Theme</legend>
        {(Object.keys(themes) as Theme[]).map(name=>{
          const p=themes[name]
          return <button key={name} type="button" aria-pressed={selected===name} onClick={()=>selectTheme(name)}>
            <span aria-hidden="true" style={{background:p.surface}}>
              {[p.grass,p.ice,p.respect].map(color=><i key={color} style={{background:color}}/>)}
            </span>{name}
          </button>
        })}
      </fieldset>
      <div className="level-card">
        <div><small>Hexes explored: {count}</small><h2>Level {p.level}</h2></div>
        <progress value={p.within} max={p.step} aria-label="Level progress"/>
        <div>{p.step-p.within} more points to level {p.level+1}</div>
      </div>
      <div className="balances">
        <div>Exploration XP<b>{p.xp}</b></div>
        <div>Respect<b>{respect}</b></div>
        <div>Connection<b>{p.connections}</b></div>
      </div>
      <p>Each new hex earns {progression.xpPerHex} XP. Visit missions earn {rewards.visit} RP, Explore quests earn {rewards.explore} RP, and manual missions earn {rewards.manual} RP. XP, Respect and Connection Points add up to {p.total}. This level costs {p.step} points. Each next level costs {progression.stepIncrease} more.</p>
      <h3>Runner stats</h3>
      <p>Scout · {p.stats.Scout} new hexes<br/>Discipline · {p.stats.Discipline} arrivals<br/>Bond · {p.stats.Bond} confirmed Favours<br/>Power · {p.stats.Power} rifts closed</p>
      <h3>Badges <small>{earned} of {p.collection.length} earned</small></h3>
      <ul>{p.collection.map(b => <li key={b.id} className={b.earned ? 'earned' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[b.id]}/></svg>
        <div><b>{b.name}</b><small>{b.metric === 'hexes' ? 'Explore '+b.goal+(b.goal===1?' hex':' hexes') : 'Earn '+b.goal+' Respect Points'}</small></div>
        <span>{b.earned ? '✓ Earned' : b.value+' / '+b.goal}</span>
      </li>)}</ul>
      <button className="wipe" onClick={reset}>Delete my data</button>
    </dialog>
  </>
}
