import { confirmation, protectPreciseMs, rules } from './accuracy.config.ts'
import { cell } from './cells.ts'

export function classify(accuracy?: number | null) {
  if (accuracy == null || !Number.isFinite(accuracy) || accuracy < 0) return null
  return rules.find(rule => accuracy <= rule.max) ?? null
}

export interface Tracking {
  last?: { time: number, precise: boolean }
  streak?: { id: string, time: number, count: number }
  latest?: number
}

export function evaluate(state: Tracking, lon: number, lat: number, time: number, accuracy?: number | null) {
  const rule = classify(accuracy)
  const blocked = { show: false, unlock: null, visit: false, xp: false }
  if (!Number.isFinite(time) || (state.latest !== undefined && time <= state.latest))
    return { ...blocked, state, stale: true, rule }

  const next: Tracking = { last: state.last, latest: time }
  const denied = { ...blocked, state: next, stale: false }
  if (!rule || !(Math.abs(lon) <= 180 && Math.abs(lat) <= 90))
    return { ...denied, rule: null }
  if (rule.position === 'hidden' || (rule.position === 'provisional' &&
      state.last?.precise && time - state.last.time < protectPreciseMs))
    return { ...denied, rule }

  next.last = { time, precise: rule.position === 'precise' }
  const id = cell(lon, lat).join('/')
  let eligible = rule.unlock === 'immediate'
  if (rule.unlock === 'confirmed') {
    const prev = state.streak
    // Faster samples don't advance the clock, but a different cell always breaks the streak.
    if (prev?.id !== id) next.streak = { id, time, count: 1 }
    else if (time - prev.time >= confirmation.spacingMs)
      next.streak = { id, time, count: prev.count + 1 }
    else next.streak = prev
    eligible = next.streak.count >= confirmation.count
  }
  return { rule, state: next, stale: false, show: true, unlock: eligible ? id : null,
    visit: rule.visit, xp: eligible && rule.xp }
}
