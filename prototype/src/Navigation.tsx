import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, Marker, type Map as LibreMap, type GeoJSONSource } from 'maplibre-gl'
import { navigation as config } from '../../core/navigation.config'
import { failure, preview, searchable, type Mode, type Place, type Provider, type Route } from '../../core/navigation'
import type { Point } from '../../core/cells'
import type { Location } from './fog'
import { palette, previewTheme } from './routeTheme'
import { Guidance, type Feed, type Trip } from './Guidance'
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

export const provider: Provider = {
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
  layers.forEach((id,i)=>{
    for (const outline of [true,false]) map.addLayer({
      id:outline ? id+'-outline' : id, type:'line', source:sourceId,
      filter:['==',['get','selected'],i===1],
      layout:{'line-join':'round','line-cap':'round'},
      paint:{'line-width':(i ? 7 : 5)+(outline ? 4 : 0),
        'line-color':outline ? palette.white : i ? palette.selected : palette.other},
    },label)
  })
}

type Props = {
  scene: {current:{map:LibreMap,location?:Location}|null}
  planning: {current:boolean}
  feed:{current:Feed}
  speed:{current:number}
  ready:boolean
  planner:boolean
  begin:()=>void
  routeTo:{current?: (p:Place)=>void}
  api?:Provider
}

export function Navigation({planner,begin,routeTo,scene,planning,ready,feed,speed,api=provider}:Props) {
  const [trip,setTrip] = useState<Trip>()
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
  const [active,highlight]=useState(-1)
  const input=useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const pending = useRef<AbortController | null>(null)

  useEffect(()=>{
    const sheet = panel.current
    const root = sheet?.parentElement
    if (!sheet || !root) return
    const observer = new ResizeObserver(()=>root.style.setProperty('--sheet-height',sheet.offsetHeight+'px'))
    observer.observe(sheet)
    return ()=>{ observer.disconnect(); root.style.removeProperty('--sheet-height') }
  },[origin])

  function clear() {
    pending.current?.abort()
    highlight(-1)
    setRoutes([]); setPlaces([]); setSelected(0); setMessage('')
  }
  function close() {
    clear()
    input.current?.blur()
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
    if ((!ready || !planner) && origin) close()
    if (ready && planner && !origin && !trip)open()
  },[ready,planner,origin])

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
    const marker = new Marker({color:palette.selected,scale:.8}).setLngLat(destination.point).addTo(map)
    marker.getElement().classList.add('preview-pin')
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
    const restore = previewTheme(map)
    if (origin) bounds.extend(origin)
    if (destination) bounds.extend(destination.point)
    const fit = ()=>{
      const box = panel.current?.getBoundingClientRect()
      if (!box) return
      const phone = box.top > 100
      const height = map.getContainer().clientHeight
      const padding = {
        top:phone ? 116 : 138, left:phone ? 28 : box.right+32, right:84,
        bottom:phone ? height-box.top+28 : 62,
      }
      map.fitBounds(bounds,{padding,duration:0,maxZoom:17})
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(map.getContainer())
    if (panel.current) observer.observe(panel.current)
    const timer = window.setInterval(()=>setNow(Date.now()),config.etaRefreshMs)
    return ()=>{
      observer.disconnect()
      restore()
      clearInterval(timer)
      if (map.getSource(sourceId)) {
        showRoutes(map,[],0)
        map.jumpTo(camera)
      }
    }
  },[scene,routes,origin,destination])

  useEffect(()=>{
    routeTo.current=ready&&!trip?(place)=>{open();choose(place)}:undefined
    return ()=>{routeTo.current=undefined}
  },[ready,trip,origin])
  if (trip && scene.current) return <Guidance trip={trip} map={scene.current.map}
    api={api} feed={feed.current} speed={speed} stop={()=>setTrip(undefined)}/>

  function open() {
    const point = scene.current?.location?.point
    if (!point || origin) return
    begin()
    planning.current = true
    setOrigin(point)
  }

  if(!ready)return null
  return <>
    <svg className="glass-filter" width="0" height="0" aria-hidden="true">
      <filter id="lens-edge" colorInterpolationFilters="sRGB">
        <feTurbulence baseFrequency=".035" numOctaves="1" result="edge"/>
        <feDisplacementMap in="SourceGraphic" in2="edge" scale="5" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </svg>
    <div className="route-search">
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>
      </svg>
      <input ref={input} type="search" role="combobox" aria-label="Search places" autoComplete="off"
        aria-expanded={!!origin&&!destination&&!picking} aria-controls="place-results"
        aria-autocomplete="list" aria-activedescendant={active<0?undefined:'place-'+active}
        placeholder="Search places"
        onKeyDown={e=>{
          if(e.nativeEvent.isComposing||!places.length)return
          if(e.key==='Enter'){
            e.preventDefault()
            choose(places[Math.max(0,active)])
          }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            const index=e.key==='ArrowDown'?(active+1)%places.length:(active<=0?places.length:active)-1
            highlight(index)
            document.getElementById('place-'+index)?.scrollIntoView({block:'nearest'})
          }
        }}
        value={destination?.name ?? query} maxLength={config.maximumQuery}
        onFocus={e=>{open();e.target.select()}} onClick={open}

        onChange={e=>{open();clear();setPicking(false);setDestination(undefined);setQuery(e.target.value)}}/>
      {origin&&(query||destination)&&<button aria-label="Clear search" onClick={()=>{
        clear();setDestination(undefined);setQuery('');setPicking(false);input.current?.focus()
      }}>×</button>}
      {origin&&<button className="dismiss" aria-label="Close route planner" onClick={()=>history.back()}>Done</button>}
    </div>
    {origin && <div className={destination?"planner":"planner suggestions"} ref={panel} aria-label="Route preview">
    <header><b>{picking ? 'Tap a destination on the map' : destination?.name ?? (query&&!searchable(query)?'Type at least 3 characters':places.length?'Nearby places':'Search nearby')}</b></header>
    {!picking && <>
      <nav>
        {destination && <button onClick={()=>{clear();setDestination(undefined)}}>Change place</button>}
        <button onClick={()=>{clear();setDestination(undefined);setPicking(true)}}>Pick on map</button>
      </nav>
      <div role="listbox" id="place-results" aria-label="Nearby places">
        {places.map((place,i)=><button role="option" id={'place-'+i} aria-selected={active===i} className="place" key={i} onClick={()=>choose(place)}>{place.name}</button>)}
      </div>
      {destination && <nav>{(Object.keys(config.profiles) as Mode[]).map(m=>
        <button key={m} aria-pressed={mode===m} onClick={()=>{if(mode!==m){clear();setMode(m)}}}>{m}</button>)}</nav>}
      {message && <div role="status">{message} {!message.endsWith('…') &&
        <button onClick={()=>{clear();setRetry(n=>n+1)}}>Retry</button>}</div>}
      {!!routes.length && <small>Without live traffic · may take longer</small>}
      {routes.map((route,i)=>{
        const info = preview(route,now)
        return <button className="option" key={i} aria-pressed={i===selected} onClick={()=>setSelected(i)}>
          <b>{i+1} · {info.duration}</b><span>{info.length}</span>
          <span>Arrive {new Date(info.arrival).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span>
        </button>
      })}
      {!!routes.length && <button className="route-start" disabled={!routes[selected]?.steps?.length}
        onClick={()=>{
          if (!destination) return
          setTrip({route:routes[selected],mode,end:destination.point})
          close()
          history.back()
        }}>{routes[selected]?.steps?.length ? 'Start' : 'Directions unavailable'}</button>}
    </>}
    <small>© <a href="https://openrouteservice.org/" target="_blank" rel="noreferrer">openrouteservice.org</a> by HeiGIT | Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small>
  </div>}
  </>
}
