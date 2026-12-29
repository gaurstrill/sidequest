import type { Rifts } from './rifts.ts'
import type { Dispatch } from './dispatch.ts'
import { checkIn, schedule, type Arrive, type ArrivalAction, type Daily } from './arrive.ts'
import { changeFavour, sendFavour, type Favour, type FavourAction } from './favours.ts'
import { cell, distance, type Point } from './cells.ts'
import { rewards } from './rewards.config.ts'
import { mysteryHex, type Road } from './mystery.ts'
import { questConfig, visitRadius } from './missions.config.ts'

type Details = { id: string, title: string, deadline?: number }
export type Draft = Details & (
  | { type: 'manual' }
  | { type: 'visit', target: Point }
  | { type: 'explore', goal: number }
)
type State = {
  progress: number
  mustLeave: boolean
  reward: number
}
type Active = Draft & State & {status:'active', mystery?:string}
type Ended = Details & State & {status:'completed'|'expired', type:Draft['type'], goal?:number}
export type Quest = Active | Ended | Favour | Arrive
export type Journal = { rifts?:Rifts, dispatch?:Dispatch, discipline?:number, daily?:Daily, missions: Quest[], respect: number }
export type Action = FavourAction | ArrivalAction
  | {kind:"alex",point:Point,visit:boolean}
  | { kind: 'create', draft: Draft, position?: Point }
  | { kind: 'manual' | 'delete', id: string }
  | { kind: 'reading', unlocked?:string|null, point: Point, visit: boolean, newHexes: number, added?: readonly string[] }
  | { kind:'mystery', id:string, swap:boolean, origin:Point, roads:Road[], explored:ReadonlySet<string>, random:number }
  | { kind:'explore', id:string, goal:number }
  | { kind: 'tick' }

export const inside = (metres: number) => metres <= visitRadius

// Only active quests retain destinations. Never save the GPS reading that completed a quest.
function finish(m:Active,status:Ended['status']):Ended {
  const {id,title,type,progress,reward,deadline}=m
  return {id,title,type,progress,reward,deadline,status,mustLeave:false,
    ...(type==='explore'?{goal:m.goal}:{})}
}

// Scrub destinations left on finished v2 records, including already expired visits.
export function cleanQuest(m:Quest):Quest {
  if (m.status==='active') return m
  if (m.type==='favour') {
    const {place,hex,...closed}=m
    return closed
  }
  const {target,mystery,...ended}=m as Ended & {target?:Point,mystery?:string}
  return ended
}

export function update(journal: Journal, action: Action, now: number): Journal {
  if (action.kind==='explore') {
    if (!questConfig.goals.some(n=>n===action.goal)) throw Error('Choose a listed hex goal.')
    return update(journal,{kind:'create',draft:{id:action.id,title:'Explore '+action.goal+' new hexes',
      type:'explore',goal:action.goal}},now)
  }
  let {respect,daily} = journal
  const missions = journal.missions.map((m): Quest => {
    if (m.type==='arrive') {
      const evidence=action.kind==='reading' && action.visit ? action.point :
        action.kind==='report' && action.id===m.id && action.weak ? 'self' : undefined
      const outcome=checkIn(m,now,daily,evidence)
      daily=outcome.daily
      respect+=outcome.points
      return outcome.quest
    }
    if (m.type==='favour' && m.phase==='accepted' && !m.reached &&
        (action.kind==='reading'||action.kind==='alex') && action.visit &&
        m.helper===(action.kind==='alex'?'Alex':'You') && m.hex===cell(...action.point))
      return {...m,reached:true}
    if (m.type==='favour') return changeFavour(m,action.kind==='favour'?action:undefined,now)
    if (m.status !== 'active') return m
    if (m.deadline !== undefined && now > m.deadline) return finish(m,'expired')
    let progress = m.progress
    if (m.type === 'visit' && action.kind === 'reading' && action.visit) {
      if (!inside(distance(action.point, m.target))) return m.mustLeave ? { ...m, mustLeave: false } : m
      if (m.mustLeave) return m
    } else if (m.type === 'explore' && action.kind === 'reading' && action.newHexes > 0) {
      if (m.mystery && !action.added?.includes(m.mystery)) return m
      progress = Math.min(m.goal, progress + action.newHexes)
      if (progress < m.goal) return { ...m, progress }
    } else if (!(m.type === 'manual' && action.kind === 'manual' && m.id === action.id)) return m
    respect += m.reward
    return finish({...m,progress},'completed')
  })
  if (action.kind==='schedule' && !missions.some(m=>m.id===action.draft.id))
    missions.unshift(schedule(action.draft))
  if (action.kind==='send' && !missions.some(m=>m.id===action.draft.id))
    missions.unshift(sendFavour(action.draft,action.actor,now))
  if (action.kind==='mystery') {
    const existing=missions.find(m=>m.id===action.id)
    if (action.swap ? existing?.status!=='active' || existing.type!=='explore' || !existing.mystery : !!existing)
      throw Error('This quest is no longer available.')
    const excluded=new Set(action.explored)
    for (const m of missions) if (m.status==='active' && m.type==='explore' && m.mystery) excluded.add(m.mystery)
    const mystery=mysteryHex(action.origin,action.roads,excluded,action.random)
    if (!mystery) throw Error('No eligible public walking roads found. Try again in another area.')
    if (existing && existing.type==='explore' && existing.status==='active') {
      missions[missions.indexOf(existing)]={...existing,mystery}
    } else {
      missions.unshift({id:action.id,title:'Mystery hex',type:'explore',goal:1,mystery,
        status:'active',progress:0,mustLeave:false,reward:rewards.explore})
    }
  }
  if (action.kind === 'create') {
    const d = action.draft
    if (!d.title.trim() || d.title.length>questConfig.titleLimit || missions.some(m => m.id === d.id) ||
        (d.deadline !== undefined && (!Number.isFinite(d.deadline) || d.deadline <= now)) ||
        (d.type === 'explore' && (!Number.isSafeInteger(d.goal) || d.goal < 1)))
      throw new Error('Enter a title, a positive goal and a future deadline if selected.')
    missions.unshift({ ...d, title: d.title.trim(), status: 'active', reward: rewards[d.type],
      progress: 0, mustLeave: d.type === 'visit' && !!action.position && inside(distance(action.position, d.target)) })
  }
  if (action.kind === 'delete') return { ...journal,respect, missions: missions.filter(m => m.type==='favour' || m.id !== action.id) }
  return missions.length === journal.missions.length && missions.every((m,i) => m === journal.missions[i])
    ? journal : { ...journal, missions, respect, ...(daily?{daily}:{}) }
}
