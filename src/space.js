import { W, H, smooth } from './decks.js'

const focalLength = 780

export function project(x, y, z = 0) {
  const scale = focalLength / Math.max(245, focalLength - z)
  return [(x - W / 2) * scale + W / 2, (y - H / 2) * scale + H / 2, scale]
}

export const rockDepth = (y, start) => start * (1 - smooth((y + 55) / 508))

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0))
