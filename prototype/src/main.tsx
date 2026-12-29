import {daylight} from '../../core/rifts'
import { Promotion } from './Runner'
import {today} from '../../core/dispatch'
import {centre} from '../../core/cells'
import type {Place} from '../../core/navigation'
import {actionCard} from './action'
import {showHex} from './questMap'
import {useScreens} from './screens'
import { Intro } from './Intro'
import { openingMode, blocked, rememberIntro, watchGps, type Mode, unavailable } from './locationMode'
import { questLink } from './invites'
import { connect } from './onlineFavours'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Map, MercatorCoordinate, setWorkerUrl, AttributionControl, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { evaluate, type Tracking } from '../../core/accuracy'
import { confirmation } from '../../core/accuracy.config'
import { clearProgress, deviceQuests, trainingRepository } from './questStorage'
import { explore, type Fix } from '../../core/exploration'
import { attachFog, type Location } from './fog'

import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { applyInterface, attachTheme } from './routeTheme'
import { Crest, Icon } from './Field'
import { runner } from '../../core/progress'
import { Profile } from './Profile'
import { Missions, useJournal } from './Missions'
import type { Feed } from './Guidance'
import { Navigation } from './Navigation'
import { createPlayer } from './player'

import './game.css'
import './tabs.css'
import './glass.css'
import {Signal,type SignalState} from './Signal'
import {ui} from './ui.config'

// Bundle the module worker explicitly so it survives Vite dependency optimisation.
applyInterface()
setWorkerUrl(workerUrl)

const server=import.meta.env.SQ_PUBLIC
const trainingStore=trainingRepository(()=>localStorage)
const repository={...deviceQuests,favours:server?connect(server.url,server.key):undefined}

if(server) window.addEventListener('hashchange',()=>{if(questLink(location.hash)) location.reload()})
const invitation=!!server && questLink(location.hash)

function LastFix({ time }: { time: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return <p>Last usable position · {Math.max(0, Math.floor((now - time) / 1000))} s ago</p>
}

function App() {
  const container = useRef<HTMLDivElement>(null)
  const [initial] = useState(()=>deviceQuests.load(Date.now()))
  const [practice]=useState(()=>trainingStore.load(Date.now()))
  const [training,setTraining]=useState(false)
  const {view,go}=useScreens(!!invitation)
  const [compact,collapse]=useState(false)
  const [trackingId,track]=useState<string>()
  const [clock,setClock]=useState(Date.now)
  const [sound,setSound]=useState(()=>{try{return localStorage.getItem('sidequest.sound')==='on'}catch{return false}})
  const audio=useRef<AudioContext|null>(null)
  const routeTo=useRef<{current?:(place:Place)=>void}>({}).current
  useEffect(()=>{
    const timer=setInterval(()=>setClock(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[])
  const [previous,setPrevious]=useState(()=>{
    const from=initial.previousLevel
    const to=runner(initial.cells.size,initial.journal).level
    return from && from!==to ? {from,to} : undefined
  })
  const cells=training?practice.cells:initial.cells
  const count=cells.size
  const visibleCells=useRef(cells)
  visibleCells.current=cells
  const [mode,setMode]=useState<Mode>(openingMode)
  const [first,setFirst]=useState(mode==='paused')
  const [signal,setSignal]=useState<SignalState>('Finding')
  const simulate=mode==='simulated'
  const [status, setStatus] = useState('Exploration paused.')
  const [saved, setSaved] = useState(initial.saved&&practice.saved)
  const real=useJournal(initial.cells,setSaved,initial.journal,repository)
  const practiceModel=useJournal(practice.cells,setSaved,practice.journal,trainingStore)
  const model=training?practiceModel:real
  const [hasFix, setHasFix] = useState(false)
  const [quality, setQuality] = useState('Accuracy pending')
  const [retained, setRetained] = useState<number>()
  const [retry, setRetry] = useState(false)
  const restart = useRef<(() => void) | null>(null)
  const speed = useRef(5)
  const alex=useRef(false)
  function chooseMode(next:Mode) {
    if(next!=='paused') setTraining(next==='simulated')
    if(mode===next && next==='gps') restart.current?.()
    if(mode!==next) alex.current=false
    setMode(next)
  }
  function finishIntro(){
    rememberIntro()
    setFirst(false)
    chooseMode('gps')
  }
  useEffect(()=>{
    if(view.detail==='simulation'){
      const control=document.getElementById('simulation')
      control?.scrollIntoView({block:'start'})
      control?.focus({preventScroll:true})
    }
  },[view])
  const simulatedAccuracy = useRef(10)
  const sample = useRef<(() => void) | null>(null)
  const tracking = useRef<Tracking>({})
  const [mapStatus, setMapStatus] = useState('Loading map…')
  const [mapError, setMapError] = useState('')
  const feed = useRef<Feed>({})
  const planning = useRef(false)
  const player = useRef<ReturnType<typeof createPlayer> | null>(null)
  type Scene = { map: Map, fog?: ReturnType<typeof attachFog>, location?: Location }
  const scene = useRef<Scene | null>(null)

  useEffect(() => {
    let map: Map
    try {
      map = new Map({
      container: container.current!,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [-0.128, 51.508], zoom: 15, minZoom: 2, maxZoom: 20, // Trafalgar Square
      renderWorldCopies: false, maxPitch: 0,
      attributionControl: false,
      })
    } catch {
      setMapStatus('')
      setMapError('Map failed to start. Check WebGL support and reload.')
      return
    }
    const timeout = window.setTimeout(() => {
      setMapStatus('Map is taking too long. Check your connection and reload.')
    }, 20000)
    map.on('error', ({ error }) => {
      console.error(error)
      setMapError('Map data failed to load. Check your connection and reload.')
    })
    map.once('load', () => {
      window.clearTimeout(timeout)
      setMapStatus('')
    })
    map.addControl(new AttributionControl({ compact: false }), 'bottom-right')
    map.on('rotate',()=>map.getContainer().classList.toggle('rotated',Math.abs(map.getBearing())>.01))
    map.addControl(new NavigationControl({ showCompass: true }), 'top-right')
    const view: Scene = { map }
    scene.current = view
    map.once('style.load', () => {
      attachTheme(map)
      view.fog = attachFog(map, visibleCells.current)
      view.fog.locate(view.location)
    })
    return () => {
      window.clearTimeout(timeout)
      scene.current = null
      map.remove()
    }
  }, [])

  useEffect(()=>scene.current?.fog?.useCells(cells),[cells])

  useEffect(() => {
    model.setPosition({visit:false})
    setSignal('Finding')
    setQuality('Accuracy pending')
    setRetry(false)
    setRetained(undefined)
    tracking.current = {}
    setHasFix(false)
    if (mode==='paused' || !scene.current) {
      setStatus('Exploration paused.')
      return
    }
    const view = scene.current
    const { map } = view
    let previous: Fix | undefined
    const marker = createPlayer(map, location => {
      view.location = location
      view.fog?.locate(location)
    }, () => planning.current)
    player.current = marker

    feed.current = {guide:marker.guide}
    const fail = (message: string) => {
      feed.current.latest=undefined
      feed.current.receive?.(undefined)
      model.setPosition(old => ({...old, visit:false, reason:message}))
      previous = undefined
      tracking.current = { ...tracking.current, streak: undefined }
      setRetained(tracking.current.last?.time)
      setQuality('Accuracy unavailable')
      setSignal(message===blocked?'Blocked':'Lost')
      collapse(false)
      setStatus(message)
      setRetry(true)
    }
    const move = (longitude: number, latitude: number, accuracy: number, time = Date.now()) => {
      if (simulate && alex.current) {
        const {visit}=evaluate({},longitude,latitude,time,accuracy)
        model.dispatch({kind:'alex',point:[longitude,latitude],visit})
        setStatus(visit?'Alex · Checking favour hexes only.':'Alex needs Excellent or Good GPS.')
        previous=undefined
        return
      }
      const result = evaluate(tracking.current, longitude, latitude, time, accuracy)
      if (result.stale) return
      tracking.current = result.state
      const step = explore(previous, result, [longitude, latitude])
      previous = step.previous
      const { rule, state, unlock: id } = result
      if (!rule) return fail(unavailable)
      feed.current.latest={point:[longitude,latitude],accuracy,time}
      feed.current.receive?.(feed.current.latest)
      setRetry(false)
      const metres = Math.round(accuracy)
      setSignal({level:rule.level,metres})
      setQuality(`${rule.level} accuracy · ±${metres} m`)
      setRetained(result.show ? undefined : state.last?.time)
      if (rule.position === 'hidden') {
        setStatus(`Location is too inaccurate to use (±${metres} m).`)
      } else if (rule.position === 'provisional') {
        setStatus(`Approximate location (±${metres} m). Areas won't unlock until accuracy improves. Try moving outdoors or using a phone.`)
      } else if (state.streak && !id) {
        setStatus(`Approximate location · Confirming hex ${state.streak.count}/${confirmation.count}`)
      } else {
        setStatus(simulate ? 'Tap the map or hold arrow keys to move.' : 'Exploring')
      }
      model.setPosition(old => ({
        point: result.show ? [longitude,latitude] : old.point, visit:result.visit, reason:rule.level,
      }))
      if (result.show) {
        setHasFix(true)
        marker.move([longitude, latitude], accuracy, rule.position !== 'precise')
      }
      const added = step.ids.filter(hex => !cells.has(hex))
      if (added.length) {
        added.forEach(hex => cells.add(hex))
        view.fog?.reveal(added)
      }
      model.dispatch({kind:'reading', point:[longitude,latitude], visit:result.visit, unlocked:id, newHexes:added.length, added})
    }

    if (simulate) {
      setStatus('Tap the map or hold arrow keys to start.')
      const targets={You:map.getCenter().toArray(),Alex:map.getCenter().toArray()}
      const actor=()=>alex.current?'Alex':'You'
      const send = (lng: number, lat: number) => {
        targets[actor()] = [lng, lat]
        move(lng, lat, simulatedAccuracy.current)
      }
      feed.current.simulate = point=>send(...point)
      sample.current = () => send(...targets[actor()])
      if(!model.journal.rifts && daylight(Date.now()))sample.current()
      map.keyboard.disable()
      let timer: number | undefined
      function stop() {
        window.clearInterval(timer)
        timer = undefined
      }
      const keys = (event: KeyboardEvent) => {
        if (planning.current || model.picking.current || document.querySelector('dialog[open]') || event.target instanceof HTMLSelectElement || event.altKey || event.metaKey || event.ctrlKey || !event.key.startsWith('Arrow')) return
        event.preventDefault()
        if (event.repeat) return
        stop()
        const advance = () => {
          if (planning.current) return stop()
          const target=targets[actor()]
          const p = map.project(target)
          const step = speed.current / 3.6 * MercatorCoordinate.fromLngLat(target).meterInMercatorCoordinateUnits() * 512 * 2 ** map.getZoom()
          if (event.key === 'ArrowUp') p.y -= step
          if (event.key === 'ArrowDown') p.y += step
          if (event.key === 'ArrowRight') p.x += step
          if (event.key === 'ArrowLeft') p.x -= step
          const next = map.unproject(p).wrap()
          send(next.lng, next.lat)
        }
        advance()
        timer = window.setInterval(advance, 1000)
      }
      window.addEventListener('keyup', stop)
      window.addEventListener('blur', stop)
      window.addEventListener('keydown', keys)
      const clicks = map.on('click', ({ lngLat }) => { if (!planning.current && !model.picking.current) send(lngLat.lng, lngLat.lat) })
      map.getCanvas().style.cursor = 'crosshair'
      return () => {
        sample.current = null
        window.removeEventListener('keydown', keys)
        map.keyboard.enable()
        stop()
        window.removeEventListener('keyup', stop)
        window.removeEventListener('blur', stop)
        clicks.unsubscribe()
        map.getCanvas().style.cursor = ''
        marker.remove()
      }
    }

    let stop:(()=>void)|undefined
    const start = () => {
      stop?.()
      setRetry(false)
      setSignal('Finding')
      setQuality('Accuracy pending')
      setStatus('Finding your location…')
      stop=watchGps(({ coords, timestamp }) => {
        move(coords.longitude, coords.latitude, coords.accuracy, timestamp)
      },fail)
    }
    restart.current = start
    start()
    return () => {
      restart.current = null
      stop?.()
      marker.remove()
    }
  }, [mode, cells])

  const stats = runner(count,model.journal,training?undefined:real.remote)
  const switchTrack=()=>{
    if(training)chooseMode('gps')
    else chooseMode('simulated')
  }
  const me=view.page==='me'||view.page==='settings'
  const picking=view.page==='pick'||view.detail==='picking'
  const shown=view.page==='map'||picking
  const card=actionCard({quests:[...model.remote.missions,...model.journal.missions],
    day:model.journal.dispatch??today(clock),rifts:model.journal.rifts,point:model.position.point,
    failure:retry&&!simulate?(signal==='Blocked'?'Location blocked':'Location unavailable'):undefined,
    off:mode==='paused',weak:!hasFix||!model.position.visit,now:clock,tracking:trackingId,status:hasFix&&!model.position.visit&&status==='Exploring'?'Approximate location. Waiting for better GPS.':status})
  function act(){
    if(card.kind==='off'||card.kind==='error')chooseMode('gps')
    else if(card.kind==='rift'&&card.hex&&card.label==='Go there'){
      if(routeTo.current)routeTo.current({name:card.title,point:centre(card.hex)})
      else if(scene.current){showHex(scene.current.map,card.hex);track(card.hex)}
    }else go('list',card.detail)
  }
  function chime(){
    if(!window.AudioContext)return
    const ctx=audio.current??=new AudioContext()
    const tone=ctx.createOscillator(),volume=ctx.createGain()
    tone.frequency.value=640
    volume.gain.setValueAtTime(.06,ctx.currentTime)
    volume.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.14)
    tone.connect(volume).connect(ctx.destination)
    tone.start()
    tone.stop(ctx.currentTime+.15)
  }
  useEffect(()=>{if(sound&&model.award)chime()},[model.award])
  useEffect(()=>track(undefined),[training])
  const play=<div className="play">
    <p>{mode==='paused'?'Location off':(simulate?'Training':'GPS')+' · '+quality}<br/>{status}</p>
    <button className="line" onClick={()=>chooseMode(mode==='gps'&&!retry?'paused':'gps')}>{mode==='gps'?retry?'Try again':'Pause GPS':'Use my location'}<span>›</span></button>
    <details><summary>Location permission help</summary>Open this site’s settings in your browser, allow Location and try again. Keep the app open to explore.</details>
    <h3 id="simulation" tabIndex={-1}>Simulation</h3>
    <button className="line" role="switch" aria-checked={training} onClick={switchTrack}>Training <b>{training?'On':'Off'}</b></button>
    {training&&<>
      <label>Speed<select defaultValue={speed.current} onChange={e=>speed.current=Number(e.target.value)}>
        <option value="5">Walk · 5 km/h</option><option value="60">Drive · 60 km/h</option>
      </select></label>
      <button className="line" onClick={()=>sample.current?.()}>Send reading</button>
    </>}
    {import.meta.env.DEV&&<>
      <h3>Developer</h3><p>Supabase · {server?'Configured':'Not configured'}</p>
      {training&&<label>Accuracy<select defaultValue={simulatedAccuracy.current} onChange={e=>{
        simulatedAccuracy.current=Number(e.target.value);sample.current?.()
      }}>{[10,40,80,135,300].map(n=><option key={n} value={n}>{n} m</option>)}</select></label>}
    </>}
  </div>
  return <main data-entry={view.detail} className={shown?'on-map':'on-screen'}>
    <div id="map" inert={!shown} ref={container} aria-label="Exploration map" />
    {import.meta.env.DEV && import.meta.env.SQ_ROUTES && <Navigation planner={view.page==='map'&&view.detail==='planner'} begin={()=>go('map','planner')} routeTo={routeTo} feed={feed} speed={speed} scene={scene} planning={planning} ready={hasFix && !retry && !mapStatus && !mapError}/>}
    {first&&<Intro welcome awakened={!!model.journal.rifts} rank={stats.rank} saved={saved} online={!!server} close={finishIntro}/>}
    {shown&&<div className="map-status">
      {ui.showDevButton&&<button className="dev-link" onClick={()=>go('settings','simulation')}>Dev</button>}
      <Signal mode={mode} value={signal}/>
    </div>}
    {view.page==='settings'&&view.detail==='help'&&<Intro awakened={!!model.journal.rifts} rank={stats.rank} saved={saved} online={!!server} close={()=>history.back()}/>}
    {training&&<button className="training-tag" onClick={switchTrack}>Training · {alex.current?'Alex · ':''}Exit</button>}
    <button tabIndex={shown?0:-1} className="locate" aria-label="Recentre" title="Recentre" disabled={!hasFix} onClick={()=>player.current?.recentre()}><Icon name="locate"/></button>
    {shown&&!picking&&<div className="action-card" data-state={card.kind}>
      <button className="fold" aria-expanded={!compact} onClick={()=>collapse(!compact)}>
        <Crest/><b>{card.title}</b><span aria-hidden="true">{compact?'⌃':'⌄'}</span>
      </button>
      {!compact&&<>
        {card.note&&<p>{card.kind==='error'&&signal==='Blocked'?'Open this site’s settings in your browser, allow Location, then try again.':card.note}</p>}
        {card.kind==='error'&&signal!=='Blocked'&&<p>Turn on device location and allow Location in this site’s browser settings.</p>}
        {card.kind==='error'&&ui.showDevButton&&<small>Click on the Dev button for testing.</small>}
        {card.kind==='waiting'&&<small>{quality}</small>}
        {retained!==undefined&&<LastFix time={retained}/>}
        {mapError&&<p role="alert">{mapError}</p>}
        {!saved&&<p role="alert">Progress could not be saved on this device.</p>}
        <div className="actions">
          {card.label&&<button className="primary" onClick={act}>{card.label}</button>}
          {card.kind==='off'&&<button onClick={()=>chooseMode('simulated')}>Try Training</button>}
        </div>
      </>}
    </div>}
    <Missions key={String(training)} alex={alex} training={training} view={view} go={go} model={model} scene={scene} ready={!mapStatus}/>
    {me&&<Profile p={stats} previous={previous} play={play} model={model} training={training} settings={view.page==='settings'} go={go}
      sound={sound} toggle={()=>{
        if(!sound)chime()
        setSound(!sound)
        try{localStorage.setItem('sidequest.sound',sound?'off':'on')}catch{/* Session only */}
      }} reset={async()=>{
          const scope=repository.favours?'Your anonymous account, reports, blocks, points and IOUs will be deleted. Shared Favours and their IOUs disappear for both people. The other person keeps earned points.':'Only local data can be removed in this build.'
          if (!window.confirm('Delete real and Training progress and all quests? '+scope+' This cannot be undone.')) return
          try {await real.remote.erase()} catch(e) {
            window.alert(e instanceof Error?e.message:'Deletion failed. Retry when online.')
            return
          }
          chooseMode('paused')
          setTraining(false)
          go('map')
          setSound(false)
          setStatus('Exploration paused.')
          tracking.current = {}
          initial.cells.clear()
          practice.cells.clear()
          scene.current?.fog?.reveal([])
          setPrevious(undefined)
          real.dispatch({kind:'reset'})
          practiceModel.dispatch({kind:'reset'})
          try { clearProgress(localStorage);localStorage.removeItem('sidequest.sound') } catch {setSaved(false)}
        }}/>}
    <nav className="tabs" aria-label="Main">
      {(['map','list','me'] as const).map((tab,i)=><button key={tab}
        aria-current={(shown?0:me?2:1)===i?'page':undefined} onClick={()=>go(tab)}>
        <Icon name={tab==='map'?'map':tab==='list'?'missions':'profile'}/>{['Map','Quests','Me'][i]}
      </button>)}
    </nav>
    <Promotion key={'promotion'+training} stats={stats} training={training}/>
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)
