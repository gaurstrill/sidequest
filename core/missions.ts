import { distance, type Point } from './cells.ts'
import { rewards } from './rewards.config.ts'
import { visitRadius } from './missions.config.ts'

type Details = { id: string, title: string, deadline?: number }
export type Draft = Details & (
  | { type: 'manual' }
  | { type: 'visit', target: Point }
  | { type: 'explore', goal: number }
)
export type Mission = Draft & {
  status: 'active' | 'completed' | 'expired'
  progress: number
  mustLeave: boolean
  reward: number
}
export type Journal = { missions: Mission[], respect: number }
export type Action =
  | { kind: 'create', draft: Draft, position?: Point }
  | { kind: 'manual' | 'delete', id: string }
  | { kind: 'reading', point: Point, visit: boolean, newHexes: number }
  | { kind: 'tick' }

export const inside = (metres: number) => metres <= visitRadius

// Only user-selected destinations and deadlines belong in the journal.
// Readings are transient inputs. Hex counts come from the existing deduplicated unlocks.
export function update(journal: Journal, action: Action, now: number): Journal {
  let respect = journal.respect
  const missions = journal.missions.map((m): Mission => {
    if (m.status !== 'active') return m
    if (m.deadline !== undefined && now > m.deadline) return { ...m, status: 'expired' }
    let progress = m.progress
    if (m.type === 'visit' && action.kind === 'reading' && action.visit) {
      if (!inside(distance(action.point, m.target))) return m.mustLeave ? { ...m, mustLeave: false } : m
      if (m.mustLeave) return m
    } else if (m.type === 'explore' && action.kind === 'reading' && action.newHexes > 0) {
      progress = Math.min(m.goal, progress + action.newHexes)
      if (progress < m.goal) return { ...m, progress }
    } else if (!(m.type === 'manual' && action.kind === 'manual' && m.id === action.id)) return m
    respect += m.reward
    return { ...m, progress, status: 'completed' }
  })
  if (action.kind === 'create') {
    const d = action.draft
    if (!d.title.trim() || missions.some(m => m.id === d.id) ||
        (d.deadline !== undefined && (!Number.isFinite(d.deadline) || d.deadline <= now)) ||
        (d.type === 'explore' && (!Number.isSafeInteger(d.goal) || d.goal < 1)))
      throw new Error('Enter a title, a positive goal and a future deadline if selected.')
    missions.unshift({ ...d, title: d.title.trim(), status: 'active', reward: rewards[d.type],
      progress: 0, mustLeave: d.type === 'visit' && !!action.position && inside(distance(action.position, d.target)) })
  }
  if (action.kind === 'delete') return { respect, missions: missions.filter(m => m.id !== action.id) }
  return missions.length === journal.missions.length && missions.every((m,i) => m === journal.missions[i])
    ? journal : { missions, respect }
}
