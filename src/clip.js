import { clipDuration, clamp, lerp, smooth } from './decks.js'
import { rockDepth } from './space.js'
import { blastAge, makeBlast } from './impact.js'
import { bossArmorTime, sectors } from './encounters.js'

function spray(time, start, x, y, count, tone, duration) {
  const age = time - start
  if (age < 0 || age > duration) return []
  return Array.from({ length: count }, (_, index) => {
    const angle = index * 2.39996
    const speed = 27 + index * 11 % 115
    return {
      x: x + Math.cos(angle) * age * speed,
      y: y + Math.sin(angle) * age * speed + age * 26,
      z: Math.sin(index * 3.8) * age * speed,
      age,
      alpha: 1 - age / duration,
      tone,
      index,
    }
  })
}

export function clipFrame(time, reduced) {
  const t = clamp(time, 0, clipDuration)
  const split = 3.35
  const approach = smooth((t - 7.05) / 2.45)
  const planetApproach = reduced ? 1 : approach
  const shipX = 197 + Math.sin(t * 0.81) * 54 - approach * 19
  const shipY = 603 + Math.sin(t * 1.12) * 15
  const rockY = 153 + t * 81
  const rocks = [
    { x: 69 + Math.sin(t * 0.9) * 16, y: (429 + t * 66) % 838 - 37, r: 32, phase: 0.7, spin: 3.3, kind: 2, rotation: t * 0.05 },
    { x: 310 + Math.sin(t * 0.48) * 21, y: (495 + t * 58) % 835 - 30, r: 26, phase: 9, spin: 4.2, kind: 1, rotation: -t * 0.11 },
    { x: 337, y: (375 + t * 89) % 825 - 39, r: 13, phase: 5, spin: 6.1, kind: 0, rotation: t * 0.24 },
    { x: 107, y: (570 + t * 59) % 820 - 27, r: 13, phase: 14, spin: -4.5, kind: 2, rotation: -t * 0.19 },
  ]
  if (t < split) {
    rocks.push({ x: 224 + Math.sin(t * 0.65) * 12, y: rockY, r: 46, phase: 4, spin: 3.6, kind: 0, rotation: t * 0.16 })
  } else if (t < 7.5) {
    for (const direction of [-1, 1]) {
      const age = t - split
      rocks.push({ x: 234 + direction * (17 + age * 49), y: 426 + age * (direction < 0 ? 69 : 57), r: 21, phase: 12 + direction, spin: 6, kind: 2, rotation: direction * age * 0.4, fragment: true })
    }
  }
  rocks.forEach((rock) => { rock.z = rockDepth(rock.y, -35 - rock.phase * 3) })
  const shards = []
  if (t >= split && t < 5.55) {
    const age = t - split
    for (let index = 0; index < 7; index++) {
      const gather = smooth((age - 0.4 - index * 0.12) / 1.38)
      if (gather >= 1) continue
      const angle = index * 2.39996
      shards.push({ x: lerp(234 + Math.cos(angle) * age * 53, shipX, gather), y: lerp(426 + age * 42 + Math.sin(angle) * age * 54, shipY, gather), z: Math.cos(angle) * age * 55 * (1 - gather), index, age })
    }
  }
  const shots = []
  for (let index = 0; index < 8; index++) {
    const age = ((t + index * 0.18) % 1.44)
    const shotAt = t - age
    if (shotAt < -0.4) continue
    const x = 197 + Math.sin(shotAt * 0.81) * 54 - approach * 19
    const y = shipY - age * 540 - 22
    shots.push({ x, y, z: -age * 8, angle: -Math.PI / 2, spread: t > 5.5 && t < 8.4 })
    if (t > 5.5 && t < 8.4) {
      shots.push({ x: x - age * 95, y, angle: -1.77, spread: true }, { x: x + age * 95, y, angle: -1.37, spread: true })
    }
  }
  const boss = t >= 8.05 && t < 11.08 ? {
    x: 210 + 37 * Math.sin(t * 1.06), y: lerp(-22, 285, smooth((t - 8.05) / 1.85)), z: -19,
    age: t - 8.05, tilt: Math.cos(t * 1.06) * .16, boss: true, kind: 1,
    name: sectors.rings.boss, maxHp: 14, hp: 14 - Math.ceil(Math.max(0, t - 8.05 - bossArmorTime) * 18),
  } : null
  const allies = t > 3.85 && t < 7.13 ? [{
    x: lerp(-30, 424, (t - 3.85) / 3.28), y: 427 + Math.sin(t * 1.2) * 17, z: -49, tilt: 1.6, side: 1,
  }] : []
  const enemies = t > 1.25 && t < 7.85 ? [{
    x: 308 + Math.sin(t * 1.48) * 41, y: -90 + (t - 1.25) * 76, z: -37 + t * 4,
    age: t - 1.25, tilt: Math.cos(t * 1.48) * .27, kind: 1,
  }] : boss ? [boss] : []
  const hostiles = boss && t > 9.75 ? Array.from({ length: 5 }, (_, i) => {
    const age = (t - 9.75) % 1.62
    return { x: boss.x + (i - 2) * age * 53, y: boss.y + 140 * age + 15,
      z: -24 + age * 9, angle: 1.6 + (i - 2) * .23, color: 3, age }
  }) : []
  const blasts = [
    makeBlast(234, 426, 1, 'split', split),
    makeBlast(shipX, shipY, 3, 'charge', 5.50),
    makeBlast(shipX, shipY, 0, 'damage', 6.42),
    makeBlast(210 + 37 * Math.sin(11.08 * 1.06), 285, -19, 'boss', 11.08),
  ].filter((blast) => blastAge(blast, t) >= 0 && blastAge(blast, t) < 1)
  return {
    time: t, reduced, blasts, visualSeed: 17.61,
    enemies, allies, hostiles, boss,
    ship: { x: shipX, y: shipY, z: (shipY - 600) * .16, tilt: Math.cos(t * 0.81) * 0.16, invulnerable: t > 6.4 && t < 6.95 },
    planet: { kind: 'rings', x: lerp(226, 207, planetApproach), y: lerp(198, 237, planetApproach), size: lerp(320, 470, planetApproach), alpha: 0.91 },
    rocks, shots, shards,
    particles: [
      ...spray(t, split, 234, 426, 37, 'rock', 1.04),
      ...spray(t, 5.22, shipX, shipY, 12, 'shard', 0.58),
      ...spray(t, 6.42, shipX, shipY, 16, 'ship', 0.62),
    ],
    pickup: t > 5.22 && t < 5.97 ? { x: shipX, y: shipY - 37 - (t - 5.22) * 24, count: 3 } : null,
    charge: t < split ? 0.25 : t < 5.5 ? clamp((t - split) / 2.1, 0, 1) : 0.17,
    overdrive: t > 5.5 && t < 8.4,
    chargePulse: t >= 5.5 ? t - 5.5 : undefined,
    hull: t > 6.43 ? 2 : 3,
    score: t < split ? 0 : t < 5.22 ? 120 : t < 7.5 ? 250 : 360,
    combat: t > 2.2 && t < 8.15,
    sector: t < 8.2 ? 0 : 1,
    message: boss && boss.age < 1.25 ? { title: boss.name, detail: 'BOSS INBOUND' } :
      t > 7.2 && t < 8.05 ? { title: 'Ringed Planet', detail: 'ORBITAL APPROACH' } : null,
  }
}
