export const width = 2 ** 18
const limit = Math.atan(Math.sinh(Math.PI)) * 180 / Math.PI
const index = (n: number) => Math.max(0, Math.min(width - 1, Math.floor(n)))

export function cell(longitude: number, latitude: number) {
  const lat = Math.max(-limit, Math.min(limit, latitude))
  const y = Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI
  return [index((longitude + 180) / 360 * width), index((1 - y) / 2 * width)] as const
}

export function corner(x: number, y: number): [number, number] {
  return [x / width * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / width))) * 180 / Math.PI]
}

export function reading(lon: number, lat: number, accuracy: number) {
  if (!(Math.abs(lon) <= 180 && Math.abs(lat) <= 90 && accuracy >= 0 && accuracy <= 50)) return null
  return cell(lon, lat).join('/')
}
