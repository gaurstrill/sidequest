import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, Marker, type Map as LibreMap, type GeoJSONSource } from 'maplibre-gl'
import { navigation as config } from '../../core/navigation.config'
import { failure, preview, searchable, type Mode, type Place, type Provider, type Route } from '../../core/navigation'
import type { Point } from '../../core/cells'
import type { Location } from './fog'
import './navigation.css'

async function request<T>(endpoint:string, parameters:object, signal:AbortSignal): Promise<T[]> {
  if (!navigator.onLine) throw Error('Offline. Reconnect to plan a route.')
  let response: Response
  try {
    response = await fetch('/api/navigation/'+endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(parameters), signal,
    })
  } catch { throw Error('Offline or server unavailable. Check your connection.') }
  const data = await response.json().catch(()=>null)
  if (!response.ok || !Array.isArray(data?.items)) throw Error(data?.message ?? failure(response.status))
  return data.items
}

const provider: Provider = {
  search: (text,start,signal) => request<Place>('search',{text,start},signal),
  routes: (start,end,mode,signal) => request<Route>('routes',{start,end,mode},signal),
}

const sourceId = 'navigation-options'
const layers = ['navigation-muted','navigation-selected']
function showRoutes(map:LibreMap, routes:Route[], selected:number) {
  const data = {
    type:'FeatureCollection' as const,
    features: routes.map((r,i)=>({
      type:'Feature' as const, properties:{index:i,selected:i===selected},
      geometry:{type:'LineString' as const, coordinates:r.path},
    })),
  }
  const source = map.getSource<GeoJSONSource>(sourceId)
  if (source) return source.setData(data)
  if (!routes.length) return
  const label = map.getStyle().layers.find(l=>l.type==='symbol')?.id
  map.addSource(sourceId,{type:'geojson',data})
  layers.forEach((id,i)=>map.addLayer({
    id, type:'line', source:sourceId, filter:['==',['get','selected'],i===1],
    layout:{'line-join':'round','line-cap':'round'},
    paint:{'line-width':i ? 7 : 5,'line-color':i ? '#beff63' : '#d9b5ff','line-opacity':i ? 1 : .72},
  },label))
}

type Props = {
  scene: {current:{map:LibreMap,location?:Location}|null}
  planning: {current:boolean}
  ready:boolean
  api?:Provider
}

export function Navigation({scene,planning,ready,api=provider}:Props) {
  const [origin,setOrigin] = useState<Point>()
  const [query,setQuery] = useState('')
  const [places,setPlaces] = useState<Place[]>([])
  const [destination,setDestination] = useState<Place>()
  const [routes,setRoutes] = useState<Route[]>([])
  const [selected,setSelected] = useState(0)
  const [mode,setMode] = useState<Mode>('Driving')
  const [message,setMessage] = useState('')
  const [retry,setRetry] = useState(0)
  const [now,setNow] = useState(Date.now)
  const [picking,setPicking] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const pending = useRef<AbortController | null>(null)

  function clear() {
    pending.current?.abort()
    setRoutes([]); setPlaces([]); setSelected(0); setMessage('')
  }
  function close() {
    clear()
    planning.current = false
    setOrigin(undefined); setDestination(undefined); setQuery(''); setPicking(false)
  }
  function choose(place:Place) {
    clear()
    setPicking(false)
    setDestination(place)
    setQuery('')
  }
  useEffect(()=>{
    if (!ready && origin) close()
  },[ready,origin])

  useEffect(()=>{
    if (!origin || picking || (!destination && !searchable(query))) return
    const controller = new AbortController()
    pending.current = controller
    const {signal} = controller
    const timer = window.setTimeout(async()=>{
      setMessage(destination ? 'Finding routes…' : 'Looking for places…')
      try {
        if (destination) {
          const options = await api.routes(origin,destination.point,mode,signal)
          if (signal.aborted) return
          setRoutes(options)
          setNow(Date.now())
          setMessage(options.length ? '' : failure(404))
        } else {
          const matches = await api.search(query,origin,signal)
          if (signal.aborted) return
          setPlaces(matches)
          setMessage(matches.length ? '' : 'No places found. Try a different name or tap the map.')
        }
      } catch (e) {
        if (!signal.aborted) setMessage((e as Error).message)
      }
    },destination ? 0 : config.debounceMs)
    return ()=>{ clearTimeout(timer); controller.abort() }
  },[origin,query,mode,destination,retry,picking,api])

  useEffect(()=>{
    const map = scene.current?.map
    if (!origin || !map) return
    const click = map.on('click',e=>{
      if (!picking && routes.length) {
        const {x,y} = e.point
        const hits = map.queryRenderedFeatures([[x-9,y-9],[x+9,y+9]],{layers})
        const hit = hits.find(f=>f.properties.index!==selected) ?? hits[0]
        if (hit) setSelected(hit.properties.index)
        return
      }
      if (picking || !destination) choose({name:'Map destination',point:e.lngLat.toArray()})
    })
    return ()=>click.unsubscribe()
  },[scene,origin,picking,routes,selected,destination])

  useEffect(()=>{
    const map = scene.current?.map
    if (!map || !destination) return
    const marker = new Marker({color:'#ffb051'}).setLngLat(destination.point).addTo(map)
    return ()=>{ marker.remove() }
  },[scene,destination])

  useEffect(()=>{
    const map = scene.current?.map
    if (!map || !routes.length) return
    showRoutes(map,routes,selected)
  },[routes,selected,scene])

  useEffect(()=>{
    const map = scene.current?.map
    if (!map || !routes.length) return
    const camera = {center:map.getCenter(),zoom:map.getZoom(),bearing:map.getBearing()}
    const bounds = new LngLatBounds()
    for (const route of routes) for (const p of route.path) bounds.extend(p)
    const height = map.getContainer().clientHeight
    const bottom = Math.min(height*.6,(panel.current?.offsetHeight ?? 0)+70)
    map.fitBounds(bounds,{padding:{top:Math.min(125,height*.24),left:32,right:85,bottom},duration:0,maxZoom:17})
    const timer = window.setInterval(()=>setNow(Date.now()),config.etaRefreshMs)
    return ()=>{
      clearInterval(timer)
      if (map.getSource(sourceId)) {
        showRoutes(map,[],0)
        map.jumpTo(camera)
      }
    }
  },[scene,routes])

  if (!origin) return <button className="plan-open" disabled={!ready} title={ready?'Find a destination':'Start exploring to get a location'}
    onClick={()=>{
      const point = scene.current?.location?.point
      if (!point) return
      planning.current = true
      setOrigin(point)
    }}>↗ Plan route</button>

  return <div className="planner" ref={panel} aria-label="Route preview">
    <header><b>{picking ? 'Tap a destination on the map' : destination?.name ?? 'Where to?'}</b>
      <button onClick={close}>Close</button></header>
    {!picking && <>
      {!destination && <input type="search" aria-label="Search near player" placeholder="Search nearby · 3+ characters"
        value={query} maxLength={config.maximumQuery} onChange={e=>{clear();setQuery(e.target.value)}}/>}
      <nav>
        {destination && <button onClick={()=>{clear();setDestination(undefined)}}>Change place</button>}
        <button onClick={()=>{clear();setDestination(undefined);setPicking(true)}}>Pick on map</button>
      </nav>
      {places.map((place,i)=><button className="place" key={i} onClick={()=>choose(place)}>{place.name}</button>)}
      {destination && <nav>{(Object.keys(config.profiles) as Mode[]).map(m=>
        <button key={m} aria-pressed={mode===m} onClick={()=>{if(mode!==m){clear();setMode(m)}}}>{m}</button>)}</nav>}
      {message && <div role="status">{message} {!message.endsWith('…') &&
        <button onClick={()=>{clear();setRetry(n=>n+1)}}>Retry</button>}</div>}
      {!!routes.length && <small>Without live traffic</small>}
      {routes.map((route,i)=>{
        const info = preview(route,now)
        return <button className="option" key={i} aria-pressed={i===selected} onClick={()=>setSelected(i)}>
          <b>{i+1} · {info.duration}</b><span>{info.length}</span>
          <span>Arrive {new Date(info.arrival).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span>
        </button>
      })}
    </>}
    <small>© <a href="https://openrouteservice.org/" target="_blank" rel="noreferrer">openrouteservice.org</a> by HeiGIT | Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small>
  </div>
}
