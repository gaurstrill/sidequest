import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Map, Marker, AttributionControl, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { reading, width } from '../../core/cells'
import { attachFog } from './fog'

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

function App() {
  const container = useRef<HTMLDivElement>(null)
  const [cells] = useState(loadCells)
  const [count, setCount] = useState(cells.size)
  const [active, setActive] = useState(false)
  const [simulate, setSimulate] = useState(false)
  const [status, setStatus] = useState('Visit grey cells to reveal the map.')
  const [saved, setSaved] = useState(true)
  const scene = useRef<{ map: Map, paint: () => void } | null>(null)

  useEffect(() => {
    const map = new Map({
      container: container.current!,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [77.21, 28.63], zoom: 15, minZoom: 11, maxZoom: 20,
      renderWorldCopies: false, dragRotate: false, maxPitch: 0,
      attributionControl: false,
    })
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new AttributionControl({ compact: false }), 'bottom-right')
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    scene.current = { map, paint: attachFog(map, cells) }
    return () => { map.remove() }
  }, [cells])

  useEffect(() => {
    if ((!active && !simulate) || !scene.current) return
    const { map, paint } = scene.current
    const marker = new Marker({ color: '#04785d' })
    let first = true
    const move = (longitude: number, latitude: number, accuracy: number) => {
      const id = reading(longitude, latitude, accuracy)
      if (!id) {
        setStatus('Waiting for GPS accuracy of 50 m or better…')
        return
      }
      const point: [number, number] = [longitude, latitude]
      marker.setLngLat(point)
      if (first) {
        marker.addTo(map)
        if (!simulate) map.jumpTo({ center: point, zoom: 16 })
        first = false
      }
      if (!simulate) setStatus('Exploring · GPS ±' + Math.ceil(accuracy) + ' m')
      if (cells.has(id)) return
      cells.add(id)
      paint()
      setCount(cells.size)
      try {
        localStorage.setItem(key, JSON.stringify([...cells]))
        setSaved(true)
      } catch { setSaved(false) }
    }

    if (import.meta.env.DEV && simulate) {
      setStatus('Click the map to move and unlock cells.')
      const clicks = map.on('click', ({ lngLat }) => move(lngLat.lng, lngLat.lat, 0))
      map.getCanvas().style.cursor = 'crosshair'
      return () => {
        clicks.unsubscribe()
        map.getCanvas().style.cursor = ''
        marker.remove()
      }
    }

    if (!navigator.geolocation) {
      setStatus('Location is unavailable in this browser.')
      setActive(false)
      return
    }
    setStatus('Finding your location…')
    const watch = navigator.geolocation.watchPosition(({ coords }) => {
      move(coords.longitude, coords.latitude, coords.accuracy)
    }, error => {
      if (error.code === 1) {
        setStatus('Allow location access in your browser to explore.')
        setActive(false)
      } else setStatus('Waiting for a GPS signal…')
    }, { enableHighAccuracy: true, maximumAge: 0 })
    return () => {
      navigator.geolocation.clearWatch(watch)
      marker.remove()
    }
  }, [active, cells, simulate])

  return <main>
    <div id="map" ref={container} aria-label="Exploration map" />
    <section>
      <strong>Sidequest</strong>
      <h1>{count} {count === 1 ? 'cell' : 'cells'} unlocked</h1>
      <p role="status">{status}</p>
      {!saved && <p>Progress could not be saved on this device.</p>}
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
          cells.clear()
          setCount(0)
          scene.current?.paint()
          try {
            localStorage.removeItem(key)
            setSaved(true)
          } catch { setSaved(false) }
        }}>Reset cells</button>
      </div>}
    </section>
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)
