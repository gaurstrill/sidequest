import { Marker, MercatorCoordinate, type Map } from 'maplibre-gl'

import { distance, type Point } from '../../core/cells'
import { bearing } from '../../core/guidance'
import { navigation } from '../../core/navigation.config'
import { movement } from '../../core/grid.config'
import type { Location } from './fog'

export function createPlayer(map: Map, locate: (value?: Location) => void, previewing: () => boolean) {
  const dot = document.createElement('div')
  dot.className = 'player'
  dot.setAttribute('aria-label', 'Player location')
  const ring = document.createElement('div')
  ring.className = 'accuracy'
  const label = document.createElement('span')
  label.textContent = 'Approximate location'
  dot.append(ring, label)
  const marker = new Marker({ element: dot, subpixelPositioning: true })
  let point: [number, number] | undefined
  let metres = 0
  let following = true
  let frame = 0
  let navigating = false
  let heading = 0
  let anchor:Point | undefined
  function follow() {
    if (!point) return
    const top = navigating ? Math.round(map.getContainer().clientHeight/3) : 0
    map.jumpTo({center:point,bearing:navigating ? heading : 0,
      zoom:navigating ? navigation.guidanceZoom : fitZoom(),padding:{top,bottom:0,left:0,right:0}})
  }

  function fitZoom() {
    if (!point || !metres) return 16
    const { clientWidth, clientHeight } = map.getContainer()
    const diameter = 2 * metres * MercatorCoordinate.fromLngLat(point).meterInMercatorCoordinateUnits()
    return Math.min(16, Math.log2(Math.max(1, Math.min(clientWidth, clientHeight) - 48) / (512 * diameter)))
  }
  function resize() {
    if (!point) return
    const units = MercatorCoordinate.fromLngLat(point).meterInMercatorCoordinateUnits()
    ring.style.width = ring.style.height = 2 * metres * units * 512 * 2 ** map.getZoom() + 'px'
  }
  const zoom = map.on('zoom', resize)
  const drag = map.on('dragstart', () => { following = false })
  return {
    guide(direction?:number) {
      navigating = direction !== undefined
      heading = direction ?? 0
      anchor = point
      following = true
      follow()
    },
    move(next: [number, number], accuracy: number, approximate: boolean) {
      dot.classList.toggle('approximate', approximate)
      dot.setAttribute('aria-label', approximate ? label.textContent : 'Player location')
      if (navigating && !approximate && anchor && distance(anchor,next)>=navigation.headingMinMetres) {
        heading=bearing(anchor,next)
        anchor=next
      }
      const first = !point
      cancelAnimationFrame(frame)
      const from = point ?? next
      const duration = first || distance(from,next) > movement.snapMetres ? 0 : movement.glideMs
      const start = performance.now()
      metres = accuracy
      function draw(now: number) {
        const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
        const dx = ((next[0] - from[0] + 540) % 360) - 180
        point = t === 1 ? next : [((from[0] + dx*t + 540) % 360) - 180, from[1] + (next[1]-from[1])*t]
        marker.setLngLat(point)
        if (first) {
          marker.addTo(map)
          following = true
          map.jumpTo({ center: point, zoom: fitZoom() })
        } else if (following && !previewing()) navigating ? follow() : map.jumpTo({center:point})
        resize()
        locate({ point, accuracy })
        if (t < 1) frame = requestAnimationFrame(draw)
      }
      draw(start)
    },
    recentre() {
      following = true
      follow()
    },
    remove() {
      cancelAnimationFrame(frame)
      locate()
      drag.unsubscribe()
      zoom.unsubscribe()
      marker.remove()
    },
  }
}
