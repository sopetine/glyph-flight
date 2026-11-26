import { animations, clamp, smooth } from './decks.js'

const spin = Math.PI * 2
const ramps = {
  scan: '.:;+*x%#@',
  fracture: '.,/\\+%#@',
  vortex: " .o*+0O@",
  rain: '01:10:01',
  shock: '·:-+=*#@',
  orbit: '·.o+0O@',
  trace: "·'-|/\\+x",
  fold: '·─╱╲+▒▓█',
  echo: '·:;=+*#@',
  assembly: '·.+*░▒▓█',
}

export const cycle = (time) => time - Math.floor(time)
const wave = (time) => Math.sin(time * spin)
export const seed = (value) => cycle(Math.sin(value * 12.9898 + 4.1414) * 43758.5453)

export function symbolAt(id, light, phase, index, tick) {
  const ramp = ramps[id]
  const jitter = seed(index * 1.13 + Math.floor(tick) * .61)
  const pick = Math.floor(clamp(light * .72 + phase * .12 + jitter * .21, 0, .999) * ramp.length)
  return ramp[pick]
}

// Coordinates here are in the planet's local 3D space. Each preset controls the same surface.
export function motionAt(id, x, y, z, t) {
  const r = Math.hypot(x, y)
  const azimuth = Math.atan2(y, x)
  switch (id) {
    case 'scan': {
      const scan = cycle(t * .51) * 2.55 - 1.26
      const sweep = Math.max(0, 1 - Math.abs(y - scan) * 8)
      return [x + sweep * wave(t * 2 + x * .8) * .045, y, z + sweep * .10, sweep, 1]
    }
    case 'fracture': {
      const horizontal = Math.floor((x + .97) * 3)
      const vertical = Math.floor((y + .99) * 3)
      const push = Math.max(0, wave(t * .35 - vertical * .05)) ** 2
      const split = .12 * push
      return [x + (horizontal - 2.5) * split, y + (vertical - 2.5) * split, z + push * .29 * seed(horizontal + vertical * 6), push * .84, 1 - push * .2]
    }
    case 'vortex': {
      const turn = .20 * wave(t * .47 - r * 1.2)
      const arm = Math.max(0, Math.cos(azimuth * 3 + r * 9 - t * 4))
      return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), z + arm * .11, arm, .76 + arm * .24]
    }
    case 'rain': {
      const lane = seed(Math.floor(x * 20) + 24)
      const head = cycle(t * (.36 + lane * .35) + lane) * 2.8 - 1.48
      const streak = clamp(1 - (head - y) * 2.3, 0, 1) * Number(y <= head)
      return [x, y + streak * .18, z - streak * .07, streak, .46 + .54 * streak]
    }
    case 'shock': {
      const ring = cycle(t * .48) * 1.42
      const power = Math.max(0, 1 - Math.abs(r - ring) * 12)
      const spread = 1 + power * .14
      return [x * spread, y * spread, z + .13 * power, power, 1]
    }
    case 'orbit': {
      const current = Math.max(0, Math.cos(azimuth * 2 - t * 2.6 + r * 5))
      return [x, y, z + .07 * current, current, .75 + current * .25]
    }
    case 'trace': {
      const line = Math.max(0, Math.cos(azimuth - t * 2.05)) ** 7
      return [x, y, z, line, .22 + line * .78]
    }
    case 'fold': {
      const row = Math.floor((y + 1) * 4)
      const center = (row + .5) / 4 - 1
      const angle = Math.sin(t * 1.76 - row * .8) * 1.02
      return [x + Math.sin(angle) * .118, center + (y - center) * Math.cos(angle) - z * Math.sin(angle) * .27, z * Math.cos(angle) + (y - center) * Math.sin(angle), Math.abs(Math.sin(angle)), 1]
    }
    case 'echo': {
      const bend = wave(t * .48 + y * .57) * .065
      return [x + bend, y, z, Math.abs(bend) * 9, 1]
    }
    case 'assembly': {
      const drift = Math.max(0, wave(t * .32 + z * .12 + r * .18)) ** 3
      return [x * (1 + drift * .73), y * (1 + drift * .48), z + drift * .85, drift, 1 - drift * .37]
    }
  }
}


export function shuffleAnimations(first, random = Math.random) {
  const remaining = animations.filter((animation) => animation !== first)
  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const item = remaining[i]
    remaining[i] = remaining[j]
    remaining[j] = item
  }
  return [first, ...remaining]
}

export function flightAnimation(order, time, duration) {
  const slot = time / (duration / order.length)
  const index = Math.min(order.length - 1, Math.floor(slot))
  const mix = Number(index > 0) * smooth((slot - index) * (duration / order.length) / 1.12)
  return { current: order[index], previous: index > 0 && mix < 1 ? order[index - 1] : undefined, mix }
}
