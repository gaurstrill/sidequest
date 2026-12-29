import {bearing} from '../../core/guidance.ts'
import {centre,distance,type Point} from '../../core/cells.ts'
import {orders,type Dispatch} from '../../core/dispatch.ts'
import {tiers,daylight,type Rifts} from '../../core/rifts.ts'
import type {Quest} from '../../core/missions.ts'
import {windowState} from '../../core/arrive.ts'

export function actionCard(input:{
  quests:Quest[],day:Dispatch,rifts?:Rifts,point?:Point,off:boolean,weak:boolean,
  failure?:string,status:string,now:number,tracking?:string
}){
  const {quests,day,rifts,point,off,weak,status,now,tracking}=input
  if(input.failure)return {kind:'error',title:input.failure,note:status,label:'Try again'}
  const quest=quests.find(q=>q.status==='active'&&(q.type!=='arrive'||(windowState(q,now).open&&!windowState(q,now).done)))
  if(quest?.status==='active'){
    const next=quest.type==='arrive'?quest.count+' of '+quest.goal+' this week · Reach '+quest.place:
      quest.type==='explore'?quest.progress+' of '+quest.goal+' hexes · '+(quest.mystery?'Enter the marked hex':'Explore new ground'):
      quest.type==='visit'?quest.mustLeave?'Leave the area and return':'Reach the marked place':
      quest.type==='favour'?'Favour · '+quest.phase:'Check off when finished'
    return {kind:'quest',title:quest.title,note:next,label:'View quest',detail:quest.id}
  }
  if(off)return {kind:'off',title:'Location is off',note:'Explore with GPS or practise in Training.',label:'Use my location'}
  if(weak||!point)return {kind:'waiting',title:status,note:''}
  if(daylight(now)&&rifts){
    for(const t of tiers){
      const s=rifts.slots[t]
      if(!s||!('hex' in s))continue
      const target=centre(s.hex)
      const metres=Math.round(distance(point,target))
      const dir=['N','NE','E','SE','S','SW','W','NW'][Math.round((bearing(point,target)+360)/45)%8]
      const following=tracking===s.hex||s.entered
      return {kind:'rift',title:t+'-rank rift',hex:s.hex,label:following?'View rift':'Go there',detail:'rift'+t,
        note:(s.entered?'Entered · '+s.count+'/'+s.goal+' new hexes':metres+' m'+(following?' '+dir:''))+' · Closes at midnight'}
    }
  }
  const order=orders(day).find(o=>!day.paid[o.kind])
  if(order)return {kind:'order',title:order.title,note:'Today · '+order.kind,label:'Start',detail:order.kind}
  return {kind:'free',title:'Explore a new area',note:'Today’s orders are complete.'}
}
