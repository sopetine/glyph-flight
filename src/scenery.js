import { clamp, smooth } from './decks.js'
import { seed } from './motion.js'

export const skies = [
  { cloud: '#253a6a', dusk: '#152634', air: '#9bcaff', earth: 9, ash: 10 },
  { cloud: '#61324b', dusk: '#28203e', air: '#ffcfac', earth: 11, ash: 1 },
  { cloud: '#65402b', dusk: '#422125', air: '#ffbf76', earth: 4, ash: 11 },
  { cloud: '#253f3d', dusk: '#11252e', air: '#abffc8', earth: 6, ash: 10 },
  { cloud: '#413369', dusk: '#272040', air: '#d9adff', earth: 2, ash: 1 },
  { cloud: '#25485c', dusk: '#172d3f', air: '#8cffff', earth: 5, ash: 9 },
]

const kinds = ['moon', 'rings', 'ember']
const shapes = ['sphere', 'ring', 'comet', 'binary', 'crystal', 'eclipse']
const interval = 6.55

export function sceneryAt(time, runSeed, reduced = false) {
  const offset = time + 3.25
  const slot = Math.floor(offset / interval)
  const bodies = []
  for (let index = slot - 1; index <= slot + 1; index++) {
    const phase = (offset - index * interval + 1.5) / (interval + 4.7)
    if (phase <= 0 || phase >= 1) continue
    const key = runSeed * .091 + index * 29.13
    const rand = (channel) => seed(key + channel * 8.09)
    const side = (index & 1 ? -1 : 1) * (seed(runSeed) < .5 ? -1 : 1)
    const shape = shapes[((index + Math.floor(seed(runSeed + 4) * shapes.length)) % shapes.length + shapes.length) % shapes.length]
    const travel = reduced ? .47 : phase
    const size = 146 + rand(2) * 197 + (shape === 'binary' ? 32 : 0)
    const x = 200 + side * (104 + (travel - .42) * (155 + rand(3) * 115)) + (rand(4) - .5) * 56
    const y = -128 + travel * (780 + rand(5) * 140) + (rand(6) - .5) * 130
    const z = -465 + travel * (320 + rand(7) * 60)
    bodies.push({
      id: index, phase, x, y, z, size, shape,
      kind: shape === 'ring' ? 'rings' : kinds[Math.floor(rand(8) * kinds.length)],
      style: Math.floor(rand(9) * skies.length),
      alpha: smooth(phase / .20) * smooth((1 - phase) / .19) * (.50 + rand(10) * .37),
      tilt: (rand(11) - .5) * 1.12,
    })
  }
  return bodies.sort((a, b) => a.z - b.z)
}

export function depthFinish(z, reduced) {
  const distance = clamp((-z - 45) / 420, 0, 1)
  return {
    blur: reduced ? 0 : .25 + distance * distance * 1.32,
    saturation: 1 - distance * .67,
    opacity: .91 - distance * .22,
  }
}
