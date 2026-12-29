import { MercatorCoordinate as World, type CanvasSource, type Map as LibreMap } from 'maplibre-gl'
import { boundary, visibleHexes, type Point } from '../../core/cells'
import { fog } from '../../core/grid.config'
import { opacity, shift } from '../../core/exploration'

import { fadeMs, palette, subscribe } from './routeTheme'

export type Location = { point: Point, accuracy: number }

function channels(hex:string) {
  return hex.slice(1).match(/../g)!.map(pair=>parseInt(pair,16))
}

// Keep a north-up, overscanned texture. MapLibre handles bearing and subpixel
// pans. Rebuild geometry only when the viewport leaves the buffer or IDs change.
export function attachFog(map: LibreMap, explored: Set<string>) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const cache = new Map<string, World[]>()
  const fades = new Map<string, number>()
  let location: Location | undefined
  let outlines = new Path2D(), holes = new Path2D()
  let frame = 0
  let tint=channels(palette.fog), grid=channels(palette.hex)
  let from=tint, oldGrid=grid, started=0, duration=0
  const off=subscribe(()=>{
    from=tint
    oldGrid=grid
    started=performance.now()
    duration=fadeMs()
    schedule()
  })
  let center: World, span: number, zoom: number, size: number
  let coordinates: [Point,Point,Point,Point]
  let source: CanvasSource | undefined
  let gridVisible = false
  const pixel = (v: number, origin: number) => size * (.5 + (v - origin) / span)

  function path(id: string, dest: Path2D) {
    let vertices = cache.get(id)
    if (!vertices) {
      vertices = boundary(id).map(p => World.fromLngLat(p))
      cache.set(id, vertices)
    }
    vertices.forEach(({x,y}, i) => {
      const px = pixel(x - Math.round(x - center.x),center.x)
      const py = pixel(y,center.y)
      if (i) dest.lineTo(px,py)
      else dest.moveTo(px,py)
    })
    dest.closePath()
  }

  function rebuild() {
    holes = new Path2D()
    outlines = new Path2D()
    if (cache.size > 24000) cache.clear()
    // Pad by more than one cell radius so partially visible hexes are included.
    const pad = span / 2 + 160 * center.meterInMercatorCoordinateUnits()
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y]) =>
      new World(center.x+x*pad,center.y+y*pad).toLngLat().wrap().toArray())
    const ids = gridVisible ? visibleHexes(corners) : explored
    for (const id of ids) {
      if (explored.has(id)) {
        if (!fades.has(id)) path(id, holes)
      } else if (gridVisible) path(id, outlines)
    }
  }

  function paint() {
    frame = 0
    const now = performance.now()
    const t=duration ? Math.min(1,(now-started)/duration) : 1
    const mix=(start:number[],hex:string)=>channels(hex).map((v,i)=>start[i]+(v-start[i])*t)
    tint=mix(from,palette.fog)
    grid=mix(oldGrid,palette.hex)
    const colour=(alpha:number)=>`rgba(${tint.join(',')},${alpha})`
    let expired = false
    for (const [id, start] of fades) {
      if (now - start >= fog.fadeMs) {
        fades.delete(id)
        expired = true
      }
    }
    if (expired) rebuild()
    ctx.clearRect(0,0,size,size)
    ctx.fillStyle = colour(opacity(null))
    if (location) {
      const p = World.fromLngLat(location.point)
      const offset = shift(location.accuracy)
      const radius = fog.stops[fog.stops.length - 1][0] + offset
      const x = pixel(p.x,center.x), y = pixel(p.y,center.y)
      const g = ctx.createRadialGradient(x,y,0,x,y,radius * p.meterInMercatorCoordinateUnits() * size / span)
      for (const [d] of fog.stops) {
        g.addColorStop((d + offset) / radius, colour(opacity(d + offset,location.accuracy)))
      }
      ctx.fillStyle = g
    }
    ctx.fillRect(0,0,size,size)
    ctx.strokeStyle = `rgba(${grid.slice(0,3).join(',')},${grid[3]/255})`
    ctx.lineWidth = .8
    ctx.stroke(outlines)
    // Fill all permanent holes in a single nonzero winding pass. Shared
    // edges cancel before antialiasing, avoiding fine lines between hexes.
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = palette.fog
    ctx.fill(holes)
    for (const [id, start] of fades) {
      const polygon = new Path2D()
      path(id, polygon)
      ctx.globalAlpha = (now - start) / fog.fadeMs
      ctx.fill(polygon)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    source?.play()
    if (fades.size || t<1) schedule()
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint)
  }
  function update() {
    const z = map.getZoom()
    const c = World.fromLngLat(map.getCenter())
    const { clientWidth: w, clientHeight: h } = map.getContainer()
    const diagonal = Math.hypot(w,h)
    const needed = diagonal / (512 * 2 ** z)
    if (center && gridVisible === (z >= fog.outlineMinZoom) && Math.abs(z-zoom) < .65 &&
        Math.max(Math.abs(c.x-center.x), Math.abs(c.y-center.y)) * 2 + needed < span) return
    center = c
    zoom = z
    gridVisible = z >= fog.outlineMinZoom
    span = needed * 1.4
    size = Math.min(2048, Math.ceil(diagonal * 1.4))
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size
    const corner = (x: number,y: number): Point =>
      new World(c.x + x * span/2,c.y + y * span/2).toLngLat().toArray()
    coordinates = [corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)]
    rebuild()
    cancelAnimationFrame(frame)
    paint()
    source?.setCoordinates(coordinates)
  }
  update()
  map.addSource('exploration', {type:'canvas', canvas, coordinates: coordinates!, animate:false})
  source = map.getSource<CanvasSource>('exploration')!
  const layers = map.getStyle().layers
  map.addLayer({ id:'exploration', source:'exploration', type:'raster',
    paint:{ 'raster-fade-duration':0 } })
  for (const layer of layers) {
    if (layer.type !== 'symbol' && 'source-layer' in layer &&
        layer['source-layer'] === 'transportation') map.moveLayer(layer.id)
  }
  for (const layer of layers) if (layer.type === 'symbol') map.moveLayer(layer.id)
  map.on('move',update)
  map.on('resize',update)
  map.on('render', () => source?.pause())
  map.on('remove', () => { off(); cancelAnimationFrame(frame) })
  return {
    locate(value?: Location) { location = value; schedule() },
    useCells(ids:Set<string>) {
      explored=ids
      fades.clear()
      rebuild()
      schedule()
    },
    reveal(ids: string[]) {
      for (const id of ids) fades.set(id, performance.now())
      if (!explored.size) fades.clear()
      rebuild()
      schedule()
    },
  }
}
