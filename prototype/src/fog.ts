import type { Map } from 'maplibre-gl'
import { cell, corner } from '../../core/cells'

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
    ctx.fillStyle = 'rgba(101,110,120,.68)'
    ctx.fillRect(0, 0, w, h)
    const start = map.unproject([0, 0])
    const [x, y] = cell(start.lng, start.lat)
    const origin = map.project(corner(x, y))
    const size = map.project(corner(x + 1, y)).x - origin.x
    if (size <= 0) return
    if (size >= 12) {
      ctx.strokeStyle = 'rgba(255,255,255,.26)'
      ctx.beginPath()
      for (let i = origin.x; i < w; i += size) {
        ctx.moveTo(i, 0)
        ctx.lineTo(i, h)
      }
      for (let j = origin.y; j < h; j += size) {
        ctx.moveTo(0, j)
        ctx.lineTo(w, j)
      }
      ctx.stroke()
    }
    for (const key of unlocked) {
      const [a, b] = key.split('/').map(Number)
      ctx.clearRect(origin.x + (a - x) * size, origin.y + (b - y) * size, size, size)
    }
  }
  map.on('move', paint)
  map.on('resize', paint)
  map.on('load', paint)
  paint()
  return paint
}
