import test from 'node:test'
import assert from 'node:assert/strict'
import { clipFrame } from './clip.js'
import { animations } from './decks.js'
import { motionAt, symbolAt, flightAnimation, shuffleAnimations } from './motion.js'
import { project } from './space.js'
import { depthFinish, sceneryAt } from './scenery.js'
import { haloAt, illumination } from './lighting.js'
import { blastAge, cameraKick, makeBlast } from './impact.js'
import { bossArmorTime, sectors } from './encounters.js'
import { Flight, nextRoute, routes } from './flight.js'

const step = 1 / 60

test('the opening splits a rock and collects a shard inside the first three seconds', () => {
  const flight = new Flight(routes[0])
  let split, pickup
  while (flight.time < 3) {
    const events = flight.step(step)
    if (events.includes('split') && split === undefined) {
      split = flight.time
      assert.equal(flight.rocks.filter((rock) => rock.fragment).length, 2)
    }
    if (events.includes('pickup')) pickup ??= flight.time
  }
  assert.ok(split < 3)
  assert.ok(pickup < 3 && pickup > split)
  assert.ok(flight.score > 120)
})

test('fragments become hittable after hit stop, and charge activates spread fire', () => {
  const flight = new Flight(routes[0])
  flight.rocks = []
  flight.spawnRock(200, 470, 13, 0, 0, 0, 1, true, .044)
  flight.charge = 7
  flight.shards.push({ x: flight.ship.x, y: flight.ship.y, vx: 0, vy: 0, age: 0, index: 0 })
  const observed = new Set()
  while (flight.time < .7) {
    for (const event of flight.step(step)) observed.add(event)
  }
  assert.equal(flight.rocks.length, 0)
  assert.ok(observed.has('charged') && observed.has('hit'))
  assert.ok(flight.overdrive > 0)
  assert.ok(flight.shots.some((shot) => shot.spread && Math.abs(shot.angle + Math.PI / 2) > .1))
})

test('hull damage protects the ship briefly and reduced motion holds the planet still', () => {
  const flight = new Flight(routes[0])
  flight.rocks = []
  flight.spawnRock(flight.ship.x, flight.ship.y, 19, 0, 0, 0, 1)
  assert.ok(flight.step(step).includes('damage'))
  assert.equal(flight.hull, 2)
  flight.spawnRock(flight.ship.x, flight.ship.y, 19, 0, 0, 0, 1)
  flight.step(step)
  assert.equal(flight.hull, 2)
  assert.equal(clipFrame(1, true).planet.size, clipFrame(9, true).planet.size)
  assert.notEqual(clipFrame(1, false).planet.size, clipFrame(9, false).planet.size)
  const held = flight.frame(true).planet
  const startingSize = flight.frame(false).planet.size
  for (let i = 0; i < 300; i++) flight.step(step)
  assert.deepEqual(flight.frame(true).planet, held)
  assert.notEqual(flight.frame(false).planet.size, startingSize)
})

function steerAroundThreats(flight) {
  const y = flight.ship.y
  let best = { x: flight.ship.x, risk: Infinity }
  const threats = [
    ...flight.rocks.map((rock) => ({ ...rock, radius: rock.r + 19, buffer: 42, weight: 1.3 })),
    ...flight.encounters.hostiles.map((bullet) => ({ ...bullet, radius: 18, buffer: 31, weight: 1.8 })),
    ...flight.encounters.enemies.filter((enemy) => !enemy.boss).map((enemy) => ({
      ...enemy, vx: 0, vy: 48 + enemy.kind * 16, radius: enemy.radius + 15, buffer: 32, weight: 1,
    })),
  ]
  const boss = flight.encounters.enemies.find((enemy) => enemy.boss)
  for (let x = 26; x <= 374; x += 10) {
    let risk = Math.abs(x - flight.ship.x) * .021
    for (const threat of threats) {
      const arrival = (y - threat.y) / threat.vy
      if (arrival < -.24 || arrival > 1.55) continue
      let predicted = threat.x + threat.vx * Math.max(0, arrival)
      if (threat.r && !threat.fragment && predicted < 20) predicted = 40 - predicted
      if (threat.r && !threat.fragment && predicted > 380) predicted = 760 - predicted
      const margin = Math.abs(x - predicted) - threat.radius
      risk += Math.max(0, threat.buffer - margin) * (2 - arrival) * threat.weight
    }
    if (boss) risk += Math.abs(x - boss.x) * .14
    if (flight.route.duration - flight.time < 8) risk += Math.abs(x - flight.escapeX) * .04
    if (risk < best.risk) best = { x, risk }
  }
  flight.steer(best.x, y)
}

for (const route of routes) {
  test(route.name + ' is clearable and visits all three sectors at its scheduled length', () => {
    const flight = new Flight(route)
    const visited = new Set()
    const bosses = new Set()
    let frame = 0
    while (flight.status === 'flying') {
      if (frame++ % 5 === 0) steerAroundThreats(flight)
      flight.step(step)
      const view = flight.frame(false)
      visited.add(view.planet.kind)
      if (view.boss) bosses.add(view.boss.name)
    }
    assert.equal(flight.status, 'clear')
    assert.equal(flight.time, route.duration)
    assert.deepEqual([...visited], route.sectors)
    assert.deepEqual([...bosses], route.sectors.flatMap((kind) =>
      route.id === 'test' ? [sectors[kind].boss] : [sectors[kind].rival, sectors[kind].boss]))
    assert.equal(bosses.size, flight.bossTarget)
    assert.ok(flight.encounters.bossesCleared > 0)
    assert.ok(flight.score > 800)
    assert.notEqual(nextRoute(route).id, route.id)
  })
}


test('each animation rewrites live glyphs and projects a distinct motion', () => {
  const signatures = new Set()
  for (const { id } of animations) {
    const points = [[.38, -.52, .76], [-.21, .13, .97], [.19, .61, .77]]
    const motion = Array.from({ length: 16 }, (_, tick) =>
      points.map((point) => motionAt(id, ...point, tick * .19))).flat()
    assert.ok(motion.every((sample) => sample.every(Number.isFinite)))
    signatures.add(JSON.stringify(motion))
    const glyphs = Array.from({ length: 20 }, (_, tick) => symbolAt(id, .56, .46, 17, tick))
    assert.ok(new Set(glyphs).size > 1, id + ' must change the glyph at a fixed position')
  }
  assert.equal(signatures.size, animations.length)
})

test('depth changes projected scale and prevents false hits at matching screen coordinates', () => {
  const flight = new Flight(routes[0])
  flight.rocks = []
  flight.spawnRock(200, 230, 18, 0, 0, 0, 1)
  flight.shots = [{ x: 200, y: 230, z: -65, vz: 0, angle: -Math.PI / 2, spread: false }]
  flight.moveShots(0)
  assert.equal(flight.rocks.length, 1)
  flight.shots[0].z = 0
  flight.moveShots(0)
  assert.equal(flight.rocks.length, 0)
  assert.ok(project(210, 230, 80)[2] > project(210, 230, -80)[2])
})


test('all ten animation styles play once per run in a shuffled order', () => {
  const selection = animations[4]
  const order = shuffleAnimations(selection, () => .38)
  assert.equal(order[0], selection)
  assert.equal(new Set(order).size, 10)
  assert.notDeepEqual(order, [selection, ...animations.filter((item) => item !== selection)])
  for (const duration of [60, 390]) {
    const slot = duration / order.length
    const played = order.map((_, i) => flightAnimation(order, (i + .5) * slot, duration).current)
    assert.deepEqual(played, order)
    assert.equal(flightAnimation(order, slot + .33, duration).previous, selection)
    assert.equal(flightAnimation(order, duration, duration).current, order.at(-1))
  }
})

test('illumination follows surface orientation and halo size follows perspective', () => {
  assert.ok(illumination(-1, 0, 0) > illumination(1, 0, 0))
  assert.equal(illumination(1, 0, 0), 0)
  const near = haloAt(40, 18, .7)
  const far = haloAt(-240, 18, .7)
  assert.ok(near.alpha > far.alpha)
  assert.ok(near.radius > far.radius)
})

test('bosses fire before armor drops and allied pickups repair the hull', () => {
  const flight = new Flight(routes[0])
  flight.protectedUntil = 25
  while (!flight.frame(false).boss) flight.step(step)
  const boss = flight.frame(false).boss
  const hp = boss.hp
  flight.encounters.shootEnemy(flight, { ...boss })
  assert.equal(boss.hp, hp)
  while (boss.age < bossArmorTime) flight.step(step)
  assert.ok(boss.pattern > 0)
  const beforeImpact = boss.hp
  flight.encounters.shootEnemy(flight, { ...boss })
  assert.equal(boss.hp, beforeImpact - 1)
  flight.hull = 2
  flight.shards.push({ ...flight.ship, vx: 0, vy: 0, vz: 0, age: 0, index: 0, repair: true })
  flight.moveShards(step)
  assert.equal(flight.hull, 3)
})


test('asteroid impacts create visible blasts that expire, with optional camera recoil', () => {
  const flight = new Flight(routes[0])
  while (!flight.blasts.some((blast) => blast.kind === 'split') && flight.time < 3) flight.step(step)
  const blast = flight.blasts.find((entry) => entry.kind === 'split')
  assert.ok(blast)
  assert.ok(blastAge(blast, flight.time) < 1)
  assert.notDeepEqual(cameraKick([blast], flight.time + .1, false), [0, 0])
  assert.deepEqual(cameraKick([blast], flight.time + .1, true), [0, 0])
  for (let i = 0; i < 75; i++) flight.step(step)
  assert.ok(!flight.blasts.includes(blast))
  const boss = makeBlast(211, 186, -18, 'boss', 0)
  assert.deepEqual(cameraKick([boss], 2, false), [0, 0])
  assert.ok(Math.abs(cameraKick(Array(12).fill(boss), .07, false)[0]) <= 14)
})


test('flybys travel in depth and vary their shapes and palette between sessions', () => {
  const opening = sceneryAt(0, 25)
  const sameBodyLater = sceneryAt(2, 25).find((body) => body.id === opening.at(-1).id)
  assert.ok(sameBodyLater)
  assert.ok(sameBodyLater.z > opening.at(-1).z)
  assert.ok(sameBodyLater.y > opening.at(-1).y)
  const travel = Array.from({ length: 13 }, (_, i) => sceneryAt(i * 6.55, 25)).flat()
  assert.equal(new Set(travel.map((body) => body.shape)).size, 6)
  assert.ok(new Set(travel.map((body) => body.size)).size > 5)
  assert.notDeepEqual(opening, sceneryAt(0, 639))
  assert.ok(travel.every((body) => body.z < 0))
  assert.ok(depthFinish(-460, false).blur > depthFinish(-130, false).blur)
  assert.ok(depthFinish(-460, false).saturation < depthFinish(-130, false).saturation)
  assert.equal(depthFinish(-460, true).blur, 0)
})

test('equipment changes firing, repeated capsules upgrade it, and shields absorb hits', () => {
  const flight = new Flight(routes[0])
  flight.install('arc')
  flight.fire()
  assert.equal(flight.shots.length, 3)
  flight.install('arc')
  flight.fire()
  assert.ok(flight.nextShot < .26)
  flight.install('rail')
  flight.fire()
  assert.equal(flight.shots.at(-1).energy, 2)
  assert.equal(flight.shots.at(-1).damage, 2)
  flight.install('nova')
  assert.ok(flight.achievements.has('arsenal'))
  flight.install('shield')
  const hull = flight.hull
  flight.damage()
  assert.equal(flight.hull, hull)
  assert.equal(flight.shield, 0)
  assert.ok(flight.achievements.has('aegis'))
})


test('Nova splash damages close targets while preserving depth separation', () => {
  const flight = new Flight(routes[0])
  flight.rocks.length = 0
  flight.spawnRock(200, 340, 14, 0, 0, 0, 2)
  flight.spawnRock(242, 340, 13, 0, 0, 0, 1)
  flight.spawnRock(225, 340, 13, 0, 0, 0, 1)
  const deep = flight.rocks[2]
  deep.z = 90
  flight.shots = [{ x: 200, y: 340, z: 0, vz: 0, angle: -Math.PI / 2, weapon: 'nova', damage: 2, energy: 1 }]
  flight.moveShots(0)
  assert.deepEqual(flight.rocks, [deep])
  assert.ok(flight.blasts.some((blast) => blast.kind === 'nova'))
})
