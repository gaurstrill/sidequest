import { classify } from './accuracy.ts'
import { distance, type Point } from './cells.ts'
import { navigation as config } from './navigation.config.ts'
import type { Mode, Route } from './navigation.ts'

export type Reading = {point:Point, accuracy:number, time:number}
export function course(route:Route) {
  const lengths = [0]
  for (let i=1;i<route.path.length;i++)
    lengths.push(lengths[i-1]+distance(route.path[i-1],route.path[i]))
  return {route,lengths,total:lengths[lengths.length-1],steps:route.steps ?? []}
}
type Course = ReturnType<typeof course>
const rad = Math.PI/180
export function bearing(a:Point,b:Point) {
  return Math.atan2((b[0]-a[0])*Math.cos(a[1]*rad),b[1]-a[1])/rad
}
function interpolate(a:Point,b:Point,t:number):Point {
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
}
export function position(c:Course,along:number) {
  const i = c.lengths.findIndex((m,j)=>j>0 && m>=along)
  if (i<0) return c.route.path[c.route.path.length-1]
  const t = (along-c.lengths[i-1])/(c.lengths[i]-c.lengths[i-1] || 1)
  return interpolate(c.route.path[i-1],c.route.path[i],t)
}

// Local tangent-plane projection onto each segment, with distances in metres.
function match(c:Course,p:Point) {
  const scale = Math.cos(p[1]*rad)
  let gap = Infinity, along = 0
  for (let i=1;i<c.route.path.length;i++) {
    const a=c.route.path[i-1], b=c.route.path[i]
    const x=(b[0]-a[0])*scale, y=b[1]-a[1]
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*scale*x+(p[1]-a[1])*y)/(x*x+y*y || 1)))
    const d=distance(p,interpolate(a,b,t))
    if (d<gap) {
      gap=d
      along=c.lengths[i-1]+t*(c.lengths[i]-c.lengths[i-1])
    }
  }
  return {gap,along}
}

export function begin(route:Route,lastRequest=-Infinity) {
  return {course:course(route),along:0,off:0,lastRequest,arrived:false,paused:'',
    latest:-Infinity,precise:false}
}
export type Guidance = ReturnType<typeof begin>
export function advance(g:Guidance,fix:Reading,mode:Mode,end:Point):Guidance {
  if (fix.time<=g.latest || g.arrived) return g
  const rule=classify(fix.accuracy)
  const precise=rule?.position==='precise'
  const next={...g,latest:fix.time,precise,paused:'',off:0}
  if (!rule || rule.position==='provisional' || rule.position==='hidden')
    return {...next,paused:rule ? rule.level+' GPS accuracy · Turns paused until accuracy improves.' : 'GPS unavailable · Turns paused.'}
  if (precise && distance(fix.point,end)<=config.arrivalMetres) return {...next,arrived:true}
  const {gap,along}=match(g.course,fix.point)
  if (gap>config.offRouteMetres[mode]) return {...next,off:precise ? g.off+1 : 0}
  return {...next,along:Math.max(g.along,along)}
}
export function canReroute(g:Guidance,now:number) {
  return g.precise && !g.arrived && g.off>=config.rerouteReadings && now-g.lastRequest>=config.rerouteWaitMs
}

export function guidanceInfo({course:c,along}:Guidance) {
  const {steps,lengths,total}=c
  const index=steps.findIndex(s=>lengths[s.index]>along)
  const turn=index<0 ? steps.length-1 : index
  const metres=Math.max(0,total-along)
  const toTurn=Math.max(0,(lengths[steps[turn]?.index] ?? total)-along)
  const current=steps[turn-1]
  const remaining=current ? current.seconds*toTurn/(lengths[steps[turn].index]-lengths[current.index] || 1)
    + steps.slice(turn).reduce((n,s)=>n+s.seconds,0) : 0
  return {turn,toTurn,metres,seconds:remaining || c.route.seconds*metres/(total || 1)}
}

export function simulatePoint(c:Course,along:number,speed:number,wrong:boolean):Point {
  const p=position(c,along)
  const next=position(c,along+speed/3.6*config.simulationMs/1000)
  if (!wrong) return next
  const angle=(bearing(p,next)+90)*rad
  const delta=config.detourMetres/distance([0,0],[0,1])
  return [p[0]+delta*Math.sin(angle)/Math.cos(p[1]*rad),p[1]+delta*Math.cos(angle)]
}
