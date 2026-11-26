import './style.css'
import { animations } from './decks.js'
import { mountGame } from './game-ui.js'
import { mountGallery } from './gallery.js'
import { read, write } from './ui.js'

const app = document.querySelector('#app')
const links = document.querySelectorAll('.site-head nav a')
let cleanup
let deck = animations.find((option) => option.id === read('animation')) ?? animations[0]

function route() {
  const playing = location.hash === '#play'
  cleanup?.()
  app.replaceChildren()
  document.body.classList.toggle('playing', playing)
  links[Number(playing)].setAttribute('aria-current', 'page')
  links[Number(!playing)].removeAttribute('aria-current')
  window.scrollTo(0, 0)
  cleanup = playing ? mountGame(app, deck) : mountGallery(app, deck, (next) => {
    deck = next
    write('animation', next.id)
  })
}

window.addEventListener('hashchange', route)
route()
