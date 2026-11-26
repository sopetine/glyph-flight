import { W, H, clamp, lerp, planets, smooth } from './decks.js'
import { distance, rockDepth } from './space.js'
import { blastAge, makeBlast } from './impact.js'
import { modules, weapons } from './armory.js'
import { Encounters, sectors } from './encounters.js'

export const routes = [
  { id: 'test', name: 'Test Flight', duration: 60, sectors: ['moon', 'rings', 'ember'], changes: [0, 19, 38], seed: 64 },
  { id: 'crossing', name: 'Prism Crossing', duration: 390, sectors: ['moon', 'rings', 'ember'], changes: [0, 113, 225], seed: 1642 },
  { id: 'slingshot', name: 'Ring Slingshot', duration: 390, sectors: ['rings', 'ember', 'moon'], changes: [0, 108, 229], seed: 8391 },
  { id: 'ember', name: 'Ember Pass', duration: 390, sectors: ['ember', 'moon', 'rings'], changes: [0, 118, 218], seed: 2273 },
]

export const nextRoute = (route) => routes[routes.indexOf(route) % (routes.length - 1) + 1]
export const chargeTarget = 8
const splitRadius = 23
const shipMinY = H * .44
const shipMaxY = H * .9
const lanes = [48, 123, 198, 277, 352]

function seededRandom(initialSeed) {
  let seed = initialSeed >>> 0
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export class Flight {
  constructor(route, visualSeed = route.seed) {
    this.route = route
    this.random = seededRandom(route.seed)
    this.visualSeed = visualSeed
    const lootRandom = seededRandom((visualSeed * 1073) ^ route.seed)
    this.moduleOrder = [...modules]
    for (let i = this.moduleOrder.length - 1; i > 0; i--) {
      const j = Math.floor(lootRandom() * (i + 1))
      const entry = this.moduleOrder[i]
      this.moduleOrder[i] = this.moduleOrder[j]
      this.moduleOrder[j] = entry
    }
    if (this.moduleOrder[0] === 'pulse') this.moduleOrder.push(this.moduleOrder.shift())
    this.weapon = 'pulse'
    this.ranks = { pulse: 1 }
    this.dropCount = 0
    this.nextCache = 11
    this.shield = 0
    this.hullDamage = 0
    this.achievements = new Set()
    this.time = 0
    this.status = 'flying'
    this.sector = 0
    this.sectorAge = 0
    this.ship = { x: W / 2, y: H * .79, z: 0, tilt: 0, invulnerable: false }
    this.target = { x: this.ship.x, y: this.ship.y }
    this.rocks = []
    this.encounters = new Encounters()
    this.bossTarget = route.id === 'test' ? 3 : 6
    this.shots = []
    this.shards = []
    this.particles = []
    this.blasts = []
    this.events = []
    this.hull = 3
    this.score = 0
    this.charge = 0
    this.overdrive = 0
    this.protectedUntil = 0
    this.pickup = null
    this.nextShot = .075
    this.nextWave = 3.1
    this.wave = 0
    this.escapeX = [200, 126, 269, 188][routes.indexOf(route)]
    this.escapeBonus = false
    this.spawnRock(W / 2, 185, 32, 0, 125, 0, 2)
  }

  steer(x, y) {
    this.target.x = clamp(x, 23, W - 23)
    this.target.y = clamp(y, shipMinY, shipMaxY)
  }

  spawnRock(x, y, r, vx, vy, kind, hp, fragment = false, delay = 0) {
    if (this.rocks.length >= 32) return
    const phase = Math.floor(this.random() * 24)
    const entryDepth = y < 0 ? -31 - phase * 2 : fragment ? (phase - 12) * 1.8 : 0
    this.rocks.push({
      x, y, z: rockDepth(y, entryDepth), entryDepth, r, vx, vy, kind, hp, fragment, delay,
      phase, spin: 4 + this.random() * 4,
      rotation: this.random() * Math.PI, turn: this.random() * 1.2 - .6,
    })
  }

  spawnWave() {
    const kind = this.route.sectors[this.sector]
    const progress = this.time / this.route.duration
    const fast = kind === 'ember'
    const crossing = kind === 'rings'
    const escaping = this.route.duration - this.time < 15
    const gap = (this.wave + Math.floor(this.random() * 4)) % lanes.length
    const openLanes = lanes.filter((x, i) => escaping ? Math.abs(x - this.escapeX) >= 92 : i !== gap)
    const crewed = this.encounters.enemies.some((enemy) => enemy.y > -65 && enemy.y < H * .73)
    const formation = fast ? 3 : 2 + Number(this.wave % 3 === 0 && this.sector > 0)
    const number = Math.min(openLanes.length, Math.max(1, formation - Number(crewed)))
    for (let index = 0; index < number; index++) {
      const choice = Math.floor(this.random() * openLanes.length)
      const x = openLanes.splice(choice, 1)[0]
      const radius = fast ? 17 + this.random() * 13 : 23 + this.random() * 16
      const step = fast ? 42 : crossing ? 70 : 102
      const vx = crossing ? (index % 2 ? 1 : -1) * (27 + this.random() * 22) : this.random() * 26 - 13
      const vy = (fast ? 158 : 111) + this.random() * 38 + progress * 36
      this.spawnRock(x, -70 - index * step, radius, vx, vy, planets[kind].rock, radius >= splitRadius ? 2 : 1)
    }
    this.wave++
    this.nextWave = this.time + Math.max(1.23, (fast ? 2.5 : 2.86) - progress * .57 + this.random() * .38)
  }

  award(id) {
    if (this.achievements.has(id)) return
    this.achievements.add(id)
    this.events.push('award:' + id)
  }

  dropCache(x, y, z, shield = false) {
    if (this.shards.length >= 49) return
    const cargo = shield ? 'shield' : this.moduleOrder[this.dropCount++ % this.moduleOrder.length]
    this.shards.push({ x, y, z, vx: 0, vy: 145, vz: 4, index: 1, age: 0, cargo })
  }

  install(cargo) {
    if (cargo === 'shield') {
      this.shield = Math.min(2, this.shield + 1)
      this.events.push('shield')
      return
    }
    this.weapon = cargo
    this.ranks[cargo] = Math.min(3, (this.ranks[cargo] ?? 0) + 1)
    this.lastModule = { time: this.time, cargo }
    this.events.push('module')
    this.award('salvage')
    if (this.ranks[cargo] >= 2) this.award('tune')
    if (Object.keys(this.ranks).length === modules.length) this.award('arsenal')
  }

  addBlast(x, y, z, kind) {
    if (this.blasts.length === 18) this.blasts.shift()
    this.blasts.push(makeBlast(x, y, z, kind, this.time))
  }

  addParticles(x, y, count, tone, duration, z = this.ship.z) {
    for (let i = 0; i < count && this.particles.length < 105; i++) {
      const angle = i * 2.39996
      const speed = 28 + this.random() * 126
      this.particles.push({
        x, y, z, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz: Math.sin(i * 1.89) * speed,
        index: i + Math.floor(this.random() * 11), age: 0, duration, alpha: 1, tone,
      })
    }
  }

  split(rock) {
    this.score += rock.fragment ? 45 : 120
    const big = rock.r >= splitRadius
    this.addParticles(rock.x, rock.y, big ? 35 : 11, 'rock', big ? .84 : .48, rock.z)
    this.events.push(big ? 'split' : 'hit')
    this.addBlast(rock.x, rock.y, rock.z, big ? 'split' : 'hit')
    if (big) {
      this.award('fracture')
      if (!this.dropCount) {
        this.dropCache(rock.x, rock.y + 12, rock.z)
        this.nextCache = this.time + (this.route.id === 'test' ? 12 : 21)
      }
      for (const direction of [-1, 1]) {
        this.spawnRock(rock.x + direction * rock.r * .53, rock.y, rock.r * .46, direction * (105 + this.random() * 50), rock.vy * .86, rock.kind, 1, true, .044)
      }
    }
    const count = big ? 5 : 2
    for (let i = 0; i < count && this.shards.length < 40; i++) {
      const angle = i * Math.PI * 2 / count
      this.shards.push({
        x: rock.x + Math.cos(angle) * 11,
        y: rock.y + Math.sin(angle) * 11,
        z: rock.z, vz: Math.sin(angle * 2) * 32,
        vx: Math.cos(angle) * 62,
        vy: 117 + Math.sin(angle) * 34,
        index: i, age: 0,
      })
    }
  }

  fire() {
    const gun = weapons[this.weapon]
    const rank = this.ranks[this.weapon]
    const spread = this.overdrive > 0
    const angles = spread ? [-.21, 0, .21] : gun.angles
    for (const offset of angles) {
      this.shots.push({
        x: this.ship.x, y: this.ship.y - 25, z: this.ship.z, vz: -8,
        angle: -Math.PI / 2 + offset, spread, weapon: this.weapon,
        speed: gun.speed, damage: gun.damage + Number(rank === 3 && !spread),
        energy: gun.piercing ? rank === 3 ? 3 : 2 : 1, struck: gun.piercing ? new Set() : undefined,
      })
    }
    this.nextShot = this.time + (spread ? .13 : gun.rate * (1 - (rank - 1) * .16))
  }

  step(delta) {
    if (this.status !== 'flying') return []
    this.events.length = 0
    this.time = Math.min(this.route.duration, this.time + delta)
    if (this.route.changes[this.sector + 1] <= this.time) {
      this.sector++
      this.repaired = this.hull < 3
      if (this.repaired) this.hull++
      this.events.push('approach')
    }
    this.sectorAge = this.time - this.route.changes[this.sector]
    this.overdrive = Math.max(0, this.overdrive - delta)
    const follow = 1 - Math.exp(-delta * 22)
    this.ship.tilt = lerp(this.ship.tilt, clamp((this.target.x - this.ship.x) * .012, -.33, .33), follow)
    this.ship.x = lerp(this.ship.x, this.target.x, follow)
    this.ship.y = lerp(this.ship.y, this.target.y, follow)
    this.ship.z = lerp(this.ship.z, (this.ship.y - H * .79) * .08, follow)

    if (this.time >= this.nextShot) this.fire()
    this.encounters.step(this, delta)
    if (this.time >= this.nextCache) {
      this.dropCache(clamp(this.ship.x, 65, W - 65), 340, -9)
      this.nextCache = this.time + (this.route.id === 'test' ? 12 : 21)
    }
    if (this.time >= this.nextWave) this.spawnWave()
    this.moveRocks(delta)
    this.moveShots(delta)
    this.moveShards(delta)
    this.moveParticles(delta)
    this.blasts = this.blasts.filter((blast) => blastAge(blast, this.time) < 1)

    this.ship.invulnerable = this.protectedUntil > this.time
    if (!this.ship.invulnerable) {
      const impact = this.rocks.findIndex((rock) => distance(rock, this.ship) < rock.r + 8)
      if (impact >= 0) this.damage(impact)
      else if (this.encounters.hitShip(this.ship)) this.damage()
    }
    if (this.hull <= 0) {
      this.status = 'lost'
      this.ship.visible = false
    } else if (this.time >= this.route.duration) {
      this.status = 'clear'
      this.escapeBonus = Math.abs(this.ship.x - this.escapeX) < 52
      this.score += 800 + (this.escapeBonus ? 350 : 0)
      this.events.push('clear')
      if (!this.hullDamage) this.award('ghost')
      if (this.encounters.bossesCleared === this.bossTarget) this.award('sweep')
    }
    return this.events
  }

  moveRocks(delta) {
    for (const rock of this.rocks) {
      if (rock.delay > 0) {
        rock.delay -= delta
        continue
      }
      rock.x += rock.vx * delta
      rock.y += rock.vy * delta
      rock.z = rockDepth(rock.y, rock.entryDepth)
      rock.rotation += rock.turn * delta
      if (!rock.fragment && (rock.x < 20 || rock.x > W - 20)) {
        rock.x = clamp(rock.x, 20, W - 20)
        rock.vx *= -1
      }
    }
    this.rocks = this.rocks.filter((rock) => rock.y < H + 65 && rock.x > -75 && rock.x < W + 75)
  }

  moveShots(delta) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]
      shot.x += Math.cos(shot.angle) * (shot.speed ?? 610) * delta
      shot.y += Math.sin(shot.angle) * (shot.speed ?? 610) * delta
      shot.z += shot.vz * delta
      if (shot.y < -20 || shot.x < -20 || shot.x > W + 20) {
        this.shots.splice(i, 1)
        continue
      }
      const impact = this.rocks.findIndex((rock) => rock.delay <= 0 && !shot.struck?.has(rock) && distance(rock, shot) < rock.r + 3)
      if (impact < 0) {
        const enemy = this.encounters.shootEnemy(this, shot)
        if (enemy) {
          if ((shot.energy = (shot.energy ?? 1) - 1) <= 0) this.shots.splice(i, 1)
          if (weapons[shot.weapon]?.explosive) this.detonate(shot, enemy)
        }
        continue
      }
      const rock = this.rocks[impact]
      shot.struck?.add(rock)
      if ((shot.energy = (shot.energy ?? 1) - 1) <= 0) this.shots.splice(i, 1)
      rock.hp -= shot.damage ?? 1
      if (rock.hp <= 0) {
        this.rocks.splice(impact, 1)
        this.split(rock)
      } else {
        this.addParticles(shot.x, shot.y, 4, 'rock', .23, shot.z)
        this.events.push('hit')
        this.addBlast(shot.x, shot.y, shot.z, 'hit')
      }
      if (weapons[shot.weapon]?.explosive) this.detonate(shot, rock)
    }
  }

  detonate(shot, direct) {
    this.addBlast(shot.x, shot.y, shot.z, 'nova')
    const nearby = [...this.rocks, ...this.encounters.enemies]
      .filter((target) => target !== direct && distance(target, shot) < 58)
      .sort((a, b) => distance(a, shot) - distance(b, shot))
      .slice(0, 2)
    for (const target of nearby) {
      const index = this.rocks.indexOf(target)
      if (index < 0) {
        this.encounters.damageEnemy(this, target, 1, shot)
      } else if (--target.hp <= 0) {
        this.rocks.splice(index, 1)
        this.split(target)
      }
    }
  }

  moveShards(delta) {
    let collected = 0
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const shard = this.shards[i]
      shard.age += delta
      shard.z ??= 0
      shard.vz ??= 0
      const range = distance(shard, this.ship)
      if (range < (shard.repair || shard.cargo ? 184 : 125) && range > 0) {
        const pull = 1 - Math.exp(-delta * 7)
        shard.vx = lerp(shard.vx, (this.ship.x - shard.x) / range * 223, pull)
        shard.vy = lerp(shard.vy, (this.ship.y - shard.y) / range * 223, pull)
        shard.vz = lerp(shard.vz, (this.ship.z - shard.z) / range * 223, pull)
      }
      shard.x += shard.vx * delta
      shard.y += shard.vy * delta
      shard.z += shard.vz * delta
      if (range <= 23) {
        this.shards.splice(i, 1)
        if (shard.cargo) this.install(shard.cargo)
        if (shard.repair && this.hull < 3) {
          this.hull++
          this.events.push('repair')
        }
        collected++
      } else if (shard.y > H + 30 || shard.x < -30 || shard.x > W + 30 || shard.age > 5) {
        this.shards.splice(i, 1)
      }
    }
    if (!collected) return
    this.score += collected * 25
    this.charge += collected
    this.pickup = { time: this.time, x: this.ship.x, y: this.ship.y - 36, count: collected }
    this.addParticles(this.ship.x, this.ship.y - 20, 5, 'shard', .28)
    this.events.push('pickup')
    if (this.charge >= chargeTarget) {
      this.charge -= chargeTarget
      this.overdrive = 5.5
      this.lastCharge = this.time
      this.events.push('charged')
      this.addBlast(this.ship.x, this.ship.y, this.ship.z, 'charge')
      this.addParticles(this.ship.x, this.ship.y, 21, 'shard', .61)
    }
  }

  moveParticles(delta) {
    for (const particle of this.particles) {
      particle.age += delta
      particle.x += particle.vx * delta
      particle.y += particle.vy * delta
      particle.z += particle.vz * delta
      particle.alpha = clamp(1 - particle.age / particle.duration, 0, 1)
    }
    this.particles = this.particles.filter((particle) => particle.alpha > 0)
  }

  damage(index) {
    if (this.shield > 0) {
      this.shield--
      if (index !== undefined) this.rocks.splice(index, 1)
      this.protectedUntil = this.time + .85
      this.ship.invulnerable = true
      this.addBlast(this.ship.x, this.ship.y, this.ship.z, 'charge')
      this.events.push('shieldBlock')
      this.award('aegis')
      return
    }
    this.hull--
    this.hullDamage++
    if (index !== undefined) this.rocks.splice(index, 1)
    this.protectedUntil = this.time + 1.8
    this.ship.invulnerable = true
    this.addParticles(this.ship.x, this.ship.y, 31, 'ship', .65)
    this.addBlast(this.ship.x, this.ship.y, this.ship.z, this.hull ? 'damage' : 'boss')
    this.events.push(this.hull ? 'damage' : 'lost')
  }

  frame(reduced) {
    const remaining = this.route.duration - this.time
    const kind = this.route.sectors[this.sector]
    const revealStart = this.sector === 0 ? 2.7 : 0
    const approach = reduced ? 1 : smooth((this.sectorAge - revealStart) / 2.05)
    const fade = reduced ? 1 : smooth((this.sectorAge - revealStart - 5) / 4)
    const size = 265 + 176 * approach - 68 * fade
    const escaping = remaining <= (this.route.id === 'test' ? 8 : 13)
    const boss = this.encounters.enemies.find((enemy) => enemy.boss)
    let message
    if (boss?.age < 1.85) message = { title: boss.name, detail: 'BOSS INBOUND' }
    else if (this.time - (this.lastBossClear ?? -10) < 1.25) message = { title: 'Boss defeated' }
    else if (this.time - (this.lastBossRetreat ?? -10) < 1.35) message = { title: 'Boss withdrew', detail: 'NEXT SECTOR' }
    else if (this.time < 2.65) message = { title: 'Drag to steer' }
    else if (this.sectorAge < revealStart + 2.9) {
      message = { title: planets[kind].name, detail: this.repaired ? sectors[kind].effect + ' · +1 hull' : sectors[kind].effect }
    }
    else if (escaping) message = { title: 'Exit corridor', detail: 'Fly through the marked lane for a bonus' }
    const pickupAge = this.time - (this.pickup?.time ?? -9)
    const pickup = pickupAge < .62 ? { ...this.pickup, y: this.pickup.y - pickupAge * 33 } : null
    return {
      time: this.time,
      reduced, visualSeed: this.visualSeed,
      ship: this.ship,
      planet: { kind, x: 230 - approach * 26, y: 198 + approach * 25, size, alpha: .64 + approach * .18 },
      rocks: this.rocks,
      enemies: this.encounters.enemies,
      hostiles: this.encounters.hostiles,
      allies: this.encounters.allies,
      boss,
      bossPulse: this.time - (this.encounters.bossArrival ?? -10),
      shots: this.shots,
      shards: this.shards,
      particles: this.particles,
      blasts: this.blasts,
      score: this.score,
      hull: this.hull, shield: this.shield, weapon: this.weapon, weaponRank: this.ranks[this.weapon],
      overdrive: this.overdrive > 0,
      chargePulse: this.lastCharge === undefined ? undefined : this.time - this.lastCharge,
      charge: this.charge / chargeTarget,
      sector: this.sector,
      combat: this.rocks.some((rock) => rock.y > H * .43),
      escape: escaping ? this.escapeX : undefined,
      pickup,
      message,
    }
  }
}
