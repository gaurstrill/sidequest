import { Marker, MercatorCoordinate, type Map } from 'maplibre-gl'

export function createPlayer(map: Map) {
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
    move(next: [number, number], accuracy: number, approximate: boolean) {
      dot.classList.toggle('approximate', approximate)
      dot.setAttribute('aria-label', approximate ? label.textContent : 'Player location')
      const first = !point
      point = next
      metres = accuracy
      marker.setLngLat(next)
      if (first) {
        marker.addTo(map)
        following = true
        map.jumpTo({ center: next, zoom: fitZoom() })
      } else if (following) map.jumpTo({ center: next })
      resize()
    },
    recentre() {
      following = true
      if (point) map.jumpTo({ center: point, zoom: fitZoom() })
    },
    remove() {
      drag.unsubscribe()
      zoom.unsubscribe()
      marker.remove()
    },
  }
}
