import { cell, centre, distance, type Point } from './cells.ts'
import { questConfig } from './missions.config.ts'

export type Road = { tags:Record<string,unknown>, points:Point[] }
const {sampleMetres}=questConfig.mystery


// OpenMapTiles encodes restricted access as false or "no". Only use
// pedestrian ways or minor roads with affirmative public foot access.
export function walkable(tags:Road['tags']) {
  const permitted=(v:unknown)=>v==='yes'||v==='designated'||v==='public'
  if ((tags.access!=null && !permitted(tags.access)) ||
      (tags.foot!=null && !permitted(tags.foot)) ||
      tags.service || tags.brunnel || tags.indoor || tags.toll || tags.construction) return false
  return (tags.class==='path' && ['pedestrian','footway'].includes(String(tags.subclass))) ||
    (tags.class==='minor' && permitted(tags.foot))
}

export function mysteryHex(origin:Point,roads:Road[],excluded:ReadonlySet<string>,random:number,
  range:{minMetres:number,maxMetres:number}=questConfig.mystery) {
  const {minMetres,maxMetres}=range
  const inRange=(d:number)=>d>=minMetres && d<=maxMetres
  const eligible=new Set<string>()
  for (const {tags,points} of roads) {
    if (!walkable(tags)) continue
    for (let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i]
      const length=distance(a,b)
      if (!length || distance(origin,a)>maxMetres+length) continue
      const steps=Math.ceil(length/sampleMetres)
      for (let j=0;j<=steps;j++) {
        const t=j/steps
        const p:Point=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
        if (!inRange(distance(origin,p))) continue
        const id=cell(...p)
        if (!excluded.has(id) && !eligible.has(id) && inRange(distance(origin,centre(id))))
          eligible.add(id)
      }
    }
  }
  return [...eligible][Math.floor(random*eligible.size)]
}
