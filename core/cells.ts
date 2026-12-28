import { latLngToCell, cellToLatLng, cellToBoundary, isValidCell, getResolution, gridDisk, polygonToCells, greatCircleDistance, UNITS } from 'h3-js'
import { grid } from './grid.config.ts'

export type Point = [number, number] // longitude, latitude

export function cell(lon: number, lat: number) {
  return latLngToCell(lat, lon, grid.resolution)
}

export function validHex(id: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-f]{15}$/.test(id) &&
    isValidCell(id) && getResolution(id) === grid.resolution
}

export function boundary(id: string): Point[] {
  return cellToBoundary(id).map(([lat, lon]) => [lon, lat])
}

export function neighbours(id: string, radius: number) {
  return gridDisk(id, radius)
}

export function distance(a: Point, b: Point) {
  return greatCircleDistance([a[1], a[0]], [b[1], b[0]], UNITS.m)
}

export function visibleHexes(bounds: Point[]) {
  return polygonToCells(bounds, grid.resolution, true)
}

// Trace the actual short segment, including corners a centre-to-centre
// shortest path would skip. H3 boundaries are counterclockwise.
export function line(a: Point, b: Point) {
  const start = cell(...a), end = cell(...b)
  if (start === end) return [end]
  const relative = ([x,y]: Point): Point => [((x-a[0]+540)%360)-180, y-a[1]]
  const [dx,dy] = relative(b)
  const seen = new Set<string>()
  const pending = [start]
  const hits: [number,string][] = []
  while (pending.length) {
    const id = pending.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    let enter = 0, exit = 1
    const vertices = boundary(id).map(relative)
    for (let i = 0; i < vertices.length; i++) {
      const [x,y] = vertices[i]
      const [u,v] = vertices[(i+1) % vertices.length]
      const rate = (u-x)*dy - (v-y)*dx
      const offset = (u-x)*y - (v-y)*x
      if (rate > 0) enter = Math.max(enter,offset/rate)
      else if (rate < 0) exit = Math.min(exit,offset/rate)
      else if (offset > 0) exit = -1
    }
    if (enter >= exit && id !== start && id !== end) continue
    hits.push([enter,id])
    pending.push(...neighbours(id,1))
  }
  return [...new Set([start,...hits.sort(([x],[y]) => x-y).map(([,id]) => id),end])]
}

export function centre(id:string):Point {
  const [lat,lon]=cellToLatLng(id)
  return [lon,lat]
}
