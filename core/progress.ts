import { validHex } from './cells.ts'
import { grid } from './grid.config.ts'

export const progressKey = 'sidequest.progress.v2'
export const explorationXP = (count: number) => count * grid.xpPerHex

// Whitelist persisted fields. XP is derived so revisits cannot inflate the total.
export function encode(ids: Iterable<string>) {
  return JSON.stringify({ hexes: [...new Set(ids)].sort(), level: 1, badges: [], missions: [] })
}

export function decode(raw: string | null): Set<string> {
  const ids: unknown = raw && JSON.parse(raw)?.hexes
  return new Set(Array.isArray(ids) ? ids.filter(validHex) : [])
}
