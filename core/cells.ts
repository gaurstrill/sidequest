import { latLngToCell, cellToBoundary, isValidCell, getResolution, gridDisk } from 'h3-js'
import { grid } from './grid.config.ts'

export type Point = [number, number] // longitude, latitude

export function cell(lon: number, lat: number) {
  return latLngToCell(lat, lon, grid.resolution)
}

export function validHex(id: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-f]{15}$/.test(id) &&
    isValidCell(id) && getResolution(id) === grid.resolution
}

export function boundary(id: string): Point[] {
  return cellToBoundary(id).map(([lat, lon]) => [lon, lat])
}

export function neighbours(id: string, radius: number) {
  return gridDisk(id, radius)
}
