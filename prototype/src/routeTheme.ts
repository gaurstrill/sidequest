import type { Map as LibreMap } from 'maplibre-gl'
import { navigation } from '../../core/navigation.config.ts'

// Every role has a Classic and Sunset value, in that order.
const colors = {
  ink: ['#0c182b', '#1B1036'],
  panel: ['#111f35', '#24143Ff0'],
  edge: ['#384e68', '#FF4FA359'],
  grass: ['#baff71', '#FF4FA3'],
  ice: ['#8fe5ed', '#2DE2E6'],
  text: ['#f5f8ff', '#FFFFFF'],
  muted: ['#bacce0', '#CDB8E6'],
  shadowColor: ['#04102050', '#0D062060'],
  focus: ['#ffaa58', '#FFD166'],
  surface: ['#0d1b30fa', '#24143Ff0'],
  track: ['#354762', '#4A3A78'],
  respect: ['#ffd174', '#FFD166'],
  glow: ['#71eafb9e', '#2DE2E69e'],
  alert: ['#ffb096', '#FF8A8A'],
  dock: ['#213551', '#361F55'],
  tools: ['#233b58', '#361F55'],
  disabled: ['#95abc2', '#CDB8E6'],
  attribution: ['#0d1b30eb', '#24143Ff0'],
  credit: ['#c5d7eb', '#CDB8E6'],
  stripe: ['#ffffff06', '#ffffff06'],
  levelText: ['#fffef8', '#FFFFFF'],
  levelCard: ['#20455a', '#341E50'],
  levelEdge: ['#407284', '#FF4FA359'],
  tile: ['#233753', '#361F55'],
  locked: ['#293e59', '#432F65'],
  lockedText: ['#a2b5cb', '#CDB8E6'],
  error: ['#ffb3a2', '#FF8A8A'],
  danger: ['#382937', '#321534'],
  control: ['#263c58', '#361F55'],
  stepBackdrop: ['#071321ab', '#0D0620ab'],
  stepButton: ['#30455e', '#361F55'],
  stop: ['#be3447', '#A52152'],
  notice: ['#ffdc93', '#FF8A8A'],
  white: ['#ffffff', '#FFFFFF'],
  player: ['#00e5ff', '#FFD166'],
  playerEdge: ['#004c70', '#1B1036'],
  playerShadow: ['#0008', '#0008'],
  accuracy: ['#00ceff22', '#FFD16622'],
  accuracyLine: ['#00dafa', '#FFD166'],
  approx: ['#00efff', '#FFD166'],
  pulse: ['#00efffc9', '#FFD166c9'],
  pulseEnd: ['#00efff00', '#FFD16600'],
  tooltip: ['#153439', '#24143F'],
  badge: ['#ffdb79', '#FFD166'],
  badgeInk: ['#72440a', '#1B1036'],
  award: ['#ffdf85', '#FFD166'],
  visit: ['#ffda73', '#FFD166'],
  overlay: ['#0c242877', '#0D062077'],
  sheetOverlay: ['#0c24285c', '#0D06205c'],
  pinShadow: ['#10251f40', '#0D062040'],
  sheetShadow: ['#0c292629', '#0D062029'],
  paper: ['#fffef8', '#24143F'],
  paperText: ['#17342e', '#1B1036'],
  button: ['#075c49', '#361F55'],
  hover: ['#084637', '#563773'],
  soft: ['#e2efea', '#361F55'],
  softHover: ['#c8e4da', '#563773'],
  sectionInk: ['#172f2b', '#FFFFFF'],
  sectionShadow: ['#10251f26', '#0D062026'],
  emphasis: ['#04785d', '#FF4FA3'],
  caption: ['#465956', '#CDB8E6'],
  devSurface: ['#f9e7df', '#361F55'],
  devInk: ['#903911', '#FFFFFF'],
  warning: ['#9d3410', '#FF8A8A'],
  card: ['#074e40', '#341E50'],
  balance: ['#edf3e9', '#361F55'],
  separator: ['#dce5dd', '#FF4FA359'],
  icon: ['#e6eae6', '#432F65'],
  iconInk: ['#62716d', '#CDB8E6'],
  earned: ['#036548', '#FF4FA3'],
  wipe: ['#99371d', '#FF8A8A'],
  quiet: ['#e7efe9', '#361F55'],
  quietText: ['#174b3b', '#FFFFFF'],
  starter: ['#00634c', '#FF4FA3'],
  remove: ['#a23a20', '#FF8A8A'],
  field: ['#abc4b9', '#FF4FA359'],
  detail: ['#46655a', '#CDB8E6'],
  logoInk: ['#101c30', '#1B1036'],
  land: ['#95b3b0', '#1B1036'],
  building: ['#809da8', '#2A1A4F'],
  water: ['#2184a5', '#0B4A5E'],
  park: ['#95b3b0', '#1F2F4A'],
  minor: ['#638999', '#4A3A78'],
  sideRoad: ['#48627e', '#4A3A78'],
  mainRoad: ['#76d4d4', '#8E6BBF'],
  highway: ['#f7ac62', '#D98AA8'],
  label: ['#e2edf6', '#F7E9FF'],
  halo: ['#132039', '#1B1036'],
  fog: ['#08132a', '#0D0620'],
  hex: ['#85cff53a', '#FF4FA326'],
  route: ['#BAFF71', '#2DE2E6'],
  casing: ['#102039', '#0D0620'],
  dimRoad: ['#526981', '#4A3A78'],
  previewLand: ['#ECEEF0', '#F3EEF2'],
  previewWater: ['#D9DEE3', '#DDE3EA'],
  previewBuilding: ['#E2E5E8', '#E5DFE6'],
  previewRoad: ['#FFFFFF', '#F5F5F6'],
  previewEdge: ['#CDD2D8', '#D4CDD6'],
  previewLabel: ['#414956', '#494353'],
  selected: ['#1D4ED8', '#B0136A'],
  other: ['#8A94A3', '#8F879B'],
  controlEdge: ['#8fa6bd', '#BF85BB'],
  levelEnd: ['#baff71', '#FF9E5E'],
} as const satisfies Record<string,readonly [string,string]>

export type Theme = 'Classic'|'Sunset'
type Palette = Record<keyof typeof colors,string>
function column(index:0|1):Palette {
  return Object.fromEntries(Object.entries(colors).map(([key,pair])=>[key,pair[index]])) as Palette
}
export const themes = {Classic:column(0), Sunset:column(1)}

const key='sidequest.theme'
export function readTheme(storage:()=>Pick<Storage,'getItem'>):Theme {
  try { return storage().getItem(key)==='Sunset' ? 'Sunset' : 'Classic' }
  catch { return 'Classic' }
}
export let theme:Theme=typeof window==='undefined' ? 'Classic' : readTheme(()=>window.localStorage)
export let palette=themes[theme]
const listeners=new Set<()=>void>()
export function subscribe(listener:()=>void) {
  listeners.add(listener)
  return ()=>{ listeners.delete(listener) }
}
export function fadeMs() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : navigation.themeFadeMs
}
export function applyInterface() {
  const root=document.documentElement
  root.dataset.theme=theme
  for (const [name,value] of Object.entries(palette)) root.style.setProperty('--'+name,value)
  root.style.setProperty('--theme-time',fadeMs()+'ms')
}
export function selectTheme(next:Theme) {
  if (next===theme) return
  theme=next
  palette=themes[next]
  try { localStorage.setItem(key,next) } catch { /* Keep the in-memory choice. */ }
  applyInterface()
  listeners.forEach(listener=>listener())
}

type Mode='main'|'preview'|'guidance'
const modes=new WeakMap<LibreMap,(mode:Mode)=>void>()
type Paint=Parameters<LibreMap['getPaintProperty']>[1]

// Snapshot Liberty once, before adding game layers. Only change paint properties.
export function attachTheme(map:LibreMap) {
  const base=map.getStyle().layers
  let mode:Mode='main'
  function draw() {
    const p=palette, light=mode==='preview', sunset=theme==='Sunset'
    const duration=fadeMs()
    for (const layer of base) {
      const {id,type}=layer
      const source='source-layer' in layer ? layer['source-layer'] : undefined
      function paint(name:Paint,value:Parameters<LibreMap['setPaintProperty']>[2]) {
        map.setPaintProperty(id,(name+'-transition') as Paint,{duration})
        map.setPaintProperty(id,name,value)
      }
      if (type==='background') paint('background-color',light?p.previewLand:p.land)
      if (type==='symbol') {
        if (layer.layout?.['text-field']) {
          paint('text-color',light?p.previewLabel:p.label)
          paint('text-halo-color',light?p.white:p.halo)
          map.setPaintProperty(id,'text-halo-width',1.35)
        }
        if (layer.layout?.['icon-image']) paint('icon-opacity',light?0:layer.paint?.['icon-opacity'])
      }
      if (!source) continue
      const water=source==='water' || source==='waterway'
      const building=source==='building'
      const park=['park','landcover','landuse'].includes(source)
      const fill=light ? water?p.previewWater:building?p.previewBuilding:p.previewLand
        : water?p.water:building?p.building:park?p.park:p.land
      if (type==='fill') {
        paint('fill-color',light||sunset||water||building ? fill : layer.paint?.['fill-color'])
        if (layer.paint?.['fill-outline-color'])
          paint('fill-outline-color',light||sunset?fill:layer.paint['fill-outline-color'])
        if (layer.paint?.['fill-pattern'])
          map.setPaintProperty(id,'fill-pattern',light||sunset?undefined:layer.paint['fill-pattern'])
      }
      if (type==='fill-extrusion')
        paint('fill-extrusion-color',light||sunset?fill:layer.paint?.['fill-extrusion-color'])
      if (type==='line') {
        const road=source==='transportation'
        const casing=layer.paint?.['line-gap-width'] || /casing|outline/i.test(id)
        if (light) paint('line-color',road&&!casing?p.previewRoad:water?p.previewWater:p.previewEdge)
        else if (road) paint('line-color',mode==='guidance'?p.dimRoad:['match',['get','class'],
          ['motorway','trunk'],p.highway,['primary','secondary'],p.mainRoad,
          ['tertiary','minor'],p.minor,p.sideRoad])
        else paint('line-color',sunset ? water?p.water:p.sideRoad : layer.paint?.['line-color'])
      }
    }
    if (map.getLayer('exploration')) {
      map.setPaintProperty('exploration','raster-opacity-transition',{duration})
      map.setPaintProperty('exploration','raster-opacity',light?0:1)
    }
    for (const [id,color] of Object.entries({'navigation-selected':p.selected,'navigation-muted':p.other,
      guidance:p.route,'guidance-edge':p.casing})) {
      if (!map.getLayer(id)) continue
      map.setPaintProperty(id,'line-color-transition',{duration})
      map.setPaintProperty(id,'line-color',color)
    }
  }
  modes.set(map,next=>{mode=next;draw()})
  const off=subscribe(draw)
  map.on('remove',off)
  draw()
}

export function previewTheme(map:LibreMap) {
  modes.get(map)?.('preview')
  return ()=>modes.get(map)?.('main')
}

export function guidanceTheme(map:LibreMap) {
  const label=map.getStyle().layers.find(l=>l.type==='symbol')?.id
  const id='guidance'
  map.addSource(id,{type:'geojson',data:{type:'FeatureCollection',features:[]}})
  for (const outline of [true,false]) map.addLayer({
    id:outline ? id+'-edge' : id,type:'line',source:id,
    layout:{'line-join':'round','line-cap':'round'},
    paint:{'line-width':outline ? 12 : 8,'line-color':outline ? palette.casing : palette.route,
      'line-opacity':['case',['get','past'],.28,1]},
  },label)
  modes.get(map)?.('guidance')
  return ()=>{
    map.removeLayer(id)
    map.removeLayer(id+'-edge')
    map.removeSource(id)
    modes.get(map)?.('main')
  }
}
