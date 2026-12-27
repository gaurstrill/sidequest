export type Level = 'Excellent' | 'Good' | 'Moderate' | 'Low' | 'Poor'
export interface Rule {
  level: Level
  max: number
  position: 'precise' | 'approximate' | 'provisional' | 'hidden'
  unlock: 'immediate' | 'confirmed' | 'never'
  visit: boolean
  xp: boolean
}

export const rules: readonly Rule[] = [
  { level: 'Excellent', max: 25, position: 'precise', unlock: 'immediate', visit: true, xp: true },
  { level: 'Good', max: 50, position: 'precise', unlock: 'immediate', visit: true, xp: true },
  { level: 'Moderate', max: 100, position: 'approximate', unlock: 'confirmed', visit: false, xp: true },
  { level: 'Low', max: 200, position: 'provisional', unlock: 'never', visit: false, xp: false },
  { level: 'Poor', max: Infinity, position: 'hidden', unlock: 'never', visit: false, xp: false },
]
export const confirmation = { count: 3, spacingMs: 5000 }
export const protectPreciseMs = 30000
