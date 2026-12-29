import { distance, type Point } from './cells.ts'
import { navigation as config } from './navigation.config.ts'

export type Mode = keyof typeof config.profiles
export type Place = { name: string, point: Point }
export type Step = { index:number, instruction:string, road:string, type:number, seconds:number }
export type Route = { steps?:Step[], path: Point[], metres: number, seconds: number }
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
    coordinates: [start, end], instructions:true,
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
  segments?:{steps?:{way_points:number[],instruction:string,name?:string,type:number,duration:number}[]}[],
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

// Sample at equal fractions of travelled length, independent of vertex density.
function sample(path:Point[]):Point[] {
  const lengths = [0]
  for (let i=1;i<path.length;i++) lengths.push(lengths[i-1]+distance(path[i-1],path[i]))
  let j = 1
  return Array.from({length:config.shapeSamples},(_,i)=>{
    const at = lengths[lengths.length-1]*i/(config.shapeSamples-1)
    while (j<path.length-1 && lengths[j]<at) j++
    const t = (at-lengths[j-1])/(lengths[j]-lengths[j-1] || 1)
    const [x,y] = path[j-1]
    return [x+(path[j][0]-x)*t,y+(path[j][1]-y)*t]
  })
}

export function distinctRoutes(routes:Route[]) {
  const shapes:Point[][] = []
  return routes.filter(route=>{
    const points = sample(route.path)
    const duplicate = shapes.some(other=>points.filter((p,i)=>
      distance(p,other[i]) <= config.shapeToleranceMetres
    ).length >= config.shapeOverlap*points.length)
    if (!duplicate) shapes.push(points)
    return !duplicate
  }).slice(0,config.maxRoutes)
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
    {
      const steps:Step[] = []
      for (const segment of feature.properties?.segments ?? []) {
        for (const step of segment.steps ?? []) {
          const index = step.way_points?.[0]
          if (!Number.isInteger(index) || index<0 || index>=path.length ||
              typeof step.instruction!=='string' || !step.instruction) continue
          steps.push({index,instruction:step.instruction,type:step.type,
            road:typeof step.name==='string' && step.name!=='-' ? step.name : '',
            seconds:Number.isFinite(step.duration) ? step.duration : 0})
        }
      }
      items.push({path,metres:summary.distance,seconds:summary.duration,steps})
    }
  }
  return {status,items:distinctRoutes(items)}
}
