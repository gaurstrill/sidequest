import type { Map } from 'maplibre-gl'

export function Crest() {
  return <svg aria-hidden="true" width="48" height="48" viewBox="0 0 48 48">
    <path fill="#baff71" d="M24 1 44 12v24L24 47 4 36V12Z"/>
    <path fill="#101c30" d="M36 10 28 29 11 37l8-19Z"/>
    <path fill="#baff71" d="m30 17-5 9-9 5 6-10Z"/>
    <path fill="#101c30" d="m12 10 1.4 4.6L18 16l-4.6 1.4L12 22l-1.4-4.6L6 16l4.6-1.4Z"/>
  </svg>
}

export function Icon({name}: {name:'profile'|'missions'|'locate'|'play'|'pause'}) {
  const paths = {
    profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2Z',
    missions:'M5 21V4l7 1 7-2v11l-7 2-7-1',
    locate:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5m-12 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    play:'M4 11 21 3l-8 18-2-8Z',
    pause:'M8 5v14m8-14v14',
  }
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]}/></svg>
}

// Keep Liberty geometry, label placement, road widths and source attribution.
export function dusk(map: Map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'background') map.setPaintProperty(layer.id,'background-color','#95b3b0')
    if (layer.type === 'symbol' && layer.layout?.['text-field']) {
      map.setPaintProperty(layer.id,'text-color','#e2edf6')
      map.setPaintProperty(layer.id,'text-halo-color','#132039')
      map.setPaintProperty(layer.id,'text-halo-width',1.35)
    }
    if (!('source-layer' in layer)) continue
    const source = layer['source-layer']
    if (source === 'transportation' && layer.type === 'line') {
      map.setPaintProperty(layer.id,'line-color',['match',['get','class'],
        ['motorway','trunk'],'#f7ac62',['primary','secondary'],'#76d4d4',
        ['tertiary','minor'],'#638999','#48627e'])
    }
    if (layer.type === 'fill' && source === 'water') map.setPaintProperty(layer.id,'fill-color','#2184a5')
    if (layer.type === 'fill' && source === 'building') map.setPaintProperty(layer.id,'fill-color','#809da8')
  }
}
