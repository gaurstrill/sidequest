import {advanceRifts,type Scan} from './rifts.ts'
import { dateKey } from './arrive.ts'
import { update, type Action, type Journal } from './missions.ts'
import { dispatchConfig as rules } from './rewards.config.ts'

export const kinds=['Explore','Routine','Indoor'] as const
export type Kind=typeof kinds[number]
export type Dispatch={date:string, explored:number, swapped?:Kind, paid:Partial<Record<Kind,number>>}
export type OrderAction={kind:'swap'|'reportOrder',date:string,order:Kind}
export function today(now:number):Dispatch {
  return {date:dateKey(new Date(now)),explored:0,paid:{}}
}
export function orders(day:Dispatch) {
  // Use the local calendar date for rotation, independent of DST or time of day.
  const index=Math.floor(Date.parse(day.date)/86400000)
  const rotation=(kind:Kind)=>index+Number(day.swapped===kind)
  const goal=rules.exploreGoals[rotation('Explore')%rules.exploreGoals.length]
  const routine=rules.routine[rotation('Routine')%rules.routine.length]
  const indoor=rules.indoor[rotation('Indoor')%rules.indoor.length]
  return [
    {kind:'Explore',title:'Explore '+goal+' new '+(goal===1?'hex':'hexes'),goal},
    {kind:'Routine',title:routine,goal:1},
    {kind:'Indoor',title:indoor,goal:1},
  ] as const
}
export const allPaid=(day:Dispatch)=>kinds.every(k=>day.paid[k]!==undefined)
export function dispatchPaid(day?:Dispatch) {
  if(!day)return 0
  return kinds.reduce((sum,k)=>sum+(day.paid[k]??0),0)+(allPaid(day)?rules.bonus:0)
}
export function discipline(j:Journal) {
  return j.discipline??j.missions.reduce((n,m)=>n+(m.type==='arrive'?m.count:0),0)
}

// Run the existing quest engine first. Only a new Arrive completion or a new
// eligible hex can verify an order. A payment record also serves as its receipt.
export function advance(j:Journal,a:Action|OrderAction|Scan,now:number):Journal {
  if(a.kind==='scan')return advanceRifts(j,a,now)
  const base=advanceOrders(j,a,now)
  return 'order' in a?base:advanceRifts(base,a,now)
}

function advanceOrders(j:Journal,a:Action|OrderAction,now:number):Journal {
  const fresh=today(now)
  const day=j.dispatch?.date===fresh.date?j.dispatch:fresh
  let next=day
  const base='order' in a?j:update(j,a,now)
  let respect=base.respect
  let arrivals=0
  function pay(kind:Kind,verified:boolean) {
    if(next.paid[kind]!==undefined)return
    const amount=verified?rules.verified:rules.reported
    next={...next,paid:{...next.paid,[kind]:amount}}
    respect+=amount+(allPaid(next)?rules.bonus:0)
  }
  if(a.kind==='reading'||a.kind==='report') {
    for(const m of base.missions) {
      if(m.type!=='arrive'||m.last!==day.date)continue
      const old=j.missions.find(q=>q.id===m.id)
      if(old?.type==='arrive'&&old.last!==m.last) {
        arrivals++
        pay('Routine',!m.selfReported)
      }
    }
    if(a.kind==='reading'&&a.newHexes>0&&!day.paid.Explore) {
      const goal=orders(day)[0].goal
      next={...next,explored:Math.min(goal,day.explored+a.newHexes)}
      if(next.explored===goal)pay('Explore',true)
    }
  } else if((a.kind==='swap'||a.kind==='reportOrder')&&a.date===day.date&&!day.paid[a.order]) {
    if(a.kind==='swap'&&!day.swapped) next={...day,swapped:a.order,explored:a.order==='Explore'?0:day.explored}
    if(a.kind==='reportOrder'&&a.order!=='Explore')pay(a.order,false)
  }
  if(base===j&&next===j.dispatch)return j
  return {...base,dispatch:next,respect,discipline:discipline(j)+arrivals}
}
