export const grid = { resolution: 10, xpPerHex: 1 } as const

export const movement = { gapMs: 10_000, gapMetres: 300, snapMetres: 500, glideMs: 800 }
export const fog = {
  stops: [[0, 0], [50, 0], [150, .1], [500, .45], [1000, .9]],
  fadeMs: 500,
  outlineMinZoom: 14,
} as const
