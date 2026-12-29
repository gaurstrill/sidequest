import { distance, type Point } from './cells.ts'
import { arriveConfig as config, questConfig, visitRadius } from './missions.config.ts'
import { isPoint } from './navigation.ts'
import { rewards } from './rewards.config.ts'

export type Schedule = {
  id:string, title:string, target:Point, place:string, days:number[], start:string, end:string, goal:number
}
const blank={count:0,verified:0,bonus:false}
export type Arrive = Schedule & typeof blank & {
  type:'arrive', status:'active', last?:string, selfReported?:boolean
}
export type Daily = {date:string, paid:number}
export type ArrivalAction =
  | {kind:'schedule',draft:Schedule}
  | {kind:'report',id:string,weak:boolean}

export function schedule(d:Schedule):Arrive {
  const days=[...new Set(d.days)]
  const time=/^([01]\d|2[0-3]):[0-5]\d$/
  if (!d.title.trim() || d.title.length>questConfig.titleLimit || !d.place.trim() || !isPoint(d.target))
    throw Error('Enter a name and choose a place.')
  if (!time.test(d.start)||!time.test(d.end)||d.start>d.end) throw Error('Choose a window within one day.')
  if (!Number.isInteger(d.goal)||d.goal<1||d.goal>days.length||days.some(day=>!config.days[day]))
    throw Error('Choose enough days for your weekly goal.')
  return {...d,title:d.title.trim(),days,type:'arrive',status:'active',...blank}
}

const pad=(n:number)=>String(n).padStart(2,'0')
export function dateKey(d:Date) {
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
}
export function windowState(m:Arrive,now:number) {
  const d=new Date(now), today=dateKey(d)
  const clock=pad(d.getHours())+':'+pad(d.getMinutes())
  const open=m.days.includes(d.getDay()) && clock>=m.start && clock<=m.end
  d.setDate(d.getDate()-(d.getDay()+6)%7)
  return {today,open,done:m.last===today,reset:!!m.last && m.last<dateKey(d)}
}

export function checkIn(m:Arrive, now:number, daily?:Daily, evidence?:Point|'self') {
  const {today,open,done,reset}=windowState(m,now)
  const current:Arrive=reset?{...m,...blank,last:undefined,selfReported:undefined}:m
  const gps=evidence && evidence!=='self'
  if (!open || done || !evidence || (gps && distance(m.target,evidence)>visitRadius))
    return {quest:current,daily,points:0}
  const count=current.count+1, verified=current.verified+(gps?1:0)
  const paid=daily?.date===today?daily.paid:0
  // A daily award and a weekly bonus together use one paid quest slot.
  const eligible=paid<config.dailyCap
  const pay=gps && eligible
  const bonus=current.bonus || (eligible && count>=m.goal && verified>=count*config.verifiedFraction)
  return {
    quest:{...current,count,verified,bonus,last:today,selfReported:!gps},
    daily:pay || (bonus&&!current.bonus)?{date:today,paid:paid+1}:daily,
    points:(pay?rewards.arrive:0)+(bonus&&!current.bonus?rewards.weekly:0),
  }
}
