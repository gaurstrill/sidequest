import { dateKey } from './arrive.ts'
import { neighbours, type Point } from './cells.ts'
import { mysteryHex, type Road } from './mystery.ts'
import { riftRules as rules } from './rewards.config.ts'
import type { Action, Journal } from './missions.ts'

export type Tier=keyof typeof rules.bands
export const tiers=Object.keys(rules.bands) as Tier[]
type Slot={hex:string,goal:number,count:number,entered:boolean,swapped:boolean}|{closed:true}
export type Rifts={date:string,power:number,slots:Partial<Record<Tier,Slot>>}
export type Scan={kind:'scan',date:string,origin:Point,roads:Road[],explored:ReadonlySet<string>,random:number,swap?:Tier}
export function daylight(now:number) {
  const hour=new Date(now).getHours()
  return hour>=rules.startHour && hour<rules.endHour
}

function scan(r:Rifts,a:Scan) {
  const excluded=new Set(a.explored)
  for(const slot of Object.values(r.slots))if('hex' in slot)excluded.add(slot.hex)
  let next=r
  for(const tier of tiers) {
    const old=r.slots[tier]
    if(a.swap) {
      if(tier!==a.swap||!old||'closed' in old||old.swapped)continue
    } else if(old)continue
    const hex=mysteryHex(a.origin,a.roads,excluded,a.random,rules.bands[tier])
    if(!hex)continue
    excluded.add(hex)
    const nearby=neighbours(hex,rules.nearbyRings).filter(id=>!a.explored.has(id))
    const slot={hex,goal:Math.min(rules.goal,nearby.length),count:0,entered:false,swapped:!!old}
    next={...next,slots:{...next.slots,[tier]:slot}}
  }
  return next
}

export function advanceRifts(j:Journal,a:Action|Scan,now:number):Journal {
  const date=dateKey(new Date(now))
  let r=j.rifts
  if(r && r.date!==date)r={date,power:r.power,slots:{}}
  let respect=j.respect
  if(a.kind==='scan'&&r&&daylight(now)&&a.date===date)r=scan(r,a)
  if(a.kind==='reading'&&a.unlocked) {
    if(!r && daylight(now)) {
      // One qualifying fix closes the starter, even on a previously visited hex.
      r={date,power:1,slots:{}}
      respect+=rules.starter
    } else if(r) {
      for(const tier of tiers) {
        const slot:Slot|undefined=r.slots[tier]
        if(!slot||'closed' in slot)continue
        const entered:boolean=slot.entered||a.unlocked===slot.hex
        // A connecting line earns exploration credit, but only a fix inside counts as entry.
        const count:number=Math.min(slot.goal,slot.count+a.newHexes)
        if(entered&&count===slot.goal) {
          respect+=rules.bands[tier].reward
          r={...r,power:r.power+1,slots:{...r.slots,[tier]:{closed:true}}}
        } else if(entered!==slot.entered||count!==slot.count) {
          r={...r,slots:{...r.slots,[tier]:{...slot,count,entered}}}
        }
      }
    }
  }
  return r===j.rifts?j:{...j,rifts:r,respect}
}

export function riftReward(before?:Rifts,after?:Rifts) {
  if(!after)return 0
  if(!before)return rules.starter
  return tiers.reduce((sum,t)=>{
    const slot=after.slots[t],prior=before.slots[t]
    return sum+(slot&&'closed' in slot&&prior&&'hex' in prior?rules.bands[t].reward:0)
  },0)
}
