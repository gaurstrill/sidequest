import { Marker, type GeoJSONSource, type Map as LibreMap } from 'maplibre-gl'
import { boundary, centre, type Point } from '../../core/cells'
import { questConfig } from '../../core/missions.config'
import type { Road } from '../../core/mystery'
import { palette, subscribe } from './routeTheme'

const layer='quest-hexes'
const config=questConfig.mystery

export function showHex(map:LibreMap,id:string) {
  map.easeTo({center:centre(id),zoom:Math.max(config.mapZoom,map.getZoom())})
}

// Only read the existing map tiles. No player coordinates go to a quest service.
export async function nearbyRoads(map:LibreMap,point:Point,signal:AbortSignal):Promise<Road[]> {
  map.jumpTo({center:point,zoom:config.mapZoom})
  await new Promise<void>((resolve,reject)=>{
    const timer=setTimeout(()=>finish(true),config.loadMs)
    const sub=map.on('idle',()=>finish(false))
    const cancel=()=>finish(true)
    function finish(failed:boolean) {
      clearTimeout(timer)
      sub.unsubscribe()
      signal.removeEventListener('abort',cancel)
      if (failed) reject(Error('Nearby roads could not be loaded. Try again.'))
      else resolve()
    }
    signal.addEventListener('abort',cancel)
    map.triggerRepaint()
  })
  return loadedRoads(map)
}

export function loadedRoads(map:LibreMap):Road[] {
  const roads=map.getStyle().layers.find(l=>'source-layer' in l && l['source-layer']==='transportation')
  if (!roads || !('source' in roads)) throw Error('Road data is unavailable here.')
  const results:Road[]=[]
  for (const f of map.querySourceFeatures(roads.source,{sourceLayer:'transportation',
    filter:['in','class','path','minor']})) {
    const g=f.geometry
    const lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]
    for(const points of lines) results.push({tags:f.properties,points:points.map(([lon,lat]:number[])=>[lon,lat])})
  }
  return results
}

export function highlight(map:LibreMap,ids:string[]) {
  if (!map.getSource(layer)) {
    if (!ids.length) return
    const label=map.getStyle().layers.find(l=>l.type==='symbol')?.id
    map.addSource(layer,{type:'geojson',data:{type:'FeatureCollection',features:[]}})
    map.addLayer({id:layer,type:'fill',source:layer,
      paint:{'fill-color':palette.respect,'fill-opacity':.38}},label)
    map.addLayer({id:layer+'-edge',type:'line',source:layer,
      paint:{'line-color':palette.respect,'line-width':4}},label)
    const off=subscribe(()=>{
      map.setPaintProperty(layer,'fill-color',palette.respect)
      map.setPaintProperty(layer+'-edge','line-color',palette.respect)
    })
    map.on('remove',off)
  }
  map.getSource<GeoJSONSource>(layer)!.setData({
    type:'FeatureCollection',features:ids.map(id=>{
      const ring=boundary(id)
      return {type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[...ring,ring[0]]]}}
    }),
  })
}

// The outline follows the map projection. The CSS pulse stays legible at low zoom.
export function glowRifts(map:LibreMap,targets:{hex:string,tier:string}[]) {
  const id='runner-rifts'
  if(!targets.length)return
  const label=map.getStyle().layers.find(l=>l.type==='symbol')?.id
  map.addSource(id,{type:'geojson',data:{
    type:'FeatureCollection',features:targets.map(({hex})=>{
      const ring=boundary(hex)
      return {type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[...ring,ring[0]]]}}
    }),
  }})
  map.addLayer({id:id+'-halo',type:'line',source:id,paint:{
    'line-width':15,'line-blur':12,'line-color':palette.grass}},label)
  map.addLayer({id,type:'line',source:id,paint:{
    'line-width':3,'line-color':palette.ice,'line-dasharray':[3,1]}},label)
  const off=subscribe(()=>{
    map.setPaintProperty(id,'line-color',palette.ice)
    map.setPaintProperty(id+'-halo','line-color',palette.grass)
  })
  const pins=targets.map(({hex,tier})=>{
    const el=document.createElement('div')
    el.className='rift-pin'
    el.textContent=tier
    el.setAttribute('aria-label','Rank '+tier+' rift')
    return new Marker({element:el}).setLngLat(centre(hex)).addTo(map)
  })
  return ()=>{
    off()
    pins.forEach(pin=>pin.remove())
    if(map.getLayer(id)){
      map.removeLayer(id)
      map.removeLayer(id+'-halo')
      map.removeSource(id)
    }
  }
}
