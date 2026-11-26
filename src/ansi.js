import { W, H, clamp, lerp } from './decks.js'
import { cycle, motionAt, seed, symbolAt } from './motion.js'
import { project } from './space.js'
import { haloAt, illumination } from './lighting.js'
import { bossArmorTime } from './encounters.js'
import { blastAge, blastProfiles } from './impact.js'
import { depthFinish, sceneryAt, skies } from './scenery.js'
import { weapons } from './armory.js'

const TAU = Math.PI * 2
const inks = [
  '#718ac7', '#aa91e4', '#d7baff', '#ff639c', '#ffb55f', '#63f3ff', '#91ffc1',
  '#fff3dd', '#ff725e', '#9bd0ff', '#59689f', '#e4a28b', '#ffdf91', '#8a9dc1',
]
const sectors = {
  moon: { cloud: '#252b59', dusk: '#17223a', air: '#9cb9ed', earth: 9, ash: 10 },
  rings: { cloud: '#542d45', dusk: '#222041', air: '#ddb195', earth: 11, ash: 1 },
  ember: { cloud: '#632e37', dusk: '#382025', air: '#f2b368', earth: 4, ash: 11 },
}
const rgbInks = inks.map((color) => [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16)))
const characters = [...new Set(Array.from('.:;+*x%#@,/\\o0O1·-=\'-|─╱╲░▒▓█><×^$![]≡~XWIRSHM°'))]
const glyphIndex = new Map(characters.map((char, index) => [char, index]))
const glyphSize = 32
const hullGlyphs = { '█': '#', '▓': '%', '▒': ':', '░': '.' }

function surface(width = W, height = H) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

function makeGlyphAtlas() {
  const atlas = surface(characters.length * glyphSize, inks.length * glyphSize)
  atlas.font = 'bold 24px ui-monospace, Menlo, monospace'
  atlas.textAlign = 'center'
  atlas.textBaseline = 'middle'
  inks.forEach((ink, row) => {
    atlas.fillStyle = ink
    characters.forEach((char, col) => atlas.fillText(char, (col + .5) * glyphSize, (row + .53) * glyphSize))
  })
  return atlas.canvas
}

function makeHaloAtlas() {
  const tile = 64
  const atlas = surface(tile * inks.length, tile)
  inks.forEach((ink, i) => {
    const x = (i + .5) * tile
    const halo = atlas.createRadialGradient(x, 32, 0, x, 32, 32)
    halo.addColorStop(0, ink + 'be')
    halo.addColorStop(.19, ink + '56')
    halo.addColorStop(.46, ink + '18')
    halo.addColorStop(1, ink + '00')
    atlas.fillStyle = halo
    atlas.fillRect(i * tile, 0, tile, tile)
  })
  return atlas.canvas
}

function makeDust() {
  const field = surface(W, H)
  for (let i = 0; i < 3300; i++) {
    const x = seed(i * 2 + 19) * W
    const y = seed(i * 2 + 20) * H
    const lane = Math.exp(-(((y - (x * .66 + 138 + Math.sin(x * .014) * 43)) / 130) ** 2))
    const hue = lane > .55 ? (i % 3 ? '#967d91' : '#c18d67') : '#727fa2'
    field.fillStyle = hue
    field.globalAlpha = (.04 + lane * .12) * seed(i + 12)
    field.fillRect(x, y, 1 + Number(i % 11 === 0), 1)
  }
  return field.canvas
}

function rotate(pitch, yaw, roll) {
  const ax = Math.cos(pitch), bx = Math.sin(pitch)
  const ay = Math.cos(yaw), by = Math.sin(yaw)
  const az = Math.cos(roll), bz = Math.sin(roll)
  return ([x, y, z]) => {
    const y1 = ax * y - bx * z, z1 = bx * y + ax * z
    const x2 = ay * x + by * z1
    return [az * x2 - bz * y1, bz * x2 + az * y1, ay * z1 - by * x]
  }
}

const octahedron = {
  points: [[0,-1,0], [.68,0,0], [0,1,0], [-.68,0,0], [0,0,.83], [0,0,-.83]],
  faces: [[0,1,4],[1,2,4],[2,3,4],[3,0,4],[1,0,5],[2,1,5],[3,2,5],[0,3,5]],
}

function asteroid(variant) {
  const points = [[-.17,-1.06,.12], [.21,.94,-.12]]
  const faces = []
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 6; i++) {
      const angle = (i + ring * .5) * TAU / 6
      const r = .61 + seed(i + ring * 6 + variant * 24) * .45
      points.push([Math.cos(angle) * r, (ring - .5) * .96 + (seed(i + variant * 11 + ring * 81) - .5) * .29, Math.sin(angle) * r])
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = 2 + i, b = 2 + (i + 1) % 6
    faces.push([0,a,b], [a,a + 6,b], [b,a + 6,b + 6], [1,b + 6,a + 6])
  }
  return { points, faces }
}

const asteroids = [asteroid(0), asteroid(1), asteroid(2)]
const starship = {
  points: [
    [0,-1.32,.08], [-.25,-.57,.04], [-.37,.08,.14], [-1.13,.59,-.17],
    [-.95,.86,-.16], [-.60,.70,-.14], [-.52,.98,.11], [-.27,.76,.23],
    [0,.94,.24], [.27,.76,.23], [.52,.98,.11], [.60,.70,-.14],
    [.95,.86,-.16], [1.13,.59,-.17], [.37,.08,.14], [.25,-.57,.04],
    [0,-.59,.49], [0,.33,.61], [0,.60,-.39],
    [-.16,-.04,.43], [.16,-.04,.43], [0,-.12,.75],
    [-.56,.54,.26], [.56,.54,.26],
  ],
  faces: [
    [0,1,16],[0,16,15],[1,2,16],[2,19,16],[15,16,20],[15,20,14],
    [16,19,21],[16,21,20],[19,17,21],[20,21,17],[2,7,19],[14,20,9],
    [7,17,19],[9,20,17],[7,8,17],[8,9,17],[2,3,22],[3,4,22],
    [4,5,22],[5,6,22],[6,7,22],[7,2,22],[14,23,13],[13,23,12],
    [12,23,11],[11,23,10],[10,23,9],[9,23,14],[0,18,1],[0,15,18],
    [1,18,3],[15,13,18],[3,18,7],[13,9,18],[7,18,8],[8,18,9],
  ],
}

function enemyCraft(kind) {
  const tips = [[.43,.55],[1.07,.34],[1.13,-.30]][kind]
  return {
    points: [[0,-1,0],[-.32,-.29,.21],[-tips[0],tips[1],.03],[-.75,.63,-.15],[0,.94,.01],[.75,.63,-.15],
      [tips[0],tips[1],.03],[.32,-.29,.21],[0,-.12,.65],[0,.48,.47],[0,.28,-.46]],
    faces: [[0,1,8],[0,8,7],[1,2,8],[2,3,8],[3,9,8],[8,9,5],[8,5,6],[8,6,7],
      [3,4,9],[4,5,9],[0,10,1],[0,7,10],[1,10,3],[3,10,4],[4,10,5],[5,10,7]],
  }
}

const hostileHulls = [enemyCraft(0), enemyCraft(1), enemyCraft(2)]

const samples = Array.from({ length: 46 }, (_, i) => {
  const radial = Math.sqrt((i + .61) / 46)
  const split = cycle(i * .61803398875 + .18)
  return [1 - radial, radial * (1 - split), radial * split, seed(i * 2 + 72)]
})

const stars = Array.from({ length: 96 }, (_, i) => [
  seed(i * 2 + 28) * W, seed(i * 2 + 33) * H, -80 - seed(i + 294) * 470, i % 7 === 0,
])

function path(ctx, points) {
  ctx.beginPath()
  ctx.moveTo(points[0][0], points[0][1])
  for (const point of points.slice(1)) ctx.lineTo(point[0], point[1])
  ctx.closePath()
}

function blend(ctx, x, y, size, color, strength) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, size)
  glow.addColorStop(0, color + strength)
  glow.addColorStop(1, color + '00')
  ctx.fillStyle = glow
  ctx.fillRect(x - size, y - size, size * 2, size * 2)
}

export class AnsiRenderer {
  constructor(output, quality) {
    this.output = output
    this.quality = quality
    const layer = () => surface(W * quality, H * quality)
    this.base = layer()
    this.light = layer()
    this.backdrop = layer()
    this.scratch = layer()
    for (const ctx of [output, this.base, this.light, this.backdrop, this.scratch]) {
      ctx.setTransform(quality, 0, 0, quality, 0, 0)
    }
    this.atlas = makeGlyphAtlas()
    this.haloAtlas = makeHaloAtlas()
    this.dust = makeDust()
  }

  glyph(char, x, y, size, color, opacity = 1) {
    const index = glyphIndex.get(char)
    if (index === undefined || x < -size || y < -size || x > W + size || y > H + size || opacity <= 0) return
    const ctx = this.light
    ctx.globalAlpha = opacity
    ctx.drawImage(this.atlas, glyphSize * index, glyphSize * color, glyphSize, glyphSize,
      Math.round((x - size / 2) * this.quality) / this.quality,
      Math.round((y - size / 2) * this.quality) / this.quality, size, size)
  }

  glow(x, y, z, size, color, power) {
    const { radius, alpha } = haloAt(z, size, power)
    if (alpha < .017 || x < -radius || x > W + radius || y < -radius || y > H + radius) return
    const ctx = this.light
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = alpha
    ctx.drawImage(this.haloAtlas, color * 64, 0, 64, 64, x - radius, y - radius, radius * 2, radius * 2)
    ctx.globalCompositeOperation = 'source-over'
  }

  space(t, bodies, theme) {
    const ctx = this.base
    ctx.fillStyle = '#080914'
    ctx.fillRect(0, 0, W, H)
    blend(ctx, 103, 359, 229, theme.dusk, '55')
    blend(ctx, 339, 571, 217, '#0b3550', '29')
    for (const body of bodies) {
      const [x, y] = project(body.x, body.y, body.z)
      ctx.globalAlpha = body.alpha * .83
      blend(ctx, x - 36, y - 24, 225, skies[body.style].cloud, '91')
    }
    ctx.globalAlpha = 1
    ctx.drawImage(this.dust, 0, 0)
    for (const [x, y, z, bright] of stars) {
      const [px, py, scale] = project(x, (y + t * 28 * (1 + z / 650)) % H, z)
      ctx.fillStyle = bright ? '#85acdd' : '#576085'
      ctx.globalAlpha = bright ? .65 : .38
      ctx.fillRect(px, py, bright ? 2 : 1, bright ? 2 : 1)
      if (bright) {
        this.glyph('+', px, py, scale * 16, 5, .45)
      }
    }
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#70809722'
    ctx.lineWidth = .7
    ctx.beginPath()
    for (let i = -5; i <= 6; i++) {
      ctx.moveTo(W / 2, H * .58)
      ctx.lineTo(W / 2 + i * 104, H + 20)
    }
    for (let i = 1; i < 8; i++) {
      const y = H * .58 + i ** 2 * 6 + (t % .6) * 9
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
    }
    ctx.stroke()
  }

  orbit(planet, radius, t, special, front) {
    const count = special ? 119 : 78
    const [cx, cy, bodyScale] = project(planet.x, planet.y, planet.z)
    const planes = special ? [[1.04,.31,-.36],[.89,-.36,.57],[1.24,.75,-.44]] : [[1.30,.05,-.26]]
    planes.forEach(([pitch, yaw, roll], ring) => {
      const rotateRing = rotate(pitch, yaw, roll)
      for (let i = 0; i < count; i++) {
        const angle = i / count * TAU + t * (.24 + ring * .09)
        const distance = radius * (1.30 + ring * .25 + (i % 4) * .067)
        const [u, v, w] = rotateRing([distance * Math.cos(angle), distance * Math.sin(angle), 0])
        if ((w > 0) !== front) continue
        const [x, y, scale] = project(planet.x + u, planet.y + v, planet.z + w)
        if (!front && Math.hypot(x - cx, y - cy) < radius * bodyScale) continue
        const char = '·-+o×O'[Math.floor(seed(i + ring * 48 + Math.floor(t * 7) * .28) * 6)]
        const z = planet.z + w
        const color = i % 8 === 0 ? (front ? 12 : 9) : ring === 1 ? 11 : 1
        if (front && i % 17 === 0) this.glow(x, y, z, 12, color, .20)
        this.glyph(char, x, y, (i % 8 === 0 ? 16 : 12) * scale, color, front ? .79 : .5)
      }
    })
  }

  planet(animation, body, t, reduced, previous, mix = 1) {
    const r = body.size * .36
    const origin = { ...body, z: body.z ?? -115 }
    const [cx, cy, viewScale] = project(origin.x, origin.y, origin.z)
    const R = r * viewScale
    const specialOrbit = animation === 'orbit' && r > 85
    const hasOrbit = body.shape === 'ring' || body.shape === undefined && body.kind === 'rings' || specialOrbit
    if (hasOrbit) this.orbit(origin, r, t, specialOrbit, false)

    const ctx = this.light
    const theme = skies[body.style] ?? sectors[body.kind]
    const base = ctx.createRadialGradient(cx - R * .58, cy - R * .52, R * .06, cx - R * .35, cy - R * .25, R * 1.50)
    base.addColorStop(0, theme.cloud)
    base.addColorStop(.56, theme.dusk)
    base.addColorStop(.87, '#111425')
    base.addColorStop(1, '#080a14')
    ctx.fillStyle = base
    ctx.globalAlpha = 1
    if (!reduced && (animation === 'fracture' || animation === 'assembly')) {
      ctx.globalAlpha -= Math.max(0, Math.sin(t * (animation === 'fracture' ? 2.2 : 2))) * .56 * mix
    }
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, TAU)
    ctx.fill()
    ctx.globalAlpha = .46
    ctx.strokeStyle = theme.air
    ctx.lineWidth = 1.0
    ctx.beginPath()
    ctx.arc(cx, cy, R + .5, Math.PI * .94, Math.PI * 1.91)
    ctx.stroke()
    ctx.globalAlpha = .16
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.arc(cx, cy, R + 3.5, Math.PI * 1.11, Math.PI * 1.68)
    ctx.stroke()
    ctx.globalAlpha = 1
    const glyphRadius = Math.max(.048, 7.7 / R)
    const aspect = 1.36
    let index = 0
    const tick = Math.floor(t * (animation === 'rain' ? 15 : 9))
    const yaw = t * .56 + (body.tilt ?? 0)
    const echoes = animation === 'echo' && !reduced
    for (let y = -.98; y < 1; y += glyphRadius * aspect) {
      for (let x = -.98; x < 1; x += glyphRadius) {
        const square = x * x + y * y
        if (square >= .995) continue
        const z = Math.sqrt(1 - square)
        const longitude = Math.atan2(x, z) + yaw
        const lat = Math.asin(y * .96)
        const strata = Math.cos(lat * (body.kind === 'rings' ? 21 : 10) + .52 * Math.sin(longitude * 6 - lat * 5))
        const continents = .51 * Math.sin(longitude * 4 + lat * 7) +
          .28 * Math.cos(longitude * 9 - lat * 17) + .13 * Math.sin(longitude * 23 + lat * 29)
        const grit = .58 * Math.cos(longitude * 36 + lat * 52) * Math.sin(longitude * 27 - lat * 33)
        const day = illumination(x, y, z) * (body.shape === 'eclipse' ? .56 : 1)
        const rim = (1 - z) ** 2.5 * clamp(day * 1.9, 0, 1)
        const shade = clamp(.10 + day * .77 + (strata * .15 + continents * .23 + grit * .14) * (.23 + day), .055, 1)
        const [dx, dy, dz, phase, alpha] = motionAt(animation, x, y, z, t)
        const old = previous && mix < 1 ? motionAt(previous, x, y, z, t) : null
        const [fx, fy, fz, intensity, visibility] = old
          ? [lerp(old[0], dx, mix), lerp(old[1], dy, mix), lerp(old[2], dz, mix), lerp(old[3], phase, mix), lerp(old[4], alpha, mix)]
          : [dx, dy, dz, phase, alpha]
        const depth = origin.z + fz * r * .34
        const [px, py, scale] = project(origin.x + fx * r, origin.y + fy * r, depth)
        const light = clamp(shade + intensity * (.17 + day * .12), .06, .98)
        const vein = body.kind === 'ember' && Math.abs(continents + .14 * grit) < .092
        const current = intensity > .94 && index % 3 === 0 && day > .10
        const color = current ? 5 : vein && day > .21 ? 4 :
          rim > .48 ? 12 : light > .64 ? (continents > .21 ? 12 : theme.earth) :
          light > .34 ? (strata > .52 ? theme.ash : theme.earth) : 10
        const glyphStyle = old && seed(index * 3.7) > mix ? previous : animation
        const char = symbolAt(glyphStyle, light, intensity, index++, tick)
        const size = (15.6 + rim * 2.2) * scale + intensity * 2.6
        if (current && index % 7 === 0) this.glow(px, py, depth, 12, 5, .29)
        if (vein && index % 4 === 0) this.glow(px, py, depth, 11, 4, .13)
        if (light > .32 && grit > .13) {
          ctx.fillStyle = inks[color]
          ctx.globalAlpha = .14 + light * .14
          ctx.fillRect(Math.floor(px - size * .17), Math.floor(py + size * .29), 1 + Number(day > .61), 1)
        }
        if (echoes && (index % 3 === 0 || square > .77)) {
          for (const [lag, direction, tint] of [[.18, -1, 5], [.39, 1, 3]]) {
            const behind = t - lag
            const [ex, ey, ez] = motionAt(animation, x, y, z, behind)
            const separation = 18 + 10 * Math.sin(behind * 4)
            const [gx, gy] = project(origin.x + ex * r + direction * separation,
              origin.y + ey * r + direction * 9, origin.z + ez * r * .34 - lag * 94)
            const delayedGlyph = symbolAt(animation, light, phase, index - 1, Math.floor(behind * 9))
            this.glyph(delayedGlyph, gx, gy, size * .94, tint, .43 - lag * .28)
          }
        }
        this.glyph(char, px, py, size, color, visibility * (.58 + .42 * body.alpha) * (.36 + light * .64))
      }
    }
    if (hasOrbit) this.orbit(origin, r, t, specialOrbit, true)
    if (!reduced && R > 52) this.motif(animation, cx, cy, R, t)
  }

  motif(animation, x, y, radius, t) {
    const emit = (char, px, py, opacity = .7) => this.glyph(char, px, py, 14, 5, opacity)
    const ctx = this.light
    ctx.globalAlpha = .45
    ctx.strokeStyle = inks[5]
    ctx.lineWidth = .85
    if (animation === 'scan') {
      const scan = (cycle(t * .51) * 2.55 - 1.26) * radius
      const length = Math.sqrt(Math.max(0, radius ** 2 - scan ** 2))
      ctx.beginPath()
      ctx.moveTo(x - length - 21, y + scan)
      ctx.lineTo(x + length + 21, y + scan)
      ctx.stroke()
      emit('>', x - length - 20, y + scan, .9)
      emit('<', x + length + 20, y + scan, .9)
    } else if (animation === 'vortex' || animation === 'shock') {
      const ring = cycle(t * .48)
      for (let i = 0; i < 59; i++) {
        const angle = i / 59 * TAU + t * 2
        const distance = animation === 'shock' ? (ring * 1.8 + .06) * radius : (.36 + (i % 20) / 21) * radius
        emit(i % 5 === 0 ? '*' : '·', x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * (animation === 'shock' ? .78 : 1), animation === 'shock' ? 1 - ring : .7)
      }
    } else if (animation === 'rain') {
      for (let i = 0; i < 15; i++) {
        const px = x + radius * (seed(i) * 2.3 - 1.15)
        const head = y - radius + cycle(t * (.4 + seed(i + 15) * .5) + seed(i + 30)) * radius * 2.6
        for (let j = 0; j < 7; j++) emit(seed(i * 7 + j + Math.floor(t * 13)) > .5 ? '1' : '0', px, head - j * 9, .86 - j * .11)
      }
    } else if (animation === 'trace') {
      const angle = t * 2.05
      for (let i = 0; i < 4; i++) {
        ctx.globalAlpha = .28 - i * .058
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + Math.cos(angle - i * .16) * radius * 1.23, y + Math.sin(angle - i * .16) * radius * 1.23)
        ctx.stroke()
      }
    } else if (animation === 'fold') {
      for (let i = 0; i < 8; i++) {
        const py = y + (i - 3.5) * radius * .28
        const shift = Math.sin(t * 1.76 - i * .8) * 16
        emit(i % 2 ? '╱' : '╲', x - radius - 19 + shift, py, .82)
        emit(i % 2 ? '╲' : '╱', x + radius + 19 + shift, py, .82)
      }
    } else if (animation === 'assembly' || animation === 'fracture') {
      for (let i = 0; i < 48; i++) {
        const phase = cycle(t * .37 + seed(i))
        const angle = seed(i + 10) * TAU
        const distance = radius * (1.07 + (animation === 'assembly' ? 1 - phase : phase) * .9 * seed(i + 31))
        const z = Math.sin(angle + phase * 1.3) * 79
        const [px, py, scale] = project(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * .94, z)
        this.glyph('.+%x#'[i % 5], px, py, 15 * scale, i % 4 ? 2 : 3, .25 + phase * .42)
      }
    }
  }

  mesh(model, item, size, pitch, yaw, roll, id, t, color, opacity = 1, stretch = 1, material = 'matte') {
    const rotateModel = rotate(pitch, yaw, roll)
    const local = model.points.map(([x,y,z]) => rotateModel([x * size, y * size * stretch, z * size]))
    const depth = item.z ?? 0
    const getPoint = ([x,y,z]) => project(item.x + x, item.y + y, depth + z)
    const points = local.map(getPoint)
    const faces = model.faces.flatMap((vertices, i) => {
      const [a,b,c] = vertices.map((vertex) => local[vertex])
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const outward = Math.sign(normal[0] * a[0] + normal[1] * a[1] + normal[2] * a[2]) || 1
      if (normal[2] * outward <= 0) return []
      const z = (a[2] + b[2] + c[2]) / 3
      const unit = outward / Math.hypot(...normal)
      const facing = normal.map((axis) => axis * unit)
      const light = illumination(...facing)
      return [{ vertices, z, i, light, facing }]
    }).sort((a, b) => a.z - b.z)
    const ctx = this.light
    const glyphs = new Map()
    const [centerX, centerY, perspective] = project(item.x, item.y, depth)
    const spacing = clamp((size >= 34 ? 6.25 : 4.6) * perspective, 3.4, 8)
    const energy = material === 'energy'
    const tick = Math.floor(t * (energy ? 14 : 9))
    const nearby = this.blasts.flatMap((blast) => {
      const dx = blast.x - item.x, dy = blast.y - item.y, dz = blast.z - depth
      const range = Math.hypot(dx, dy, dz)
      const radius = blastProfiles[blast.kind].radius * 1.14
      if (range > radius + size) return []
      const offset = Math.max(range, 1)
      const intensity = (1 - blast.age) ** 2 * clamp(1 - (range - size * .45) / radius, 0, 1)
      return [{ dx: dx / offset, dy: dy / offset, dz: dz / offset, intensity }]
    })
    for (const { vertices, i, light, facing } of faces) {
      const polygon = vertices.map((vertex) => points[vertex])
      const cockpit = material === 'ship' && i >= 6 && i <= 9
      const materialInk = cockpit ? 5 : material === 'ship' && i > 15 ? 9 : color
      const ink = rgbInks[materialInk]
      const terrain = seed(i * 4.7 + (item.kind ?? 0) * 21)
      const flash = nearby.reduce((amount, source) => Math.max(amount, source.intensity *
        (.23 + .77 * Math.max(0, facing[0] * source.dx + facing[1] * source.dy + facing[2] * source.dz))), 0)
      const shade = clamp((cockpit ? .47 : .27) + light * .70 + terrain * .16 + flash * .43, .10, 1)
      const level = cockpit ? .13 : material === 'ship' ? .055 + shade * .16 : .041 + shade * .11

      // A dark silhouette masks light behind the object. The visible surface is drawn from 3D glyph samples.
      if (!energy) {
        ctx.fillStyle = 'rgb(' + ink.map((value, channel) => Math.round(6 + channel * 2 + value * level)).join(',') + ')'
        ctx.globalAlpha = Math.max(.78, opacity)
        path(ctx, polygon)
        ctx.fill()
      }

      const [p, q, r] = polygon
      const area = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) * .5
      const count = clamp(Math.ceil(area / (spacing ** 2) * 2.7), energy ? 2 : 4, samples.length)
      const [a,b,c] = vertices.map((vertex) => local[vertex])
      for (let n = 0; n < count; n++) {
        const [u, v, w, grit] = samples[(n * 13 + i * 7) % samples.length]
        const point = [0,1,2].map((axis) => (a[axis] * u + b[axis] * v + c[axis] * w) / size)
        const [x,y,z,phase] = motionAt(id, ...point, t)
        const warp = energy ? .20 : material === 'ship' ? .28 : .63
        const localDepth = lerp(point[2], z, warp) * size
        const [px, py] = getPoint([lerp(point[0], x, warp) * size, lerp(point[1], y, warp) * size, localDepth])
        const col = Math.round((px - centerX) / spacing)
        const row = Math.round((py - centerY) / spacing)
        const cell = row * 313 + col
        const old = glyphs.get(cell)
        if (old && old.z > localDepth) continue

        const score = clamp(shade + grit * .28 + phase * .23 - .125, 0, 1)
        const tint = energy ? (grit > .73 ? 7 : materialInk) :
          flash > .34 && score > .68 ? 12 :
          score > .83 && grit > .57 ? (material === 'ship' ? 7 : 12) :
          score < .31 && material === 'matte' ? 13 : materialInk
        const mark = energy ? '+*x·'[Math.floor(cycle(grit + t * .91) * 4)] :
          score < .27 ? '·' : symbolAt(id, score, phase, i * 57 + n, tick)
        const char = hullGlyphs[mark] ?? mark
        glyphs.set(cell, {
          z: localDepth, char, tint, x: centerX + col * spacing, y: centerY + row * spacing,
          size: (energy ? 12.3 : 13.0 + 3.0 * score) * perspective,
          alpha: opacity * (energy ? .89 : .48 + score * .51),
        })
      }
    }
    for (const glyph of glyphs.values()) {
      this.glyph(glyph.char, glyph.x, glyph.y, glyph.size, glyph.tint, glyph.alpha)
    }
  }

  ship(item, id, t, friendly = false) {
    const size = friendly ? 21 : 32
    const pitch = Math.sin(t * 2) * .15
    const yaw = item.tilt * 1.64
    const roll = item.tilt + (friendly ? item.side * -Math.PI * .35 : 0)
    const tint = friendly ? 6 : 5
    const rotation = rotate(pitch, yaw, roll)
    const locate = (x, y, z) => {
      const [dx,dy,dz] = rotation([x * size, y * size, z * size])
      const depth = (item.z ?? 0) + dz
      return [...project(item.x + dx, item.y + dy, depth), depth]
    }

    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const age = cycle(t * 3.21 + i / 9 + (side + 1) * .035)
        const spread = .40 + age * side * Math.sin(i * 2.4) * .22
        const [x, y, scale, depth] = locate(side * spread, .91 + age * 1.35, .12 - age * .81)
        if (age < .39) this.glow(x, y, depth, (1 - age) * 16, tint, .41 * (1 - age))
        const ink = age < .20 ? 7 : age < .58 ? tint : 1
        this.glyph('=+*·'[Math.floor(age * 4)], x, y, (14 - age * 7) * scale, ink, .93 - age * .82)
      }
    }
    this.mesh(starship, item, size, pitch, yaw, roll, id, t, tint, item.invulnerable ? .66 : 1, 1, 'ship')
    const [cx,cy,cs,cz] = locate(0, -.19, .77)
    this.glow(cx, cy, cz, 12, tint, .27)
    this.glyph('=', cx, cy, 18 * cs, 7, .88)
    for (const side of [-1, 1]) {
      const [x,y,scale,z] = locate(side * .88, .67, .13)
      this.glow(x, y, z, 8, 4, .32)
      this.glyph('·', x, y, 17 * scale, 12)
      const [nx,ny,ns,nz] = locate(side * .34, .73, .28)
      this.glow(nx, ny, nz, 10, tint, .28)
      this.glyph('+', nx, ny, 13 * ns, tint)
    }
  }

  enemy(item, id, t, reduced, ship) {
    const age = reduced ? 0 : item.age
    const tint = item.rival ? [6, 2, 4][item.kind] : [9, 3, 8][item.kind]
    const scale = item.rival ? 52 : item.boss ? 47 : 21
    const pitch = Math.sin(age * 1.5) * .22
    this.mesh(hostileHulls[item.kind], item, scale, pitch, item.tilt * 1.6, Math.PI + item.tilt, id, t, tint, 1, 1, 'hull')
    const depth = item.z + (item.boss ? 23 : 12)
    const [x,y,zoom] = project(item.x, item.y + scale * .22, depth)
    const powered = .46 + Math.sin(age * (item.kind + 3.4)) * .21
    this.glow(x, y, depth, item.boss ? 28 : 12, tint, powered)
    this.glyph(item.boss ? (item.rival ? ['H','R','M'][item.kind] : ['≡','O','×'][item.kind]) : '+', x, y, (item.boss ? 34 : 18) * zoom, 7, .91)
    if (!item.boss) return
    const armored = item.age < bossArmorTime
    if (armored) {
      const ctx = this.light
      ctx.globalAlpha = .25 + .16 * Math.sin(age * 4)
      ctx.strokeStyle = inks[5]
      ctx.setLineDash([2.5, 5])
      ctx.beginPath()
      ctx.ellipse(x, y, 55 * zoom, 42 * zoom, item.tilt, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
    }
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * TAU + age * (1.2 + item.kind * .22)
      const z = item.z + Math.sin(angle) * 30
      const [px,py,perspective] = project(item.x + Math.cos(angle) * (63 + item.kind * 7),
        item.y + Math.sin(angle * (item.kind === 2 ? 2 : 1)) * (17 + item.kind * 5), z)
      if (z < item.z && Math.hypot(px - x, py - y) < scale * .83) continue
      if (i % 3 === 0) this.glow(px, py, z, 13, tint, .36)
      this.glyph('.+#'[i % 3], px, py, 18 * perspective, tint, .70)
    }
    const warning = item.nextShot - item.age
    if (item.kind === 1 && !item.rival && warning <= .52 && warning > 0) {
      const aim = clamp(ship.x, 118, 282) + (item.pattern % 2 ? -9 : 9)
      for (let lane = 0; lane < 6; lane++) {
        for (let j = 0; j < 9; j++) {
          const [px,py,scale] = project(aim + (lane - 2.5) * 54, item.y + 30 + j * 31, item.z)
          this.glyph(j % 3 ? '·' : ':', px, py, 11 * scale, 8, .29 + (1 - warning / .52) * .24)
        }
      }
    }
  }

  sectorEffects(kind, t) {
    for (let i = 0; i < 48; i++) {
      const z = -216 - seed(i + 171) * 190
      const speed = 16 + seed(i + 18) * (kind === 'ember' ? 58 : 28)
      const originX = seed(i + 303) * (W + 70) - 35
      const originY = seed(i + 448) * (H + 100)
      const px = ((originX + H + (kind === 'moon' ? -36 : kind === 'rings' ? 63 : 16) * t) % (W + 70) + W + 70) % (W + 70) - 35
      const py = ((originY + (kind === 'ember' ? -speed : speed) * t) % (H + 100) + H + 100) % (H + 100) - 40
      const [x,y,scale] = project(px, py, z)
      const tint = kind === 'moon' ? 9 : kind === 'rings' ? 11 : 4
      const mark = kind === 'moon' ? '·*' : kind === 'rings' ? '·/' : '.:'
      this.glyph(mark[i % 2], x, y, (10 + i % 4 * 3) * scale, tint, .28 + seed(i+11) * .37)
    }
  }

  blast(item, reduced) {
    const profile = blastProfiles[item.kind]
    const age = item.age
    const remaining = 1 - age
    const [cx,cy,scale] = project(item.x, item.y, item.z)
    const strong = item.kind !== 'hit'
    const spread = profile.radius * (.12 + (1 - remaining ** 2) * .88)
    const core = remaining ** 2.3 * (reduced ? .42 : 1)
    this.glow(cx, cy, item.z, spread * 1.26, profile.color, core * (strong ? .94 : .68))
    this.glow(cx, cy, item.z, spread * .45 + 6, 12, core * .61)
    this.glyph(strong ? '+' : '*', cx, cy, (21 + spread * .32) * scale, 7, core)
    if (reduced) return

    const arms = rotate(.48, .24, item.x * .011 + .1)
    const text = '·:+=*X#@'
    const count = profile.sparks
    for (let i = 0; i < count; i++) {
      const angle = i / count * TAU + age * .51
      const radius = spread * (.46 + seed(i * 2 + item.y * .018) * .59)
      const [u,v,w] = arms([Math.cos(angle) * radius, Math.sin(angle) * radius, (seed(i + 35) - .5) * spread * .82])
      const depth = item.z + w
      const [x,y,zoom] = project(item.x + u, item.y + v, depth)
      const spark = remaining * (.58 + seed(i + 45) * .42)
      const sparkColor = i % 7 === 0 && age < .46 ? 7 : i % 3 === 0 ? 12 : profile.color
      if (i % 5 === 0) this.glow(x, y, depth, (strong ? 15 : 7) + 9 * core, sparkColor, spark * .77)
      this.glyph(text[(i * 5 + Math.floor(age * 15)) % text.length], x, y,
        (13 + 9 * spark + (strong ? 3 : 0)) * zoom, sparkColor, spark)
    }
    if (strong && age > .07) {
      for (let i = 0; i < 24; i++) {
        const angle = i / 24 * TAU
        const [u,v,w] = arms([Math.cos(angle) * spread, Math.sin(angle) * spread, 0])
        const [x,y,zoom] = project(item.x + u, item.y + v, item.z + w)
        this.glyph(i % 3 ? '·' : 'x', x, y, 14 * zoom, profile.color, remaining ** 1.7 * .6)
      }
    }
  }

  actors(id, state, t) {
    const list = [
      ...state.rocks.filter((rock) => rock.y > -70 && rock.y < H + 75).map((rock) => [rock, 'rock']),
      ...state.shards.map((shard) => [shard, 'shard']),
      ...state.shots.map((shot) => [shot, 'shot']),
      ...state.particles.map((particle) => [particle, 'particle']),
      ...(state.enemies ?? []).map((enemy) => [enemy, 'enemy']),
      ...(state.allies ?? []).map((ally) => [ally, 'ally']),
      ...(state.hostiles ?? []).map((shot) => [shot, 'hostile']),
      ...this.blasts.map((blast) => [blast, 'blast']),
    ]
    if (state.ship.visible !== false) list.push([state.ship, 'ship'])
    list.sort((a,b) => (a[0].z ?? 0) - (b[0].z ?? 0))
    for (const [item, type] of list) {
      if (type === 'blast') {
        this.blast(item, state.reduced)
      } else if (type === 'rock') {
        const separation = Math.abs((item.z ?? 0) - (state.ship.z ?? 0))
        const travel = clamp((separation - item.r) / 45, 0, 1)
        this.mesh(asteroids[item.kind], item, item.r * 1.05, t * .91 + item.phase, t * .52 + item.phase,
          state.reduced ? 0 : item.rotation, id, t, travel > .38 ? 2 : 3, 1 - travel * .43)
      } else if (type === 'ship' || type === 'ally') {
        this.ship(item, id, t, type === 'ally')
        if (type === 'ship' && state.shield > 0) {
          for (let i = 0; i < 26; i++) {
            const angle = i / 26 * TAU + t * .85
            const [x,y,zoom] = project(item.x + Math.cos(angle) * 43,
              item.y + Math.sin(angle) * 33, (item.z ?? 0) + Math.sin(angle) * 19)
            this.glyph(i % 3 ? '·' : '+', x, y, 15 * zoom, state.shield > 1 ? 2 : 5, .77)
          }
        }
      } else if (type === 'enemy') {
        this.enemy(item, id, t, state.reduced, state.ship)
      } else if (type === 'hostile') {
        const [x,y,scale] = project(item.x, item.y, item.z)
        const tint = item.color === 5 ? 9 : item.color
        this.glow(x, y, item.z, 15, tint, .61)
        this.mesh(octahedron, item, 4.6, t * 2.2, .12, item.angle - Math.PI / 2, id, t, 8, 1, 1.6, 'energy')
        this.glyph('·', x, y, 13 * scale, 7)
      } else if (type === 'shard') {
        const cargo = weapons[item.cargo]
        const mark = item.cargo === 'shield' ? 'S' : cargo?.mark ?? '+'
        const tint = item.cargo === 'shield' ? 5 : cargo?.color ?? (item.repair ? 6 : 4)
        this.mesh(octahedron, item, item.cargo ? 13 : item.repair ? 9 : 7, t * 2.1 + item.index, t * 2.4, t * 1.17, id, t, tint, 1, 1, 'energy')
        const [x,y,scale] = project(item.x, item.y, item.z)
        this.glow(x, y, item.z, item.cargo ? 23 : 15, tint, .43)
        this.glyph(mark, x, y, (item.cargo ? 25 : item.repair ? 19 : 15) * scale, 7)
      } else if (type === 'particle') {
        const [x,y,scale] = project(item.x, item.y, item.z)
        const char = symbolAt(id, 1 - item.age / 2, item.alpha, item.index, Math.floor(t * 20))
        const color = item.tone === 'shard' ? 4 : item.tone === 'ship' ? 5 : item.index % 3 === 0 ? 7 : 3
        if (item.index % 3 === 0) this.glow(x, y, item.z, 11 + item.alpha * 14, color, item.alpha ** 2 * .80)
        this.glyph(char, x, y, (16 + item.index % 7) * scale, color, item.alpha)
      } else {
        const [x,y,scale] = project(item.x, item.y, item.z)
        const gun = weapons[item.weapon] ?? weapons.pulse
        const color = item.spread ? 4 : gun.color
        this.glow(x, y, item.z, gun.explosive ? 25 : 19, color, .65)
        this.mesh(octahedron, item, 3.2, -.16, 0, item.angle + Math.PI / 2, id, t, color, .93, 3.4, 'energy')
        const flicker = Math.floor(cycle(t * 6 + item.y * .03) * 4)
        for (let i = 0; i < 4; i++) {
          const offset = i * (gun.piercing ? 9.8 : 6.1) * scale
          this.glyph(i === 0 ? gun.mark : '+:|·'[(flicker + i) % 4], x - Math.cos(item.angle) * offset,
            y - Math.sin(item.angle) * offset, (15 - i * 2) * scale, i === 0 ? 7 : color, 1 - i * .20)
        }
      }
    }
  }

  effects(state) {
    if (state.bossPulse < .85 && !state.reduced) {
      const age = state.bossPulse / .85
      const tint = sectors[state.planet.kind].earth
      const y = age * H
      for (let i = 0; i < 31; i++) {
        const x = i * W / 30
        const z = -20 + Math.cos(i * .27) * 43
        const [px,py,scale] = project(x, y + 16 * Math.sin(i * .22 + age * 4), z)
        if (i % 5 === 0) this.glow(px, py, z, 19, tint, (1 - age) * .44)
        this.glyph('·+:~'[i % 4], px, py, 16 * scale, tint, 1 - age)
      }
    }
    if (state.escape !== undefined) {
      const ctx = this.light
      ctx.globalAlpha = .8
      ctx.strokeStyle = inks[5]
      ctx.setLineDash([6,9])
      ctx.strokeRect(state.escape - 52, H * .54, 104, H * .46)
      ctx.setLineDash([])
    }
    if (state.chargePulse < .47 && !state.reduced) {
      const ratio = state.chargePulse / .47
      const [x,y,scale] = project(state.ship.x, state.ship.y, state.ship.z)
      const ctx = this.light
      ctx.globalAlpha = .84 * (1 - ratio)
      ctx.strokeStyle = inks[4]
      ctx.beginPath()
      ctx.arc(x, y, (26 + ratio * 61) * scale, 0, TAU)
      ctx.stroke()
    }
  }

  scenery(animation, state, bodies, time) {
    const key = Math.floor(state.time * 26)
    if (this.backdropKey === key && this.backdropAnimation === animation &&
        this.backdropReduced === state.reduced && this.backdropSeed === state.visualSeed) return
    this.backdropKey = key
    this.backdropAnimation = animation
    this.backdropReduced = state.reduced
    this.backdropSeed = state.visualSeed

    const foreground = this.light
    const ctx = this.backdrop
    ctx.clearRect(0, 0, W, H)
    for (const body of bodies) {
      this.light = this.scratch
      this.scratch.clearRect(0, 0, W, H)
      const visible = body.alpha
      if (body.shape === 'comet') {
        for (let i = 0; i < 49; i++) {
          const age = i / 49
          const depth = body.z - age * 82
          const [x,y,scale] = project(body.x - age * 134, body.y - age * 145 +
            Math.sin(i * 1.62 + time * 4) * (4 + age * 20), depth)
          this.glyph('°+:*x'[i % 5], x, y, (17 - age * 8) * scale,
            i % 5 === 0 ? 7 : skies[body.style].earth, .87 * (1 - age))
          if (i % 9 === 0) this.glow(x, y, depth, 24, skies[body.style].earth, .25 * (1 - age))
        }
      }
      if (body.shape === 'crystal') {
        for (let i = 0; i < 4; i++) {
          const crystal = { x: body.x + (i - 1.5) * 22, y: body.y + Math.sin(i * 2) * 32, z: body.z + i * 18, kind: i }
          this.mesh(octahedron, crystal, body.size * (.061 + i * .009), .4 + time * .19 + i,
            .8 + time * .30 + i, body.tilt + i * .46, animation.id, time, skies[body.style].earth, .77, 1.55)
        }
      } else {
        const size = body.shape === 'comet' ? body.size * .43 : body.shape === 'binary' ? body.size * .70 : body.size
        const focus = { ...body, alpha: .93, size }
        this.planet(animation.id, focus, time, state.reduced, state.reduced ? undefined : state.previousAnimation, state.mix)
        if (body.shape === 'binary') {
          const angle = time * .68 + body.tilt
          this.planet(animation.id, { ...focus, x: focus.x + Math.cos(angle) * 83, y: focus.y + Math.sin(angle) * 43,
            z: focus.z + Math.sin(angle) * 47, size: size * .42 }, time, state.reduced)
        }
      }
      const finish = depthFinish(body.z, state.reduced)
      ctx.globalAlpha = visible * finish.opacity
      if ('filter' in ctx) ctx.filter = 'saturate(' + finish.saturation + ') blur(' + finish.blur * this.quality + 'px)'
      ctx.drawImage(this.scratch.canvas, 0, 0, W, H)
      if ('filter' in ctx) ctx.filter = 'none'
    }
    ctx.globalAlpha = 1
    this.light = foreground
  }

  draw(animation, state) {
    const t = state.reduced ? 0 : state.time
    this.blasts = state.blasts.map((blast) => ({ ...blast, age: blastAge(blast, state.time) }))
    const bodies = sceneryAt(state.time, state.visualSeed, state.reduced)
    if (!state.reduced) {
      for (const body of bodies) {
        const [, , scale] = project(body.x, body.y, body.z)
        body.x -= (state.ship.x - W / 2) * scale * .19
        body.y -= (state.ship.y - H * .79) * scale * .14
      }
    }
    this.light.globalAlpha = 1
    this.light.clearRect(0,0,W,H)
    this.space(t, bodies, sectors[state.planet.kind])
    this.sectorEffects(state.planet.kind, t)
    this.scenery(animation, state, bodies, t)
    this.light.globalAlpha = 1
    this.light.drawImage(this.backdrop.canvas, 0, 0, W, H)
    this.actors(animation.id, state, t)
    this.effects(state)

    const out = this.output
    out.globalAlpha = 1
    out.drawImage(this.base.canvas, 0, 0, W, H)
    out.drawImage(this.light.canvas, 0, 0, W, H)
  }
}
