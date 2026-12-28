import { distance, type Point } from './cells.ts'
import { navigation as config } from './navigation.config.ts'

export type Mode = keyof typeof config.profiles
export type Place = { name: string, point: Point }
export type Route = { path: Point[], metres: number, seconds: number }
export interface Provider {
  search(text: string, near: Point, signal: AbortSignal): Promise<Place[]>
  routes(start: Point, end: Point, mode: Mode, signal: AbortSignal): Promise<Route[]>
}

export function isPoint(p: unknown): p is Point {
  return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90
}

export function searchable(text: string) {
  return text.trim().length >= config.minimumQuery && text.length <= config.maximumQuery
}

export function directions(start: Point, end: Point, alternatives = true) {
  return {
    coordinates: [start, end],
    ...(alternatives && distance(start,end) <= config.alternativesMetres
      ? { alternative_routes: { target_count: config.maxRoutes } } : {}),
  }
}

export function failure(status: number, code?: number) {
  if (status === 429 || code === 4030) return 'Request limit reached. Please try again later.'
  if (status === 401 || status === 403 || status === 503) return 'Routing unavailable. Check the server configuration or request quota.'
  if (status === 404 || code === 2009 || code === 2010) return 'No route found. Try another point or travel mode.'
  if (code === 2004) return 'This route exceeds the provider’s distance limit.'
  if (status === 504) return 'Request timed out. Please retry.'
  return 'Could not reach openrouteservice. Check your connection and try again.'
}

export function preview(route: Route, now: number) {
  const minutes = Math.max(1,Math.round(route.seconds/60))
  return {
    length: route.metres < 1000 ? Math.round(route.metres)+' m' : (route.metres/1000).toFixed(1)+' km',
    duration: minutes < 60 ? minutes+' min' : Math.floor(minutes/60)+' h '+minutes%60+' min',
    arrival: now + route.seconds*1000,
  }
}

// Only the fields needed by the map leave the proxy. Never forward upstream
// metadata, request URLs, headers or diagnostic text.
type Feature = { geometry?: { coordinates?: unknown }, properties?: {
  name?:string, street?:string, housenumber?:string, city?:string, state?:string, country?:string, summary?: { distance: number, duration: number }
} }
type Reply = { features?: Feature[], error?: {code?: number} }
export type Transport = (path:string, body?:ReturnType<typeof directions>) => Promise<{status:number, data:Reply}>

export async function lookup(send:Transport, text:string, near:Point) {
  const query = new URLSearchParams({q:text.trim(), 'lon':String(near[0]),
    'lat':String(near[1]), limit:String(config.results)})
  const {status,data} = await send('/photon/v1/api?' + query)
  if (status !== 200) return {status, message:failure(status,data.error?.code)}
  const items: Place[] = []
  for (const feature of data.features ?? []) {
    const p = feature.properties
    const address = [p?.housenumber,p?.street].filter(Boolean).join(' ')
    const parts = [p?.name,address,p?.city,p?.state,p?.country]
    const name = [...new Set(parts.filter(part=>typeof part==='string' && part))].join(', ')
    const point = feature.geometry?.coordinates
    if (name && isPoint(point)) items.push({name,point})
  }
  return {status, items:items.slice(0,config.results)}
}

export async function plan(send:Transport, start:Point, end:Point, mode:Mode) {
  const path = '/openrouteservice/v2/directions/' + config.profiles[mode] + '/geojson'
  const body = directions(start,end)
  let reply = await send(path,body)
  if (body.alternative_routes && reply.data.error?.code === 2004)
    reply = await send(path,directions(start,end,false))
  const {status,data} = reply
  if (status !== 200) return {status,message:failure(status,data.error?.code)}
  const items: Route[] = []
  for (const feature of data.features ?? []) {
    const path = feature.geometry?.coordinates
    const summary = feature.properties?.summary
    if (Array.isArray(path) && path.length >= 2 && path.every(isPoint) && summary &&
        Number.isFinite(summary.distance) && Number.isFinite(summary.duration))
      items.push({path,metres:summary.distance,seconds:summary.duration})
  }
  return {status,items:items.slice(0,config.maxRoutes)}
}
