import { useEffect, useRef, useState } from 'react'
import { Marker, type Map as LibreMap } from 'maplibre-gl'
import { distance, type Point } from '../../core/cells'
import { update, type Action, type Draft, type Journal } from '../../core/missions'
import { rewards } from '../../core/rewards.config'
import { visitRadius } from '../../core/missions.config'
import { encode, progressKey, readJournal, profile, unlocks } from '../../core/progress'
import './missions.css'
import { Icon } from './Field'

export type Position = { point?: Point, visit: boolean, reason?: string }
type Scene = { current: { map: LibreMap } | null }
const names = { visit: 'Visit a place', explore: 'Explore new hexes', manual: 'Manual' }
const starters: [Draft['type'], string][] = [
  ['explore','Explore 3 new hexes'], ['manual','Go to the gym'], ['visit','Visit a nearby park'],
]

export function useJournal(cells: Set<string>, setSaved: (ok: boolean) => void) {
  const [journal, setJournal] = useState(() => {
    try { return readJournal(localStorage.getItem(progressKey)) }
    catch { return { missions: [], respect: 0 } as Journal }
  })
  const latest = useRef(journal)
  const [award, setAward] = useState<string[]>()
  const [position, setPosition] = useState<Position>({ visit:false })
  const picking = useRef(false)
  function dispatch(action: Action | {kind:'reset'}) {
    const before = latest.current
    const after = action.kind === 'reset' ? { missions: [], respect: 0 } : update(before, action, Date.now())
    if (after === before && !(action.kind === 'reading' && action.newHexes)) return
    latest.current = after
    setJournal(after)
    const added = action.kind === 'reading' ? action.newHexes : 0
    const messages = unlocks(profile(cells.size - added, before.respect), profile(cells.size, after.respect))
    if (messages.length) setAward(messages)
    if (action.kind === 'reset') setAward(undefined)
    try {
      localStorage.setItem(progressKey, encode(cells, after))
      setSaved(true)
    } catch { setSaved(false) }
  }
  useEffect(() => {
    dispatch({kind:'tick'})
    const timer = window.setInterval(() => dispatch({kind:'tick'}),1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!award) return
    const timer = window.setTimeout(() => setAward(undefined), 3000)
    return () => clearTimeout(timer)
  }, [award])
  return { journal, dispatch, position, setPosition, picking, award }
}

function remaining(deadline: number | undefined, now: number) {
  if (!deadline) return 'No deadline'
  const seconds = Math.max(0, Math.ceil((deadline - now)/1000))
  if (seconds < 60) return seconds + 's left'
  if (seconds < 3600) return Math.ceil(seconds/60) + ' min left'
  return Math.floor(seconds/3600) + 'h ' + Math.floor(seconds%3600/60) + 'm left'
}

function range(target: Point, position: Position) {
  if (!position.point) return 'Waiting for location'
  const metres = distance(position.point,target)
  return (position.visit ? '' : 'About ') + (metres >= 1000 ? (metres/1000).toFixed(1)+' km' : Math.round(metres)+' m')
}

export function Celebration({award}: {award?: string[]}) {
  if (!award) return null
  return <div className="award" role="status" key={award.join('|')}>
    {award.map(message => <div key={message}>{message}</div>)}
  </div>
}

export function Missions({ model, scene }: {model: ReturnType<typeof useJournal>, scene: Scene}) {
  const { journal, dispatch, position, picking, award } = model
  const [page, setPage] = useState<'map'|'list'|'form'|'pick'>('map')
  const [done, setDone] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [type, setType] = useState<Draft['type']>('explore')
  const [title, setTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [goal, setGoal] = useState('3')
  const [target, setTarget] = useState<Point>()
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const pins = useRef(new Map<string,Marker>())
  const active = journal.missions.filter(m => m.status === 'active')
  const list = done ? journal.missions.filter(m => m.status !== 'active') : active
  const visits = active.some(m => m.type === 'visit')
  const hint = position.point || position.reason
    ? 'Visit missions need Excellent or Good accuracy. The current reading cannot verify a visit.'
    : 'Start exploring to verify visits with GPS.'

  useEffect(() => {
    const map = scene.current?.map
    if (!map) return
    const keep = new Set<string>()
    for (const m of journal.missions) {
      if (m.type !== 'visit' || m.status !== 'active') continue
      keep.add(m.id)
      let pin = pins.current.get(m.id)
      if (!pin) {
        const el = document.createElement('div')
        el.className = 'visit-pin'
        pin = new Marker({element:el,anchor:'bottom'}).setLngLat(m.target).addTo(map)
        pins.current.set(m.id,pin)
      }
      pin.getElement().textContent = m.title + ' · ' + range(m.target,position)
    }
    for (const [id,pin] of pins.current) {
      if (!keep.has(id)) { pin.remove(); pins.current.delete(id) }
    }
  }, [journal,position,scene])
  useEffect(() => () => { for (const pin of pins.current.values()) pin.remove() }, [])
  useEffect(() => {
    const sheet = dialog.current!
    if (page === 'form' || page === 'list') {
      sheet.showModal()
      sheet.scrollTop = 0
      setNow(Date.now())
      const timer = window.setInterval(() => setNow(Date.now()),1000)
      return () => clearInterval(timer)
    }
    sheet.close()
    const map = scene.current?.map
    if (page !== 'pick' || !map) return
    picking.current = true
    const cursor = map.getCanvas().style.cursor
    map.getCanvas().style.cursor = 'crosshair'
    const sub = map.on('click', ({ lngLat }) => {
      setTarget(lngLat.toArray())
      setPage('form')
    })
    return () => {
      picking.current = false
      sub.unsubscribe()
      map.getCanvas().style.cursor = cursor
    }
  }, [page,scene,picking])

  function start(kind: Draft['type'], text = '') {
    setType(kind); setTitle(text); setDeadline(''); setTarget(undefined)
    setGoal('3'); setError(''); setPage(kind === 'visit' && text ? 'pick' : 'form')
  }
  function add(kind: Draft['type'], text: string, date: string, total: string) {
    const common = {id:crypto.randomUUID(), title:text, deadline:date ? new Date(date).getTime() : undefined}
    let draft: Draft
    if (kind === 'visit') {
      if (!target) return setError('Choose a spot on the map first.')
      draft = {...common,type:kind,target}
    } else if (kind === 'explore') draft = {...common,type:kind,goal:Number(total)}
    else draft = {...common,type:kind}
    try {
      dispatch({kind:'create',draft,position:position.point})
      setDone(false); setPage('list')
    } catch (e) { setError((e as Error).message) }
  }
  const toast = <Celebration award={award}/>
  const open = page === 'form' || page === 'list'
  return <>
    {page === 'pick' ? <div className="pick">Tap a spot on the map <button onClick={() => setPage('form')}>Cancel</button></div> :
      <div className="mission-launch">
        {visits && !position.visit && <div>{hint}</div>}
        <button onClick={() => {setDone(false);setPage('list')}}><Icon name="missions"/>Missions{active.length > 0 && <sup>{active.length}</sup>}</button>
      </div>}
    {!open && toast}
    <dialog ref={dialog} className="missions" onCancel={() => setPage('map')} aria-label="Missions">
      {open && toast}
      <header><h2>{page === 'form' ? 'New mission' : 'Missions'}</h2>
        <button className="quiet" onClick={() => setPage(page === 'form' ? 'list' : 'map')}>{page === 'form' ? 'Back' : 'Close'}</button>
      </header>
      {page === 'form' ? <form onSubmit={e => { e.preventDefault(); add(type,title,deadline,goal) }}>
        <label>Title<input required maxLength={80} value={title} placeholder="Give your mission a name" onChange={e=>setTitle(e.target.value)}/></label>
        <label>Type<select value={type} onChange={e=>setType(e.target.value as Draft['type'])}>
          {Object.entries(names).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        {type === 'explore' && <label>New hexes<input required type="number" min="1" step="1" inputMode="numeric" value={goal} onChange={e=>setGoal(e.target.value)}/></label>}
        {type === 'visit' && <>
          <button type="button" className="quiet" onClick={()=>setPage('pick')}>{target ? 'Spot selected · Change' : 'Choose spot on map'}</button>
          <small>Get within {visitRadius} m with Excellent or Good GPS. If already inside, leave and return.</small>
        </>}
        <label>Deadline · optional, local time<input type="datetime-local" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
        {error && <p role="alert">{error}</p>}
        <button>Create mission · +{rewards[type]} RP</button>
      </form> : <>
        <div>{journal.respect} Respect Points</div>
        <nav>{['Active','Done'].map((label,i)=><button key={label} aria-pressed={done === !!i} onClick={()=>setDone(!!i)}>{label}</button>)}</nav>
        {!list.length && (done ? <p>Completed and expired missions will appear here.</p> : <>
          <h3>Ready for a small adventure?</h3><p>Pick a starter or make your own.</p>
          {starters.map(([kind,text])=><button key={kind} className="starter" onClick={()=>kind==='visit' ? start(kind,text) : add(kind,text,'','3')}>{text}<span>{kind==='visit'?'Pick spot':'Add +'}</span></button>)}
        </>)}
        {!done && visits && !position.visit && <p>{hint}</p>}
        {list.map(m=><article key={m.id}>
          <small>{names[m.type]} · {m.status === 'active' ? remaining(m.deadline,now) : m.status} {m.status !== 'expired' && '· +'+m.reward+' RP'}</small>
          <h3>{m.title}</h3>
          {m.type==='explore' && <div>{m.progress} of {m.goal} hexes<progress max={m.goal} value={m.progress}/></div>}
          {m.type==='visit' && !done && <div>{range(m.target,position)} · {m.mustLeave ? 'Leave the area and return' : 'Reach within '+visitRadius+' m'}</div>}
          <footer>{m.type==='manual' && !done && <label><input type="checkbox" checked={false} onChange={()=>dispatch({kind:'manual',id:m.id})}/> Mark complete</label>}
          <button className="quiet" aria-label={'Delete '+m.title} onClick={()=>{if(window.confirm('Delete this mission? Earned points stay in your profile.')) dispatch({kind:'delete',id:m.id})}}>Delete</button></footer>
        </article>)}
        <div className="create"><button onClick={()=>start('explore')}>+ New mission</button></div>
      </>}
    </dialog>
  </>
}
