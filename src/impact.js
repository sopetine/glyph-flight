import { clamp } from './decks.js'

export const blastProfiles = {
  nova: { duration: .36, radius: 57, color: 4, kick: 2.5, sparks: 18 },
  hit: { duration: .23, radius: 27, color: 4, kick: 0, sparks: 8 },
  split: { duration: .63, radius: 83, color: 3, kick: 6, sparks: 29 },
  boss: { duration: 1.05, radius: 140, color: 4, kick: 13, sparks: 46 },
  damage: { duration: .57, radius: 80, color: 8, kick: 9, sparks: 27 },
  charge: { duration: .47, radius: 61, color: 5, kick: 4, sparks: 20 },
}

export function makeBlast(x, y, z, kind, time) {
  return { x, y, z, kind, time }
}

export function blastAge(blast, time) {
  return (time - blast.time) / blastProfiles[blast.kind].duration
}

export function cameraKick(blasts, time, reduced) {
  if (reduced) return [0, 0]
  let x = 0, y = 0
  for (const blast of blasts) {
    const age = blastAge(blast, time)
    if (age < 0 || age >= 1) continue
    const impulse = blastProfiles[blast.kind].kick * Math.min(1, age * 23) * (1 - age) ** 3
    x += Math.sin(age * 41 + blast.x * .026) * impulse
    y += Math.sin(age * 53) * impulse * .69
  }
  return [Math.round(clamp(x, -14, 14)), Math.round(clamp(y, -10, 10))]
}
