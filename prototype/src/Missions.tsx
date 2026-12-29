import {riftReward,type Scan} from '../../core/rifts'
import { advance, dispatchPaid, type OrderAction } from '../../core/dispatch'
import { questLink } from './invites'
import { SharedPanel, useSharedFavours } from './SharedFavours'
import { ArriveCard, ArriveForm } from './Arrive'
import type { Place } from '../../core/navigation'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Marker, type Map as LibreMap } from 'maplibre-gl'
import { centre, distance, type Point } from '../../core/cells'
import { type Action, type Draft, type Journal } from '../../core/missions'
import { rewards } from '../../core/rewards.config'
import { favourConfig, questConfig, templates, visitRadius } from '../../core/missions.config'
import { runner, unlocks } from '../../core/progress'
import type { QuestRepository } from './questStorage'
import { wallet, type Player } from '../../core/favours'
import { FavourForm, FavourCard } from './Favours'
import { highlight, nearbyRoads, showHex } from './questMap'
import './missions.css'
import { Icon } from './Field'

export type Position = { point?: Point, visit: boolean, reason?: string }
type Scene = { current: { map: LibreMap } | null }
const names = { visit: 'Visit a place', explore: 'Explore new hexes', manual: 'Manual' }
const safety='Stay on public roads. Never enter private or restricted areas. Swap any unsafe or unreachable hex.'

export function useJournal(cells:Set<string>,setSaved:(ok:boolean)=>void,initial:Journal,repository:QuestRepository) {
  const [journal,setJournal]=useState(()=>advance(initial,{kind:'tick'},Date.now()))
  const latest = useRef(journal)
  const [award, setAward] = useState<string[]>()
  const [position, setPosition] = useState<Position>({ visit:false })
  const picking = useRef(false)
  function dispatch(action: Action | Scan | OrderAction | {kind:'reset'}) {
    const before = latest.current
    const after = action.kind === 'reset' ? advance({missions:[],respect:0},{kind:'tick'},Date.now()) : advance(before, action, Date.now())
    if (after === before && !(action.kind === 'reading' && action.newHexes)) return
    latest.current = after
    setJournal(after)
    const added = action.kind === 'reading' ? action.newHexes : 0
    const sameDay=before.dispatch?.date===after.dispatch?.date
    const daily=dispatchPaid(after.dispatch)-(sameDay?dispatchPaid(before.dispatch):0)
    const messages = unlocks(runner(cells.size - added, before), runner(cells.size, after),daily,riftReward(before.rifts,after.rifts))
    for (const m of after.missions) {
      if (m.type==='favour' && m.reached && before.missions.some(old=>old.id===m.id && old.type==='favour' && !old.reached))
        messages.push('For '+m.sender+' · '+m.helper+' reached the hex for '+m.title)
      if (m.type==='arrive' && m.last && before.missions.some(old=>old.id===m.id && old.type==='arrive' && old.last!==m.last))
        messages.push('Quest passed! '+m.title+' · '+(m.selfReported?'Self-reported':'GPS-verified'))
    }
    if (action.kind==='favour' && action.operation==='confirm') {
      const f=after.missions.find(m=>m.id===action.id)
      const prior=before.missions.find(m=>m.id===action.id)
      if (f?.type==='favour' && f.phase==='confirmed' && prior?.status==='active')
        messages.push('Quest passed! '+f.helper+' earned '+f.reward+' Connection Points and an IOU')
    }
    if (messages.length) setAward(previous=>
      previous?.some(isPass) && !messages.some(isPass) ? previous : messages)
    if (action.kind === 'reset') setAward(undefined)
    try {
      repository.save(cells,after)
      setSaved(true)
    } catch { setSaved(false) }
    return after
  }
  useEffect(() => {
    if(initial!==latest.current) {
      try { repository.save(cells,latest.current) } catch { setSaved(false) }
    }
    dispatch({kind:'tick'})
    const timer = window.setInterval(() => dispatch({kind:'tick'}),1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!award) return
    const timer = window.setTimeout(() => setAward(undefined), questConfig.passedMs)
    return () => clearTimeout(timer)
  }, [award])
  const remote=useSharedFavours(repository.favours)
  return { remote,server:repository.favours, journal, cells, dispatch, position, setPosition, picking, award }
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

const isPass=(message:string)=>message.startsWith('Quest passed')

export function Celebration({award}: {award?: string[]}) {
  if (!award) return null
  if (award.some(isPass)) return <div className="quest-passed" role="status">
    <div><Icon name="missions"/><strong>Quest passed</strong>
      {award.map(message=><span key={message}>{message.replace('Quest passed! ','')}</span>)}
    </div>
  </div>
  return <div className="award" role="status" key={award.join('|')}>
    {award.map(message => <div key={message}>{message}</div>)}
  </div>
}

export function Missions({ model, scene, ready, onPick }: {onPick:()=>void,ready:boolean, model: ReturnType<typeof useJournal>, scene: Scene}) {
  const { journal, dispatch, position, picking, award } = model
  const [place,choose]=useState<Place>()
  const [choosing,setChoosing]=useState(false)
  const [page, setPage] = useState<'map'|'list'|'form'|'pick'|'new'|'explore'|'favour'|'arrive'>(model.server && questLink(location.hash)?'list':'map')
  const [tab,setTab]=useState<'Active'|'Done'|'IOUs'>('Active')
  const [actor,setActor]=useState<Player>('You')
  const picker={place,choose,near:position.point??scene.current?.map.getCenter().toArray(),pick:()=>setChoosing(true)}
  useEffect(()=>{if (page==='map'||page==='new') choose(undefined)},[page])
  const sent=()=>{choose(undefined);setTab('Active');setPage('list')}
  const done=tab==='Done'
  const remote=model.remote
  const [local,setLocal]=useState(false)
  const shared=model.server && !local ? remote : undefined
  const simulator=!shared
  const synced=shared?.missions??[]
  const balance=wallet(simulator?journal:{missions:synced,respect:0},actor)
  const [now, setNow] = useState(Date.now)
  const [type, setType] = useState<Draft['type']>('explore')
  const [title, setTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [goal, setGoal] = useState(String(questConfig.goals[0]))
  const [busy,setBusy]=useState(false)
  const request=useRef<AbortController|null>(null)
  const current=useRef(position)
  current.current=position
  const [target, setTarget] = useState<Point>()
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const pins = useRef(new Map<string,Marker>())
  const visible=!simulator?[...synced,...journal.missions.filter(m=>m.type!=='favour')]:
    journal.missions.filter(m=>actor==='You'||m.type==='favour')
  const active = visible.filter(m => m.status === 'active')
  const list = tab==='IOUs' ? balance.ious : done ? visible.filter(m => m.status !== 'active') : active
  const visits = active.some(m => m.type === 'visit')
  const hint = position.point || position.reason
    ? 'Visit missions need Excellent or Good accuracy. The current reading cannot verify a visit.'
    : 'A GPS fix is needed to verify visits.'

  useEffect(() => {
    const map = scene.current?.map
    if (!map) return
    const keep = new Set<string>()
    for (const m of journal.missions) {
      if (m.status!=='active') continue
      const destination=m.type==='visit'||m.type==='arrive'?m.target:
        m.type==='favour'?m.hex && centre(m.hex):m.mystery && centre(m.mystery)
      if (!destination) continue
      keep.add(m.id)
      let pin = pins.current.get(m.id)
      if (!pin) {
        const el = document.createElement('div')
        el.className = 'visit-pin'
        pin = new Marker({element:el,anchor:'bottom'}).setLngLat(destination).addTo(map)
        pins.current.set(m.id,pin)
      }
      pin.setLngLat(destination)
      pin.getElement().textContent = m.title + ' · ' + range(destination,position)
    }
    for (const [id,pin] of pins.current) {
      if (!keep.has(id)) { pin.remove(); pins.current.delete(id) }
    }
  }, [journal,position,scene,ready])
  useEffect(()=>{
    const map=scene.current?.map
    if (!map || !ready) return
    const ids=journal.missions.flatMap(m=>m.status!=='active'?[]:
      m.type==='favour' && m.hex?[m.hex]:m.type==='explore' && m.mystery?[m.mystery]:[])
    highlight(map,ids)
  },[scene,journal,ready])
  useEffect(()=>()=>request.current?.abort(),[page])
  useEffect(() => () => { for (const pin of pins.current.values()) pin.remove() }, [])
  useEffect(() => {
    const sheet = dialog.current!
    if(choosing||page==='pick') onPick()
    if (page==='map') setActor('You')
    setBusy(false)
    setError('')
    if (!choosing && page !== 'map' && page !== 'pick') {
      sheet.showModal()
      sheet.scrollTop = 0
      setNow(Date.now())
      const timer = window.setInterval(() => setNow(Date.now()),1000)
      return () => clearInterval(timer)
    }
    sheet.close()
    const map = scene.current?.map
    if ((!choosing && page !== 'pick') || !map) return
    picking.current = true
    const cursor = map.getCanvas().style.cursor
    map.getCanvas().style.cursor = 'crosshair'
    const sub = map.on('click', ({ lngLat }) => {
      if (choosing) {
        choose({point:lngLat.toArray(),name:'Map pin'})
        setChoosing(false)
        return
      }
      setTarget(lngLat.toArray())
      setPage('form')
    })
    return () => {
      picking.current = false
      sub.unsubscribe()
      map.getCanvas().style.cursor = cursor
    }
  }, [page,scene,picking,choosing])

  function start(kind: Draft['type'], text = '') {
    setType(kind); setTitle(text); setDeadline(''); setTarget(undefined)
    setGoal(String(questConfig.goals[0])); setError(''); setPage(kind === 'visit' && text ? 'pick' : 'form')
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
      setTab('Active'); setPage('list')
    } catch (e) { setError((e as Error).message) }
  }
  async function mystery(swapId?:string) {
    const map=scene.current?.map
    if (!map || !ready || !position.point) return setError('Wait for a location fix, then try again.')
    const controller=new AbortController()
    request.current=controller
    setBusy(true);setError('')
    try {
      const roads=await nearbyRoads(map,position.point,controller.signal)
      if(controller.signal.aborted || !current.current.point) return
      const id=swapId ?? crypto.randomUUID()
      const after=dispatch({kind:'mystery',id,swap:!!swapId,origin:current.current.point,
        explored:model.cells,roads,random:Math.random()})
      const quest=after?.missions.find(m=>m.id===id)
      if(quest?.status==='active' && quest.type==='explore' && quest.mystery) {
        setPage('map')
        onPick();showHex(map,quest.mystery)
      }
    } catch(e) {
      if(!controller.signal.aborted) setError((e as Error).message)
    } finally { if(!controller.signal.aborted) setBusy(false) }
  }
  useEffect(()=>{
    if (remote.notice || remote.error || remote.invite) dialog.current?.scrollTo(0,0)
  },[remote.notice,remote.error,remote.invite])
  const toast = <Celebration award={award}/>
  const open = !choosing && page!=='map' && page!=='pick'
  const heading={arrive:"New Arrive quest",favour:'New favour',map:'Quests',list:'Quests',form:'Personal mission',pick:'Choose spot',new:'New quest',explore:'Explore'}
  const feedback=busy ? <p role="status">Checking nearby walking roads…</p> : error && <p role="alert">{error}</p>
  return <>
    {choosing || page === 'pick' ? <div className="pick">Tap a spot on the map <button onClick={() => choosing?setChoosing(false):setPage('form')}>Cancel</button></div> :
      <div className="mission-launch">
        {visits && !position.visit && <div>{hint}</div>}
        <button onClick={() => {setTab('Active');setPage('list')}}><Icon name="missions"/>Quests{active.length > 0 && <sup>{active.length}</sup>}</button>
      </div>}
    {!open && award && createPortal(toast,document.body)}
    <dialog ref={dialog} className="missions" onCancel={() => setPage('map')} aria-label="Quests">
      {open && toast}
      <header><h2>{heading[page]}</h2>
        <button className="quiet" onClick={()=>setPage(page==='list'?'map':page==='new'?'list':'new')}>{page==='list'?'Close':'Back'}</button>
      </header>
      {page==='new' ? <div className="quest-types">
        {Object.values(templates).map(t=><button key={t.name} className="starter" disabled={(actor==='Alex' && t.name!=='Favour')}
          onClick={()=>{choose(undefined);setPage(t.name==='Favour'?'favour':t.name==='Arrive'?'arrive':'explore')}}>
          <Icon name={t.name==='Explore'?'missions':t.name==='Arrive'?'locate':'profile'}/>
          <div><b>{t.name}</b><small>{t.description}</small></div>
          <span>{actor==='Alex' && t.name!=='Favour'?'You only':'Choose ›'}</span>
        </button>)}
        {actor==='You' && <button className="quiet" onClick={()=>start('manual')}>Personal mission</button>}
      </div> : page==='favour' ? shared && !shared.nickname?<SharedPanel shared={shared}/>:
        <FavourForm actor={actor} shared={shared} dispatch={dispatch} picker={picker} sent={sent}/> :
        page==='arrive'?<ArriveForm picker={picker} dispatch={dispatch} sent={sent}/> : page==='explore' ? <div className="explore-choice">
        <h3>Clear new hexes</h3>
        <p>Choose a goal to start. Only newly explored hexes count.</p>
        <nav>{questConfig.goals.map(n=><button disabled={busy} key={n} onClick={()=>{
          dispatch({kind:'explore',id:crypto.randomUUID(),goal:n})
          setTab('Active');setPage('list')
        }}>{n} hexes</button>)}</nav>
        <small>Each quest earns {rewards.explore} RP.</small>
        <h3>Mystery hex</h3>
        <p>Explore a highlighted hex {questConfig.mystery.minMetres}–{questConfig.mystery.maxMetres} m away.</p>
        <p>{safety}</p>
        <button disabled={busy} onClick={()=>mystery()}>Find a mystery hex</button>
        {feedback}
      </div> : page === 'form' ? <form onSubmit={e => { e.preventDefault(); add(type,title,deadline,goal) }}>
        <label>Title<input required maxLength={questConfig.titleLimit} value={title} placeholder="Give your mission a name" onChange={e=>setTitle(e.target.value)}/></label>
        <label>Type<select value={type} onChange={e=>setType(e.target.value as Draft['type'])}>
          {Object.entries(names).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        {type === 'explore' && <label>New hexes<select value={goal} onChange={e=>setGoal(e.target.value)}>{questConfig.goals.map(n=><option key={n}>{n}</option>)}</select></label>}
        {type === 'visit' && <>
          <button type="button" className="quiet" onClick={()=>setPage('pick')}>{target ? 'Spot selected · Change' : 'Choose spot on map'}</button>
          <small>Get within {visitRadius} m with Excellent or Good GPS. If already inside, leave and return.</small>
        </>}
        <label>Deadline · optional, local time<input type="datetime-local" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
        {error && <p role="alert">{error}</p>}
        <button>Create mission · +{rewards[type]} RP</button>
      </form> : <>
        {shared && <SharedPanel shared={shared}/>}
        {model.server && import.meta.env.DEV && <button className="quiet" onClick={()=>{
          setActor('You');setLocal(!local);setTab('Active')
        }}>{local?'Use online Favours':'Use local players'}</button>}
        {simulator && <div className="players">Playing as:
          {favourConfig.players.map(player=><button key={player} aria-pressed={player===actor}
            onClick={()=>{setActor(player);setTab('Active');setError('')}}>{player}</button>)}</div>}
        <div className="quest-balance"><b>{shared?.points??balance.points} Connection Points</b>
          {actor==='You' && <small>{journal.respect} Respect Points</small>}</div>
        <nav>{(['Active','Done','IOUs'] as const).map(label=><button key={label} aria-pressed={tab===label}
          onClick={()=>setTab(label)}>{label}</button>)}</nav>
        {!list.length && <p>{tab==='IOUs'?'Confirmed favours you helped with will appear here.':done?
          'Closed quests will appear here.':actor==='Alex'?'No active favours. Ask for a hand.':'Ready for a small adventure? Start with three new hexes.'}</p>}
        {feedback}
        {tab==='Active' && visits && !position.visit && <p>{hint}</p>}
        {list.map(m=>m.type==='arrive'?<ArriveCard key={m.id} m={m} now={now} dispatch={dispatch}
          weak={!position.visit && !!position.reason}/>:m.type==='favour' ? <FavourCard key={actor+m.id} f={m} actor={actor} shared={shared}
          show={hex=>{onPick();if(scene.current)showHex(scene.current.map,hex);setPage('map')}}
          dispatch={shared?.dispatch??dispatch} now={now} iou={tab==='IOUs'}/> : <article key={m.id}>
          <small>{names[m.type]} · {m.status === 'active' ? remaining(m.deadline,now) : m.status} {m.status !== 'expired' && '· +'+m.reward+' RP'}</small>
          <h3>{m.title}</h3>
          {m.status==='active' && m.mystery ? <>
            <div>{range(centre(m.mystery),position)} · Explore the highlighted hex</div>
            <small>{safety}</small>
            <nav><button onClick={()=>{onPick();if(scene.current)showHex(scene.current.map,m.mystery!);setPage('map')}}>Show on map</button>
            <button disabled={busy} className="quiet" onClick={()=>mystery(m.id)}>Swap</button></nav>
          </> : m.type==='explore' && <div>{m.progress} of {m.goal} hexes<progress max={m.goal} value={m.progress}/></div>}
          {m.status==='active' && m.type==='visit' && <div>{range(m.target,position)} · {m.mustLeave ? 'Leave the area and return' : 'Reach within '+visitRadius+' m'}</div>}
          <footer>{m.type==='manual' && !done && <label><input type="checkbox" checked={false} onChange={()=>dispatch({kind:'manual',id:m.id})}/> Mark complete</label>}
          <button className="quiet" aria-label={'Delete '+m.title} onClick={()=>{if(window.confirm('Delete this quest? Earned points stay in your profile.')) dispatch({kind:'delete',id:m.id})}}>Delete</button></footer>
        </article>)}
        <div className="create"><button onClick={()=>setPage('new')}>+ New quest</button></div>
      </>}
    </dialog>
  </>
}
