import { clamp } from './decks.js'
import { project } from './space.js'

export const sun = [-.75, -.45, .48]

export function illumination(nx, ny, nz) {
  const incidence = nx * sun[0] + ny * sun[1] + nz * sun[2]
  return Math.max(0, incidence)
}

export function haloAt(z, radius, power) {
  const [, , scale] = project(200, 380, z)
  const depth = Math.exp(-Math.max(0, -z) / 340)
  return {
    radius: radius * scale,
    alpha: clamp(power * depth * Math.min(1.18, scale), 0, .9),
  }
}
