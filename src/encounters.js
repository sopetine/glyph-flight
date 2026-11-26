import { W, H, clamp } from './decks.js'
import { distance } from './space.js'

export const bossArmorTime = 2.48

export const sectors = {
  moon: {
    boss: 'Boreal Warden', enemy: 'Frost scout', effect: 'Cryostorm',
    rival: 'Glacier Hydra', kind: 0, guns: 5, cadence: 1.46, shotSpeed: 122, shotColor: 5,
  },
  rings: {
    boss: 'Halo Corsair', enemy: 'Ring raider', effect: 'Ion shear',
    rival: 'Prism Reaver', kind: 1, guns: 6, cadence: 1.32, shotSpeed: 132, shotColor: 3,
  },
  ember: {
    boss: 'Furnace Leviathan', enemy: 'Cinder striker', effect: 'Plasma wake',
    rival: 'Solar Manticore', kind: 2, guns: 7, cadence: 1.29, shotSpeed: 144, shotColor: 4,
  },
}

export class Encounters {
  constructor() {
    this.enemies = []
    this.hostiles = []
    this.allies = []
    this.bossesCleared = 0
    this.sector = -1
  }

  depart(flight) {
    const withdrawing = this.enemies.find((enemy) => enemy.boss)
    if (withdrawing) {
      flight.lastBossRetreat = flight.time
      flight.addParticles(withdrawing.x, withdrawing.y, 32, 'ship', .87, withdrawing.z)
    }
    this.sector = flight.sector
    this.formation = 0
    this.nextWave = 4.3
    this.bossLaunched = false
    this.rivalLaunched = false
    this.enemies.length = 0
    this.hostiles.length = 0
    this.allies.length = 0
    this.nextCourier = 2
    this.couriers = 0
  }

  spawnWave(flight, profile) {
    const time = flight.sectorAge
    const test = flight.route.id === 'test'
    this.nextWave = time + (test ? 5.1 : 12.7) - profile.kind * .42
    const side = this.formation++ % 2 ? -1 : 1
    for (let i = 0; i < 2; i++) {
      const phase = i * .4 + this.formation * .51
      this.enemies.push({
        x: W * .5, y: -40 - i * 32, z: -42,
        hp: 2, maxHp: 2, radius: 19, age: 0, phase, side: i ? -side : side,
        kind: profile.kind, name: profile.enemy, tilt: 0, nextShot: 1.85 + i * .25, boss: false,
      })
    }
  }

  launchBoss(flight, profile, rival = false) {
    if (rival) this.rivalLaunched = true
    else this.bossLaunched = true
    const hp = flight.route.id === 'test' ? 7 + profile.kind * 2 : rival ? 13 + profile.kind * 3 : 17 + profile.kind * 4
    this.enemies.length = 0
    this.hostiles.length = 0
    this.bossArrival = flight.time
    for (const rock of flight.rocks) {
      if (rock.y >= 0 && rock.y < H) flight.addParticles(rock.x, rock.y, 4, 'rock', .52, rock.z)
    }
    flight.rocks.length = 0
    flight.nextWave = flight.time + (flight.route.id === 'test' ? 2.9 : 4.2)
    this.enemies.push({
      x: W * .5, y: -64, z: -21, hp, maxHp: hp, radius: 43,
      age: 0, phase: 0, side: 1, kind: profile.kind, name: rival ? profile.rival : profile.boss, rival,
      tilt: 0, nextShot: 1.70, pattern: 0, boss: true,
    })
    flight.events.push('boss')
  }

  fire(flight, enemy, profile) {
    if (this.hostiles.length >= 40) return
    const aim = Math.atan2(flight.ship.y - enemy.y, flight.ship.x - enemy.x)
    const pattern = enemy.boss ? enemy.pattern++ : 0
    const count = enemy.boss ? profile.guns + Number(enemy.rival) : (profile.kind === 2 ? 2 : 1)
    const interval = enemy.boss ? [0.27, .20, .24][profile.kind] : .22
    const parallel = enemy.boss && profile.kind === 1 && !enemy.rival
    const lead = enemy.rival ? Math.sin(pattern * 1.9) * .35 : enemy.boss && profile.kind === 2 ? (pattern % 2 ? -.14 : .14) : 0
    for (let i = 0; i < count && this.hostiles.length < 42; i++) {
      const slot = i - (count - 1) / 2
      const angle = parallel ? Math.PI / 2 : clamp(aim, .62, 2.52) + slot * interval + lead
      const fromX = parallel ? clamp(flight.ship.x, 118, 282) + slot * 54 + (pattern % 2 ? -9 : 9) :
        enemy.x + (enemy.rival ? (i % 2 ? 28 : -28) : 0)
      const speed = profile.shotSpeed + (enemy.boss ? 14 : 0) + (profile.kind === 2 ? i * 6 : 0) + (enemy.rival && i % 2 ? 24 : 0)
      this.hostiles.push({
        x: fromX, y: enemy.y + (enemy.boss ? 23 : 14), z: enemy.z,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        vz: (flight.ship.z - enemy.z) * .39, angle, color: profile.shotColor,
        age: 0,
      })
    }
  }

  step(flight, delta) {
    if (this.sector !== flight.sector) this.depart(flight)
    const profile = sectors[flight.route.sectors[flight.sector]]
    const lastAt = flight.route.changes[flight.sector + 1] ?? flight.route.duration
    const test = flight.route.id === 'test'
    const rival = this.enemies.find((enemy) => enemy.rival)
    if (rival && rival.age >= 21) {
      this.enemies = this.enemies.filter((enemy) => enemy !== rival)
      this.hostiles.length = 0
      flight.lastBossRetreat = flight.time
      flight.addParticles(rival.x, rival.y, 24, 'ship', .76, rival.z)
    }
    const activeBoss = this.enemies.some((enemy) => enemy.boss)
    if (!activeBoss) {
      if (lastAt - flight.time <= (test ? 8.2 : 27) && !this.bossLaunched) this.launchBoss(flight, profile)
      else if (!test && !this.rivalLaunched && flight.sectorAge >= (lastAt - flight.route.changes[flight.sector]) * .465) {
        this.launchBoss(flight, profile, true)
      } else if (!this.bossLaunched && flight.sectorAge >= this.nextWave) this.spawnWave(flight, profile)
    }

    for (const enemy of this.enemies) {
      enemy.age += delta
      const previousX = enemy.x
      if (enemy.boss) {
        enemy.y = Math.min(181 + Math.sin(enemy.age * .85) * 13, -64 + enemy.age * 124)
        enemy.x = W * .5 + Math.sin(enemy.age * (.55 + .08 * enemy.kind)) * (enemy.rival ? 96 : test ? 53 : 85)
        enemy.z = -15 + Math.sin(enemy.age * .72) * 9
      } else {
        enemy.y += delta * (48 + enemy.kind * 16)
        enemy.x = W * .5 + enemy.side * (94 + Math.cos(enemy.age * (1.27 + enemy.kind * .52) + enemy.phase) * 46)
        enemy.z = Math.min(0, -42 + enemy.y * .16)
      }
      enemy.tilt = (enemy.x - previousX) * .13
      if (enemy.y > 50 && enemy.y < H * .54 && enemy.age >= enemy.nextShot) {
        this.fire(flight, enemy, profile)
        enemy.nextShot = enemy.age + (enemy.boss ? profile.cadence : 3.3)
      }
    }

    for (const bullet of this.hostiles) {
      bullet.age += delta
      bullet.x += bullet.vx * delta
      bullet.y += bullet.vy * delta
      bullet.z += bullet.vz * delta
    }
    this.enemies = this.enemies.filter((enemy) => enemy.y < H + 30)
    this.hostiles = this.hostiles.filter((bullet) => bullet.y < H + 31 && bullet.x > -30 && bullet.x < W + 30)

    if (flight.sectorAge >= this.nextCourier) {
      const side = (this.sector + this.couriers++) % 2 ? -1 : 1
      this.allies.push({ x: -29, y: 399, z: -37, tilt: side * 1.15, age: 0, side, dropped: false })
      this.nextCourier += 29
    }
    for (const ally of this.allies) {
      ally.age += delta
      const lane = -29 + ally.age * 72
      ally.x = ally.side > 0 ? lane : W - lane
      ally.y = 399 - Math.sin(flight.sectorAge * .72) * 24
      if (!ally.dropped && (lane >= W * .53 || (lane > 42 && flight.hull < 3 && Math.abs(ally.x - flight.ship.x) < 32))) {
        ally.dropped = true
        flight.dropCache(ally.x + 25, ally.y - 6, -11, true)
        for (let i = -1; i < 2; i++) {
          flight.shards.push({
            x: ally.x + i * 19, y: ally.y + i * 4, z: -9,
            vx: i * 12, vy: 110, vz: 3.2, age: 0, index: i + 1, repair: i === 0,
          })
        }
      }
    }
    this.allies = this.allies.filter((ally) => !ally.dropped || ally.x > -48 && ally.x < W + 48)
  }

  shootEnemy(flight, shot) {
    const index = this.enemies.findIndex((enemy) => !shot.struck?.has(enemy) && distance(enemy, shot) < enemy.radius + 3)
    if (index < 0) return false
    const target = this.enemies[index]
    shot.struck?.add(target)
    this.damageEnemy(flight, target, shot.damage ?? 1, shot)
    return target
  }

  damageEnemy(flight, target, damage, shot) {
    const armored = target.boss && target.age < bossArmorTime
    if (!armored) target.hp -= damage
    flight.addParticles(shot.x, shot.y, 4, 'rock', .25, shot.z)
    if (target.hp > 0) {
      flight.events.push('hit')
      flight.addBlast(shot.x, shot.y, shot.z, 'hit')
      return true
    }
    this.enemies.splice(this.enemies.indexOf(target), 1)
    const count = target.boss ? 12 : 3
    flight.score += target.boss ? 1100 : 180
    if (target.boss) {
      this.bossesCleared++
      flight.award('ace')
      flight.lastBossClear = flight.time
      if (flight.hull < 3) {
        flight.hull++
        flight.events.push('repair')
      }
    }
    flight.events.push(target.boss ? 'bossDown' : 'split')
    flight.addBlast(target.x, target.y, target.z, target.boss ? 'boss' : 'split')
    flight.addParticles(target.x, target.y, target.boss ? 73 : 23, 'rock', target.boss ? 1.15 : .6, target.z)
    for (let i = 0; i < count; i++) {
      flight.shards.push({
        x: target.x, y: target.y, z: target.z,
        vx: (i - (count - 1) / 2) * 17, vy: 105 + i * 5, vz: 12, index: i, age: 0,
      })
    }
    return true
  }

  hitShip(ship) {
    const index = this.hostiles.findIndex((bullet) => distance(bullet, ship) < 12)
    if (index >= 0) this.hostiles.splice(index, 1)
    return index >= 0 || this.enemies.some((enemy) => distance(enemy, ship) < enemy.radius + 12)
  }
}
