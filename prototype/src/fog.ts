import type { Map } from 'maplibre-gl'
import { boundary, cell, neighbours } from '../../core/cells'

// North-up, flat Mercator keeps tile edges parallel to the screen.
export function attachFog(map: Map, unlocked: Set<string>) {
  const canvas = document.createElement('canvas')
  map.getCanvasContainer().append(canvas)
  canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;width:100%;height:100%'
  const ctx = canvas.getContext('2d')!

  function paint() {
    const { clientWidth: w, clientHeight: h } = canvas
    const scale = window.devicePixelRatio
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    ctx.scale(scale, scale)
    ctx.fillStyle = 'rgba(35,39,44,.75)'
    ctx.fillRect(0, 0, w, h)
    const center = map.getCenter()
    const ids = map.getZoom() >= 14 ? neighbours(cell(center.lng, center.lat), 32) : unlocked
    for (const id of ids) {
      ctx.beginPath()
      for (const vertex of boundary(id)) {
        const p = map.project(vertex)
        ctx.lineTo(p.x, p.y)
      }
      ctx.closePath()
      if (unlocked.has(id)) {
        ctx.globalCompositeOperation = 'destination-out'
        ctx.fillStyle = 'black'
        ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
      } else {
        ctx.strokeStyle = '#ffffff22'
        ctx.stroke()
      }
    }
  }
  map.on('move', paint)
  map.on('resize', paint)
  paint()
  return paint
}
