import { hex, palette, planets } from './decks.js'

const storagePrefix = 'glyph-flight:'

export function read(key) {
  try {
    const value = localStorage.getItem(storagePrefix + key)
    return value === null ? undefined : JSON.parse(value)
  } catch {
    return undefined
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(storagePrefix + key, JSON.stringify(value))
  } catch {
    // The game remains playable when browser storage is unavailable.
  }
}

export function showDeck(element, animation) {
  element.dataset.animation = animation.id
  for (const name of ['ship', 'rock', 'shard', 'planet']) {
    element.style.setProperty('--tone-' + name, hex(palette[name]))
  }
}

export function makeHud(mount) {
  mount.innerHTML =
    '<div class="hud-hull"><small>HULL</small><span class="hull"><i></i><i></i><i></i></span></div>' +
    '<div class="hud-charge"><small>CHARGE</small><div class="charge" aria-label="Shard charge"><i></i></div></div>' +
    '<div class="hud-route" hidden><span></span><div><i></i><i></i><i></i></div></div>' +
    '<div class="hud-mode" hidden>SPREAD</div>' +
    '<div class="hud-score"><small>SCORE</small><b>000000</b></div>' +
    '<div class="boss-hud" hidden><span></span><div class="boss-health" role="meter" aria-label="Boss hull" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>'
  const hull = mount.querySelector('.hull')
  const cells = hull.children
  const score = mount.querySelector('.hud-score b')
  const route = mount.querySelector('.hud-route')
  const routeName = route.querySelector('span')
  const routeCells = route.querySelectorAll('i')
  const charge = mount.querySelector('.charge i')
  const mode = mount.querySelector('.hud-mode')
  const boss = mount.querySelector('.boss-hud')
  const bossName = boss.querySelector('span')
  const bossHealth = boss.querySelector('.boss-health')
  let lastState = {}

  return (state, deck) => {
    if (lastState.hull !== state.hull) {
      Array.from(cells, (cell, i) => cell.classList.toggle('depleted', i >= state.hull))
      hull.setAttribute('aria-label', state.hull + ' of 3 hull points')
    }
    if (lastState.score !== state.score) score.textContent = formatScore(state.score)
    if (lastState.charge !== state.charge) {
      charge.style.transform = 'scaleX(' + state.charge + ')'
      charge.parentElement.setAttribute('aria-label', 'Shard charge ' + Math.round(state.charge * 100) + '%')
    }
    if (lastState.overdrive !== state.overdrive) mode.hidden = !state.overdrive
    if (lastState.sector !== state.sector || lastState.planetKind !== state.planet.kind || lastState.deck !== deck.id) {
      route.hidden = deck.id !== 'orbit'
      routeName.textContent = planets[state.planet.kind].name
      routeCells.forEach((cell, i) => cell.classList.toggle('current', i === state.sector))
    }
    if (lastState.bossHp !== state.boss?.hp || lastState.bossName !== state.boss?.name) {
      boss.hidden = !state.boss
      if (state.boss) {
        const health = state.boss.hp / state.boss.maxHp
        bossName.textContent = state.boss.name
        bossHealth.firstElementChild.style.transform = 'scaleX(' + health + ')'
        bossHealth.setAttribute('aria-valuenow', String(Math.round(health * 100)))
      }
    }
    mount.classList.toggle('in-combat', state.combat)
    mount.classList.toggle('quiet', !state.combat && state.message)
    lastState = {
      hull: state.hull, score: state.score, charge: state.charge, overdrive: state.overdrive,
      sector: state.sector, planetKind: state.planet.kind, deck: deck.id,
      bossHp: state.boss?.hp, bossName: state.boss?.name,
    }
  }
}

export function makeMessage(element) {
  const label = document.createElement('span')
  const subtitle = document.createElement('small')
  element.append(label, subtitle)
  let previousTitle, previousDetail
  return (message) => {
    const title = message?.title ?? ''
    const detail = message?.detail ?? ''
    if (title !== previousTitle) {
      label.textContent = title
      previousTitle = title
    }
    if (detail !== previousDetail) {
      subtitle.textContent = detail
      previousDetail = detail
    }
    element.hidden = !title
  }
}

export const formatScore = (score) => String(score).padStart(6, '0')
export const formatTime = (seconds) => {
  const whole = Math.floor(seconds)
  return String(Math.floor(whole / 60)).padStart(2, '0') + ':' + String(whole % 60).padStart(2, '0')
}

export const motionPreference = () => read('reduced') ?? matchMedia('(prefers-reduced-motion: reduce)').matches
