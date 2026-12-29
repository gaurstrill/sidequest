import {daylight} from '../../core/rifts'
import { RunnerHome, Promotion } from './RunnerHome'
import { Intro } from './Intro'
import { canRestoreGps, introSeen, rememberMode, watchGps, type Mode, unavailable } from './locationMode'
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
  const [home,setHome]=useState(!invitation)
  const [previous,setPrevious]=useState(()=>{
    const from=initial.previousLevel
    const to=runner(initial.cells.size,initial.journal).level
    return from && from!==to ? {from,to} : undefined
  })
  const cells=training?practice.cells:initial.cells
  const count=cells.size
  const visibleCells=useRef(cells)
  visibleCells.current=cells
  const [first] = useState(()=>!invitation && !introSeen())
  const [mode,setMode]=useState<Mode>('paused')
  const simulate=mode==='simulated'
  const chosen=useRef(false)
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
    chosen.current=true
    if(next!=='paused') setTraining(next==='simulated')
    if(mode===next && next==='gps') restart.current?.()
    if(mode!==next) alex.current=false
    rememberMode(next)
    setMode(next)
  }
  useEffect(()=>{
    if(first || invitation) return
    let cancelled=false
    void canRestoreGps().then(granted=>{
      if(granted && !cancelled && !chosen.current) setMode('gps')
    })
    return ()=>{ cancelled=true }
  },[first])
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
    if(training){setTraining(false);chooseMode('paused')}
    else chooseMode('simulated')
  }
  return <main>
    <RunnerHome scene={scene} ready={!mapStatus} status={status} model={model} stats={stats} training={training} previous={previous}
      open={home} map={()=>setHome(false)} switchTrack={switchTrack}/>
    <div id="map" ref={container} aria-label="Exploration map" />
    {import.meta.env.DEV && import.meta.env.SQ_ROUTES && <Navigation feed={feed} speed={speed} scene={scene} planning={planning} ready={hasFix && !mapStatus && !mapError}/>}
    <button className="hud" aria-label={`Open profile, level ${stats.level}`}
      onClick={()=>document.querySelector<HTMLDialogElement>('dialog.profile')?.showModal()}>
      <Crest/>
      <div className="identity"><h1>Sidequest</h1>
        <div className="rank">LVL {stats.level}<progress aria-label="Level progress" max={stats.step} value={stats.within}/></div>
      </div>
      <div className="score"><b>{count}</b>Hexes</div>
      <div className="score"><b>{stats.xp}</b>XP</div>
      <div className="score"><b>{stats.respect}</b>RP</div>
    </button>
    <button className="locate" aria-label="Recentre" title="Recentre" disabled={!hasFix} onClick={() => player.current?.recentre()}><Icon name="locate"/></button>
    <div className="console">
      <details className="sim-tools"><summary>Training</summary><div className="dev">
        <label><input type="checkbox" checked={simulate}
          onChange={event => chooseMode(event.target.checked?'simulated':'paused')} /> Training mode</label>
        {simulate && <>
          <label>Train as <select defaultValue="You" onChange={e=>{
            alex.current=e.target.value==='Alex'
            setStatus(alex.current?'Tap the map as Alex to check a favour.':'Tap the map to move.')
          }}><option>You</option><option>Alex</option></select></label>
          <label>Speed <select defaultValue={speed.current} onChange={event => {
            speed.current = Number(event.target.value)
          }}>
            <option value="5">Walking · 5 km/h</option>
            <option value="60">Driving · 60 km/h</option>
          </select></label>
          <label>Accuracy <select defaultValue={simulatedAccuracy.current} onChange={event => {
            simulatedAccuracy.current = Number(event.target.value)
            sample.current?.()
          }}>
            {[10, 40, 80, 135, 300].map(m => <option key={m} value={m}>{m} m</option>)}
          </select></label>
          <button onClick={() => sample.current?.()}>Send reading</button>
        </>}
      </div></details>
      <div className="readout">
      {import.meta.env.DEV && !server && <p>Supabase off · Local You/Alex Favours</p>}
      {import.meta.env.DEV && !import.meta.env.SQ_ROUTES && <p>Navigation off · No routing key</p>}
      <div className="mode" aria-live="polite" aria-atomic="true">{mode==='paused'?(training?'Training paused':'Real play · Paused'):(simulate?'Training':'GPS')+' · '+quality}</div>
      {mapError ? <p role="alert">{mapError}</p> : mapStatus && <p>{mapStatus}</p>}
      <p role="status">{status}</p>
      {retained !== undefined && <LastFix time={retained} />}
      {!saved && <p>Progress could not be saved on this device.</p>}
      </div>
      <div className="location-actions">
        <button className="home-link" onClick={()=>setHome(true)}>Home</button>
        {mode==='gps' && retry && <button onClick={()=>restart.current?.()}>Try again</button>}
        {mode!=='gps' && <button onClick={()=>chooseMode('gps')}>Use my location</button>}
        {mode==='gps' && <button onClick={()=>chooseMode('simulated')}>{retry?'Try Training':'Training'}</button>}
        <Intro awakened={!!model.journal.rifts} rank={stats.rank} first={first} saved={saved} online={!!server} choose={chooseMode}/>
      </div>
      <div className="dock">
      <Profile p={stats} training={training} award={model.award} reset={async() => {
          const scope=repository.favours?'Your anonymous account, reports, blocks, points and IOUs will be deleted. Shared Favours and their IOUs disappear for both people. The other person keeps earned points.':'Only local data can be removed in this build.'
          if (!window.confirm('Delete real and Training progress and all quests? '+scope+' This cannot be undone.')) return
          try {await real.remote.erase()} catch(e) {
            window.alert(e instanceof Error?e.message:'Deletion failed. Retry when online.')
            return
          }
          chooseMode('paused')
          setStatus('Exploration paused.')
          tracking.current = {}
          initial.cells.clear()
          practice.cells.clear()
          scene.current?.fog?.reveal([])
          setPrevious(undefined)
          real.dispatch({kind:'reset'})
          practiceModel.dispatch({kind:'reset'})
          try { clearProgress(localStorage) } catch {setSaved(false)}
        }}/>
      <button className="start" onClick={()=>chooseMode(mode==='paused'?'simulated':'paused')}>
        <Icon name={mode==='paused'?'play':'pause'}/>{mode==='paused'?'Training':'Pause'}
      </button>
        <Missions key={String(training)} onPick={()=>setHome(false)} model={model} scene={scene} ready={!mapStatus && !mapError}/>
      </div>
    </div>
    <Promotion key={String(training)} stats={stats} training={training}/>
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)
