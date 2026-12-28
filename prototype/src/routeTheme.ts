import type { Map as LibreMap } from 'maplibre-gl'
import { navigation } from '../../core/navigation.config'

export const palette = {
  lime:'#Baff71', casing:'#102039', muted:'#526981',
  land:'#ECEEF0',water:'#D9DEE3',building:'#E2E5E8',road:'#FFFFFF',
  edge:'#CDD2D8',label:'#414956',selected:'#1D4ED8',other:'#8A94A3',
}

// Both the hex grid and fog live on the same raster. Leave the canvas running.
export function previewTheme(map:LibreMap) {
  const restore: (()=>void)[] = []
  for (const layer of map.getStyle().layers) {
    const {id,type} = layer
    const source = 'source-layer' in layer ? layer['source-layer'] : undefined
    function paint(key:Parameters<LibreMap['getPaintProperty']>[1],value:string|number) {
      const transition = (key+'-transition') as typeof key
      const before = map.getPaintProperty(id,key)
      const timing = map.getPaintProperty(id,transition)
      map.setPaintProperty(id,transition,{duration:navigation.themeFadeMs})
      map.setPaintProperty(id,key,value)
      restore.push(()=>{
        map.setPaintProperty(id,key,before)
        map.setPaintProperty(id,transition,timing)
      })
    }
    if (id==='exploration') paint('raster-opacity',0)
    if (!source && type!=='background') continue
    const fill = source==='water' ? palette.water : source==='building' ? palette.building : palette.land
    if (type==='background') paint('background-color',palette.land)
    if (type==='fill' || type==='fill-extrusion') paint(type==='fill' ? 'fill-color' : 'fill-extrusion-color',fill)
    if (type==='fill' && layer.paint?.['fill-outline-color']) paint('fill-outline-color',fill)
    if (type==='line') {
      const road = source==='transportation' && !layer.paint?.['line-gap-width'] && !/casing|outline/i.test(id)
      paint('line-color',road ? palette.road : source==='waterway' ? palette.water : palette.edge)
    }
    if (type==='symbol') {
      paint('text-color',palette.label)
      paint('text-halo-color',palette.road)
      if (layer.layout?.['icon-image']) paint('icon-opacity',0)
    }
  }
  return ()=>restore.forEach(reset=>reset())
}

export function guidanceTheme(map:LibreMap) {
  const roads = map.getStyle().layers.filter(l=>l.type==='line' && l['source-layer']==='transportation')
  const colors = roads.map(l=>map.getPaintProperty(l.id,'line-color'))
  roads.forEach(l=>map.setPaintProperty(l.id,'line-color',palette.muted))
  const label = map.getStyle().layers.find(l=>l.type==='symbol')?.id
  const id='guidance'
  map.addSource(id,{type:'geojson',data:{type:'FeatureCollection',features:[]}})
  for (const outline of [true,false]) map.addLayer({
    id:outline ? id+'-edge' : id,type:'line',source:id,
    layout:{'line-join':'round','line-cap':'round'},
    paint:{'line-width':outline ? 12 : 8,'line-color':outline ? palette.casing : palette.lime,
      'line-opacity':['case',['get','past'],.28,1]},
  },label)
  return ()=>{
    map.removeLayer(id)
    map.removeLayer(id+'-edge')
    map.removeSource(id)
    roads.forEach((l,i)=>map.setPaintProperty(l.id,'line-color',colors[i]))
  }
}
