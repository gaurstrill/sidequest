import { distance, line, type Point } from './cells.ts'
import { fog, movement } from './grid.config.ts'
import type { evaluate } from './accuracy.ts'

export type Fix = { point: Point, time: number, id: string }
export function explore(previous: Fix | undefined, result: ReturnType<typeof evaluate>, point: Point) {
  if (result.stale) return { previous, ids: [] }
  const id = result.unlock
  if (!id || result.rule?.position !== 'precise')
    return { previous: undefined, ids: id ? [id] : [] }
  const time = result.state.latest!
  const connect = previous && time > previous.time && time - previous.time <= movement.gapMs &&
    distance(previous.point, point) <= movement.gapMetres
  return { previous: { point, time, id }, ids: connect ? line(previous.point, point) : [id] }
}

export const shift = (accuracy: number) => Math.max(0, accuracy - fog.stops[1][0])
export const outerOpacity = fog.stops[fog.stops.length - 1][1]

export function opacity(metres: number | null, accuracy = 0, explored = false): number {
  if (explored) return 0
  if (metres === null) return outerOpacity
  const d = Math.max(0, metres - shift(accuracy))
  for (let i = 1; i < fog.stops.length; i++) {
    const [end, to] = fog.stops[i]
    const [start, from] = fog.stops[i - 1]
    if (d === end) return to
    if (d < end) return from + (to - from) * ((d - start) / (end - start))
  }
  return outerOpacity
}
