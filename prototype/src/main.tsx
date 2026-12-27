import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Map, setWorkerUrl, AttributionControl, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { evaluate, type Tracking } from '../../core/accuracy'
import { confirmation } from '../../core/accuracy.config'
import { width } from '../../core/cells'
import { attachFog } from './fog'

import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { createPlayer } from './player'

// Bundle the module worker explicitly so it survives Vite dependency optimisation.
setWorkerUrl(workerUrl)

const key = 'sidequest.cells.z18.v1'
function loadCells(): Set<string> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(data)) return new Set(data.filter(id =>
      typeof id === 'string' && /^\d+\/\d+$/.test(id) &&
      id.split('/').every(n => Number(n) < width)))
  } catch { /* Storage may be disabled. Keep this session playable. */ }
  return new Set()
}

const unavailable = "Your device can't provide a location right now."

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
  const [cells] = useState(loadCells)
  const [count, setCount] = useState(cells.size)
  const [active, setActive] = useState(false)
  const [simulate, setSimulate] = useState(false)
  const [status, setStatus] = useState('Visit grey cells to reveal the map.')
  const [saved, setSaved] = useState(true)
  const [hasFix, setHasFix] = useState(false)
  const [quality, setQuality] = useState('Accuracy pending')
  const [retained, setRetained] = useState<number>()
  const [retry, setRetry] = useState(false)
  const restart = useRef<(() => void) | null>(null)
  const simulatedAccuracy = useRef(10)
  const sample = useRef<(() => void) | null>(null)
  const tracking = useRef<Tracking>({})
  const [mapStatus, setMapStatus] = useState('Loading map…')
  const [mapError, setMapError] = useState('')
  const player = useRef<ReturnType<typeof createPlayer> | null>(null)
  const scene = useRef<{ map: Map, paint: () => void } | null>(null)

  useEffect(() => {
    let map: Map
    try {
      map = new Map({
      container: container.current!,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [77.21, 28.63], zoom: 15, minZoom: 11, maxZoom: 20,
      renderWorldCopies: false, dragRotate: false, maxPitch: 0,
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
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new AttributionControl({ compact: false }), 'bottom-right')
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    const view = { map, paint: () => {} }
    scene.current = view
    map.once('style.load', () => { view.paint = attachFog(map, cells) })
    return () => {
      window.clearTimeout(timeout)
      scene.current = null
      map.remove()
    }
  }, [cells])

  useEffect(() => {
    setQuality('Accuracy pending')
    setRetry(false)
    setRetained(undefined)
    tracking.current = {}
    setHasFix(false)
    if ((!active && !simulate) || !scene.current) return
    const view = scene.current
    const { map } = view
    const marker = createPlayer(map)
    player.current = marker

    const fail = (message: string) => {
      tracking.current = { ...tracking.current, streak: undefined }
      setRetained(tracking.current.last?.time)
      setQuality('Accuracy unavailable')
      setStatus(message)
      setRetry(true)
    }
    const move = (longitude: number, latitude: number, accuracy: number, time = Date.now()) => {
      const result = evaluate(tracking.current, longitude, latitude, time, accuracy)
      if (result.stale) return
      tracking.current = result.state
      const { rule, state, unlock: id } = result
      if (!rule) return fail(unavailable)
      setRetry(false)
      const metres = Math.round(accuracy)
      setQuality(`${rule.level} accuracy · ±${metres} m`)
      setRetained(result.show ? undefined : state.last?.time)
      if (rule.position === 'hidden') {
        setStatus(`Location is too inaccurate to use (±${metres} m).`)
      } else if (rule.position === 'provisional') {
        setStatus(`Approximate location (±${metres} m). Areas won't unlock until accuracy improves. Try moving outdoors or using a phone.`)
      } else if (state.streak && !id) {
        setStatus(`Approximate location · Confirming cell ${state.streak.count}/${confirmation.count}`)
      } else {
        setStatus(simulate ? 'Tap the map or use arrow keys to move.' : 'Exploring')
      }
      if (!result.show) return
      setHasFix(true)
      marker.move([longitude, latitude], accuracy, rule.position !== 'precise')
      if (!id || cells.has(id)) return
      cells.add(id)
      view.paint()
      setCount(cells.size)
      try {
        localStorage.setItem(key, JSON.stringify([...cells]))
        setSaved(true)
      } catch { setSaved(false) }
    }

    if (import.meta.env.DEV && simulate) {
      setStatus('Tap the map or use arrow keys to start.')
      let target = map.getCenter().toArray()
      const send = (lng: number, lat: number) => {
        target = [lng, lat]
        move(lng, lat, simulatedAccuracy.current)
      }
      sample.current = () => send(target[0], target[1])
      map.keyboard.disable()
      const keys = (event: KeyboardEvent) => {
        if (event.target instanceof HTMLSelectElement || event.altKey || event.metaKey || event.ctrlKey || !event.key.startsWith('Arrow')) return
        event.preventDefault()
        const p = map.project(target)
        const step = 512 * 2 ** (map.getZoom() - 18)
        if (event.key === 'ArrowUp') p.y -= step
        if (event.key === 'ArrowDown') p.y += step
        if (event.key === 'ArrowRight') p.x += step
        if (event.key === 'ArrowLeft') p.x -= step
        const next = map.unproject(p).wrap()
        send(next.lng, next.lat)
      }
      window.addEventListener('keydown', keys)
      const clicks = map.on('click', ({ lngLat }) => send(lngLat.lng, lngLat.lat))
      map.getCanvas().style.cursor = 'crosshair'
      return () => {
        sample.current = null
        window.removeEventListener('keydown', keys)
        map.keyboard.enable()
        map.keyboard.disableRotation()
        clicks.unsubscribe()
        map.getCanvas().style.cursor = ''
        marker.remove()
      }
    }

    let watch: number | undefined
    const start = () => {
      if (watch !== undefined) navigator.geolocation.clearWatch(watch)
      setRetry(false)
      setStatus('Finding your location…')
      if (!navigator.geolocation) return fail(unavailable)
      watch = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
        move(coords.longitude, coords.latitude, coords.accuracy, timestamp)
      }, error => {
        if (error.code === 1) fail('Location is blocked. Allow it in your browser settings, then try again.')
        else if (error.code === 3) fail('This is taking longer than usual. Still trying…')
        else fail(unavailable)
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
    }
    restart.current = start
    start()
    return () => {
      restart.current = null
      if (watch !== undefined) navigator.geolocation.clearWatch(watch)
      marker.remove()
    }
  }, [active, cells, simulate])

  return <main>
    <div id="map" ref={container} aria-label="Exploration map" />
    <section>
      <strong>Sidequest</strong>
      <h1>{count} {count === 1 ? 'cell' : 'cells'} unlocked</h1>
      <div className="mode">{simulate ? 'Simulated' : 'GPS'} · {quality}</div>
      {mapError ? <p role="alert">{mapError}</p> : mapStatus && <p>{mapStatus}</p>}
      <p role="status">{status}</p>
      {retained !== undefined && <LastFix time={retained} />}
      {retry && <button onClick={() => restart.current?.()}>Try again</button>}
      {!saved && <p>Progress could not be saved on this device.</p>}
      <button className="recentre" disabled={!hasFix} onClick={() => player.current?.recentre()}>Recentre</button>
      {!simulate && <button onClick={() => {
        if (active) setStatus('Exploration paused.')
        setActive(!active)
      }}>{active ? 'Pause exploration' : 'Start exploring'}</button>}
      {import.meta.env.DEV && <div className="dev">
        <label><input type="checkbox" checked={simulate} onChange={event => {
          setActive(false)
          setSimulate(event.target.checked)
          setStatus('Exploration paused.')
        }} /> Simulate GPS</label>
        <button disabled={!count} onClick={() => {
          if (!window.confirm('Clear all unlocked cells on this device, including real visits?')) return
          setActive(false)
          if (!simulate) setStatus('Exploration paused.')
          tracking.current = { ...tracking.current, streak: undefined }
          cells.clear()
          setCount(0)
          scene.current?.paint()
          try {
            localStorage.removeItem(key)
            setSaved(true)
          } catch { setSaved(false) }
        }}>Reset cells</button>
        {simulate && <>
          <label>Accuracy <select defaultValue={simulatedAccuracy.current} onChange={event => {
            simulatedAccuracy.current = Number(event.target.value)
            sample.current?.()
          }}>
            {[10, 40, 80, 135, 300].map(m => <option key={m} value={m}>{m} m</option>)}
          </select></label>
          <button onClick={() => sample.current?.()}>Send reading</button>
        </>}
      </div>}
    </section>
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)
