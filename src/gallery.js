import { animations, clipDuration } from './decks.js'
import { clipFrame } from './clip.js'
import { createView } from './view.js'
import { formatTime, makeHud, makeMessage, motionPreference, showDeck, write } from './ui.js'

export function mountGallery(element, initialDeck, selectDeck) {
  element.append(document.querySelector('#gallery-template').content.cloneNode(true))
  const preview = element.querySelector('.phone')
  const updateHud = makeHud(element.querySelector('.hud'))
  const updateMessage = makeMessage(element.querySelector('.flight-message'))
  const list = element.querySelector('#deck-options')
  const progress = element.querySelector('.progress')
  const timeLabel = element.querySelector('#time-label')
  const pause = element.querySelector('#preview-pause')
  const replay = element.querySelector('#replay')
  const motion = element.querySelector('#motion')
  const controls = []
  let time = 0, paused = false, reduced = motionPreference(), lastSecond = -1
  let deck = initialDeck
  let scene

  function draw() {
    const state = clipFrame(time, reduced)
    scene?.draw(deck, state)
    updateHud(state, deck)
    updateMessage(state.message)
    progress.firstElementChild.style.transform = 'scaleX(' + time / clipDuration + ')'
    const second = Math.floor(time)
    if (second !== lastSecond) {
      lastSecond = second
      timeLabel.textContent = formatTime(second) + ' / ' + formatTime(clipDuration)
      progress.setAttribute('aria-valuenow', String(second))
    }
  }

  function displayPause() {
    pause.setAttribute('aria-pressed', String(paused))
    pause.innerHTML = paused ? '<span aria-hidden="true">▶</span> Resume' : '<span aria-hidden="true">Ⅱ</span> Pause'
  }

  function updateDeck(next) {
    deck = next
    selectDeck(next)
    showDeck(preview, next)
    controls.forEach((button, i) => button.setAttribute('aria-pressed', String(next === animations[i])))
    element.querySelector('#deck-description').textContent = next.description
    element.querySelector('#play-deck').textContent = next.name
    draw()
  }

  animations.forEach((option, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'deck'
    button.setAttribute('aria-label', option.name)
    const number = String(index + 1).padStart(2, '0')
    button.innerHTML = '<span class="deck-number" aria-hidden="true">' + number +
      '</span><span><span class="deck-name">' + option.name + '</span><span class="motion-mark" aria-hidden="true">' +
      option.mark + '</span></span>'
    button.addEventListener('click', () => updateDeck(option))
    list.append(button)
    controls.push(button)
  })
  motion.setAttribute('aria-pressed', String(reduced))
  motion.addEventListener('click', () => {
    reduced = !reduced
    write('reduced', reduced)
    motion.setAttribute('aria-pressed', String(reduced))
    draw()
  })
  replay.addEventListener('click', () => {
    time = 0
    paused = false
    displayPause()
    draw()
  })
  pause.addEventListener('click', () => {
    paused = !paused
    displayPause()
  })
  updateDeck(deck)

  const game = createView(element.querySelector('.canvas-mount'), (ready) => {
    scene = ready
    draw()
  }, (delta) => {
    if (paused || document.hidden) return
    time = (time + delta) % clipDuration
    draw()
  })
  return () => game.destroy(true)
}
