import { W, H, clamp } from './decks.js'
import { clipFrame } from './clip.js'
import { FlightAudio } from './audio.js'
import { Flight, routes, nextRoute } from './flight.js'
import { createView } from './view.js'
import { awards, weapons } from './armory.js'
import { flightAnimation, shuffleAnimations } from './motion.js'
import { formatScore, formatTime, makeHud, makeMessage, motionPreference, read, showDeck, write } from './ui.js'

const simulationStep = 1 / 60

export function mountGame(element, deck) {
  element.append(document.querySelector('#game-template').content.cloneNode(true))
  const screen = element.querySelector('.game-screen')
  const mount = element.querySelector('.canvas-mount')
  const pauseButton = element.querySelector('#pause-flight')
  const overlay = element.querySelector('#game-overlay')
  const timer = element.querySelector('.route-time')
  const armory = element.querySelector('.armory-hud')
  const toast = element.querySelector('.flight-toast')
  const savedAwards = read('achievements')
  const earned = new Set(Array.isArray(savedAwards) ? savedAwards.filter((id) => Object.hasOwn(awards, id)) : [])
  let toastUntil = 0
  let armoryLabel = ''
  const updateHud = makeHud(element.querySelector('.hud'))
  const updateMessage = makeMessage(element.querySelector('.flight-message'))
  const audio = new FlightAudio(read('muted') ?? false)
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  let reduced = motionPreference()
  let chosen = routes.find((route) => route.id === read('route')) ?? routes[0]
  let scene, flight, dragging
  let mode = 'launch'
  let lastSecond = -1
  let attractTime = 9.05
  let accumulated = 0
  let crashAge = 0
  let animationOrder

  showDeck(screen, deck)

  function settingsMarkup() {
    return '<div class="settings">' +
      '<button class="subtle-button" type="button" data-setting="mute" aria-pressed="' + audio.muted + '">' +
      (audio.muted ? 'Sound off' : 'Sound on') + '</button>' +
      '<button class="subtle-button" type="button" data-setting="motion" aria-pressed="' + reduced + '">Reduce motion</button></div>'
  }

  function draw(state, showMessage = true) {
    const selection = animationOrder && flight ? flightAnimation(animationOrder, state.time, flight.route.duration) : undefined
    const current = selection?.current ?? deck
    if (screen.dataset.animation !== current.id) showDeck(screen, current)
    scene?.draw(current, selection?.previous ? { ...state, previousAnimation: selection.previous.id, mix: selection.mix } : state)
    updateHud(state, current)
    updateMessage(showMessage ? state.message : null)
    if (state.weapon) {
      const label = weapons[state.weapon].name + ' ' + ['','I','II','III'][state.weaponRank]
      const charge = 'SHIELD ' + state.shield + '/2'
      if (armoryLabel !== label + charge) {
        armory.firstElementChild.textContent = label
        armory.lastElementChild.textContent = charge
        armoryLabel = label + charge
      }
    }
    if (state.time > toastUntil) toast.hidden = true
  }

  function setPanel(content) {
    overlay.hidden = false
    timer.hidden = mode === 'launch' || mode === 'log'
    pauseButton.hidden = true
    armory.hidden = true
    overlay.innerHTML = '<div class="flight-panel" role="dialog" aria-modal="true" aria-labelledby="panel-title">' + content + '</div>'
    overlay.querySelector('.primary-button')?.focus({ preventScroll: true })
  }

  function showLaunch() {
    mode = 'launch'
    screen.dataset.status = mode
    const choices = routes.map((route) => '<option value="' + route.id + '"' +
      (route === chosen ? ' selected' : '') + '>' + route.name + ' · ' + formatTime(route.duration) +
      '</option>').join('')
    setPanel('<h1 id="panel-title">Glyph <em>Flight</em></h1><p>Drag to steer and auto-fire. Collect weapon capsules and shields before the bosses arrive.</p>' +
      '<label class="route-select">ROUTE<select id="route-picker">' + choices + '</select></label>' +
      '<button type="button" class="primary-button" data-action="launch" disabled>Launch <span class="arrow" aria-hidden="true">↗</span></button>' +
      settingsMarkup() + '<button class="subtle-button flight-log" type="button" data-action="log">Flight log · ' +
      earned.size + ' / ' + Object.keys(awards).length + '</button><br><a href="#" class="back-link">← Animations</a>')
  }

  function begin(route) {
    if (!scene || !route) return
    chosen = route
    write('route', route.id)
    flight = new Flight(route, Math.floor(Math.random() * 4294967296))
    toast.hidden = true
    toastUntil = 0
    animationOrder = shuffleAnimations(deck)
    audio.unlock()
    audio.reset()
    lastSecond = -1
    accumulated = 0
    displayFlight()
    draw(flight.frame(reduced))
  }

  function displayFlight() {
    mode = 'flying'
    screen.dataset.status = mode
    pauseButton.hidden = false
    overlay.hidden = true
    timer.hidden = false
    armory.hidden = false
  }

  function releasePointer() {
    if (dragging && mount.hasPointerCapture(dragging.id)) {
      mount.releasePointerCapture(dragging.id)
    }
    dragging = undefined
  }

  function pause() {
    if (mode !== 'flying') return
    releasePointer()
    mode = 'paused'
    screen.dataset.status = mode
    setPanel('<h2 id="panel-title">Paused</h2><p>' + chosen.name + ' · ' + formatTime(chosen.duration - flight.time) +
      ' remaining</p><div class="stack"><button class="primary-button" type="button" data-action="resume">Resume flight</button>' +
      '<button class="subtle-button" type="button" data-action="retry">Restart route</button></div>' +
      settingsMarkup() + '<a href="#" class="back-link">← Animations</a>')
  }

  function finish() {
    releasePointer()
    const cleared = flight.status === 'clear'
    mode = flight.status
    screen.dataset.status = mode
    scene.cameras.main.setScroll(0, 0)
    const best = Math.max(read('best:' + chosen.id) ?? 0, flight.score)
    write('best:' + chosen.id, best)
    const complete = cleared && flight.encounters.bossesCleared === flight.bossTarget
    const title = complete ? 'Flight clear' : cleared ? 'Route survived' : 'Ship lost'
    const result = cleared ? (flight.escapeBonus ? 'Exit corridor secured' : 'Reached the exit') : 'Hull lost'
    setPanel('<h2 id="panel-title">' + title + '</h2><p>' + chosen.name +
      ' · ' + formatTime(flight.time) + ' · ' + result + '</p>' +
      '<p>' + flight.encounters.bossesCleared + ' / ' + flight.bossTarget + ' bosses defeated</p>' +
      '<div class="score-value" aria-label="Score">' + formatScore(flight.score) + '</div>' +
      '<p class="score-best">Personal best ' + formatScore(best) + '</p>' +
      '<div class="stack"><button class="primary-button" type="button" data-action="' + (cleared ? 'next' : 'retry') +
      '">' + (cleared ? 'Next route' : 'Retry') + '</button><button class="subtle-button" type="button" data-action="' +
      (cleared ? 'retry' : 'next') + '">' + (cleared ? 'Retry' : 'Next route') + '</button></div>' +
      '<a href="#" class="back-link">← Animations</a>')
  }

  function updateTimer() {
    const remaining = Math.max(0, Math.ceil(chosen.duration - flight.time))
    if (lastSecond === remaining) return
    lastSecond = remaining
    timer.textContent = formatTime(remaining)
    timer.setAttribute('aria-label', formatTime(remaining) + ' remaining')
  }

  function point(event) {
    const bounds = scene.game.canvas.getBoundingClientRect()
    return { x: (event.clientX - bounds.left) / bounds.width * W, y: (event.clientY - bounds.top) / bounds.height * H }
  }

  mount.addEventListener('pointerdown', (event) => {
    if (mode !== 'flying' || dragging || !event.isPrimary) return
    const start = point(event)
    if (start.y < H / 2 || start.y > H || start.x < 0 || start.x > W) return
    event.preventDefault()
    mount.setPointerCapture(event.pointerId)
    dragging = {
      id: event.pointerId, x: start.x, y: start.y,
      shipX: flight.ship.x, shipY: Math.min(flight.ship.y, start.y - 45),
    }
    flight.steer(dragging.shipX, dragging.shipY)
  }, options)
  mount.addEventListener('pointermove', (event) => {
    if (mode !== 'flying' || dragging?.id !== event.pointerId) return
    const position = point(event)
    flight.steer(dragging.shipX + position.x - dragging.x,
      Math.min(dragging.shipY + position.y - dragging.y, position.y - 45))
  }, options)
  for (const event of ['pointercancel', 'pointerup', 'lostpointercapture']) {
    mount.addEventListener(event, (pointer) => {
      if (dragging?.id !== pointer.pointerId) return
      dragging = undefined
      if (flight) flight.steer(flight.ship.x, flight.ship.y)
    }, options)
  }
  mount.addEventListener('contextmenu', (event) => event.preventDefault(), options)
  pauseButton.addEventListener('click', pause, options)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  }, options)
  window.addEventListener('pagehide', pause, options)
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (mode === 'flying') pause()
    else if (mode === 'paused') {
      audio.unlock()
      displayFlight()
    }
  }, options)

  overlay.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    switch (button.dataset.action) {
      case 'log': {
        mode = 'log'
        const entries = Object.entries(awards).map(([id, [title, detail]]) =>
          '<li class="' + (earned.has(id) ? 'earned' : '') + '"><strong>' + (earned.has(id) ? '✓ ' : '◇ ') + title +
          '</strong><span>' + detail + '</span></li>').join('')
        setPanel('<h2 id="panel-title">Flight log</h2><p>' + earned.size + ' achievements earned</p><ul class="award-list">' +
          entries + '</ul><button class="primary-button" type="button" data-action="log-back">Back to launch</button>')
        return
      }
      case 'log-back':
        showLaunch()
        const launch = overlay.querySelector('[data-action="launch"]')
        launch.disabled = !scene
        if (scene) launch.focus({ preventScroll: true })
        return
      case 'launch':
        begin(routes.find((route) => route.id === overlay.querySelector('#route-picker').value))
        return
      case 'resume':
        audio.unlock()
        displayFlight()
        return
      case 'retry':
        begin(chosen)
        return
      case 'next':
        begin(nextRoute(chosen))
        return
    }
    if (button.dataset.setting === 'mute') {
      audio.muted = !audio.muted
      audio.unlock()
      write('muted', audio.muted)
      button.setAttribute('aria-pressed', String(audio.muted))
      button.textContent = audio.muted ? 'Sound off' : 'Sound on'
    }
    if (button.dataset.setting === 'motion') {
      reduced = !reduced
      write('reduced', reduced)
      button.setAttribute('aria-pressed', String(reduced))
      if (flight) draw(flight.frame(reduced))
    }
  }, options)

  function handleEvent(event) {
    audio.play(event)
    const id = event.startsWith('award:') ? event.slice(6) : null
    if (id && !earned.has(id)) {
      earned.add(id)
      write('achievements', [...earned])
      toast.textContent = '◇ ' + awards[id][0]
      toast.hidden = false
      toastUntil = flight.time + 2.4
    } else if (event === 'module' || event === 'shield') {
      toast.textContent = event === 'shield' ? 'Shield secured' : weapons[flight.weapon].name + ' installed'
      toast.hidden = false
      toastUntil = flight.time + 2.0
    }
  }

  showLaunch()
  const game = createView(mount, (ready) => {
    scene = ready
    const launch = overlay.querySelector('[data-action="launch"]')
    if (launch) {
      launch.disabled = false
      launch.focus({ preventScroll: true })
    }
    draw(clipFrame(attractTime, reduced), false)
  }, (delta) => {
    if (mode === 'launch') {
      if (!reduced) attractTime = clamp(attractTime + delta, 0, 12) % 12
      draw(clipFrame(attractTime, reduced), false)
      return
    }
    if (mode === 'crashing') {
      crashAge += delta
      flight.moveParticles(delta)
      draw({ ...flight.frame(reduced), time: flight.time + crashAge }, false)
      if (crashAge >= .6) finish()
      return
    }
    if (mode !== 'flying') return
    accumulated += delta
    while (accumulated >= simulationStep && flight.status === 'flying') {
      accumulated -= simulationStep
      for (const event of flight.step(simulationStep)) handleEvent(event)
    }
    audio.music(flight.time, chosen.sectors[flight.sector])
    draw(flight.frame(reduced))
    updateTimer()
    if (flight.status === 'lost' && !reduced) {
      mode = 'crashing'
      screen.dataset.status = mode
      pauseButton.hidden = true
      crashAge = 0
      releasePointer()
    } else if (flight.status !== 'flying') finish()
  })
  return () => {
    listeners.abort()
    releasePointer()
    audio.destroy()
    game.destroy(true)
  }
}
