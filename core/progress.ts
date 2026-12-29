import { wallet,type Favour } from './favours.ts'
import { discipline } from './dispatch.ts'
import { cleanQuest, update, type Journal } from './missions.ts'
import { validHex } from './cells.ts'
import { badges, progression, ranks } from './rewards.config.ts'

export const legacyKey = 'sidequest.progress.v2'
export const progressKey = 'sidequest.progress.v3'
export const explorationXP = (count: number) => count * progression.xpPerHex

export function runner(hexes:number,journal:Journal,remote?:{points?:number,missions:Favour[]}) {
  const local=wallet(journal,'You')
  const connections=local.points+(remote?.points??0)
  const bonds=journal.missions.filter(m=>m.type==='favour'&&m.phase==='confirmed').length+
    (remote?.missions.filter(m=>m.phase==='confirmed').length??0)
  return {...profile(hexes,journal.respect,connections),stats:{
    Scout:hexes,Discipline:discipline(journal),Bond:bonds,Power:journal.rifts?.power??0,
  }}
}

export function levelStart(level:number) {
  const n=level-1
  return n*progression.pointsPerLevel+progression.stepIncrease*n*(n-1)/2
}

export function profile(hexes: number, respect: number, connections=0) {
  const xp = explorationXP(hexes)
  const total = xp + respect + connections
  const {pointsPerLevel,stepIncrease}=progression
  const b=pointsPerLevel-stepIncrease/2
  const level=1+Math.floor((Math.sqrt(b*b+2*stepIncrease*total)-b)/stepIncrease)
  const step=pointsPerLevel+(level-1)*stepIncrease
  const rank=ranks.filter(r=>r.level<=level).at(-1)!.name
  const stats = { hexes, respect }
  const collection = badges.map(b => ({
    ...b, value: Math.min(stats[b.metric], b.goal), earned: stats[b.metric] >= b.goal,
  }))
  return { xp, respect, hexes, connections, total, level, rank, step, within: total-levelStart(level), collection }
}

export function unlocks(before: ReturnType<typeof profile>, after: ReturnType<typeof profile>, daily=0, rift=0) {
  const messages: string[] = []
  const quest=after.respect-before.respect-daily-rift
  if (rift>0) messages.push(`Rift closed · +${rift} Respect Points`)
  if (quest>0) messages.push(`Quest passed! +${quest} Respect Points`)
  if (daily>0) messages.push(`Dispatch · +${daily} Respect Points`)
  if (after.xp > before.xp) messages.push(`+${after.xp - before.xp} Exploration XP`)
  for (const badge of after.collection) {
    if (badge.earned && !before.collection.some(b => b.id === badge.id && b.earned))
      messages.push(`Badge unlocked · ${badge.name}`)
  }
  return messages
}

// Whitelist persisted fields. XP is derived so revisits cannot inflate the total.
export function encode(ids: Iterable<string>, journal: Journal = { missions: [], respect: 0 }) {
  const hexes = [...new Set(ids)].sort()
  const { level, collection } = runner(hexes.length,journal)
  return JSON.stringify({ rifts:journal.rifts, dispatch:journal.dispatch, discipline:journal.discipline, daily:journal.daily, hexes, level, badges: collection.filter(b => b.earned).map(b => b.id),
    missions: journal.missions.map(cleanQuest), respect: journal.respect })
}

export function decode(raw: string | null): Set<string> {
  const ids: unknown = raw && JSON.parse(raw)?.hexes
  return new Set(Array.isArray(ids) ? ids.filter(validHex) : [])
}

export function readJournal(raw: string | null): Journal {
  const data = raw && JSON.parse(raw)
  return {
    ...(data?.rifts?{rifts:data.rifts}:{}),
    ...(data?.dispatch?{dispatch:data.dispatch}:{}),
    ...(Number.isSafeInteger(data?.discipline)?{discipline:data.discipline}:{}),
    ...(data?.daily?{daily:data.daily}:{}),
    missions: Array.isArray(data?.missions) ? data.missions.map(cleanQuest) : [],
    respect: Number.isSafeInteger(data?.respect) ? data.respect : 0,
  }
}


export function migrateProgress(raw:string|null,now:number) {
  const journal=update(readJournal(raw),{kind:'tick'},now)
  return encode(decode(raw),journal)
}
