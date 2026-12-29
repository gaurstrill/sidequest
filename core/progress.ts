import { cleanQuest, update, type Journal } from './missions.ts'
import { validHex } from './cells.ts'
import { badges, progression } from './rewards.config.ts'

export const legacyKey = 'sidequest.progress.v2'
export const progressKey = 'sidequest.progress.v3'
export const explorationXP = (count: number) => count * progression.xpPerHex

export function profile(hexes: number, respect: number) {
  const xp = explorationXP(hexes)
  const total = xp + respect
  const step = progression.pointsPerLevel
  const level = 1 + Math.floor(total / step)
  const stats = { hexes, respect }
  const collection = badges.map(b => ({
    ...b, value: Math.min(stats[b.metric], b.goal), earned: stats[b.metric] >= b.goal,
  }))
  return { xp, respect, hexes, total, level, step, within: total % step, collection }
}

export function unlocks(before: ReturnType<typeof profile>, after: ReturnType<typeof profile>) {
  const messages: string[] = []
  if (after.respect > before.respect) messages.push(`Quest passed! +${after.respect - before.respect} Respect Points`)
  if (after.xp > before.xp) messages.push(`+${after.xp - before.xp} Exploration XP`)
  if (after.level > before.level) messages.push(`Level ${after.level} reached`)
  for (const badge of after.collection) {
    if (badge.earned && !before.collection.some(b => b.id === badge.id && b.earned))
      messages.push(`Badge unlocked · ${badge.name}`)
  }
  return messages
}

// Whitelist persisted fields. XP is derived so revisits cannot inflate the total.
export function encode(ids: Iterable<string>, journal: Journal = { missions: [], respect: 0 }) {
  const hexes = [...new Set(ids)].sort()
  const { level, collection } = profile(hexes.length, journal.respect)
  return JSON.stringify({ daily:journal.daily, hexes, level, badges: collection.filter(b => b.earned).map(b => b.id),
    missions: journal.missions.map(cleanQuest), respect: journal.respect })
}

export function decode(raw: string | null): Set<string> {
  const ids: unknown = raw && JSON.parse(raw)?.hexes
  return new Set(Array.isArray(ids) ? ids.filter(validHex) : [])
}

export function readJournal(raw: string | null): Journal {
  const data = raw && JSON.parse(raw)
  return {
    ...(data?.daily?{daily:data.daily}:{}),
    missions: Array.isArray(data?.missions) ? data.missions.map(cleanQuest) : [],
    respect: Number.isSafeInteger(data?.respect) ? data.respect : 0,
  }
}


export function migrateProgress(raw:string|null,now:number) {
  const journal=update(readJournal(raw),{kind:'tick'},now)
  return encode(decode(raw),journal)
}
