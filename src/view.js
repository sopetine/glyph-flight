import Phaser from 'phaser'
import { AnsiRenderer } from './ansi.js'
import { W, H } from './decks.js'
import { cameraKick } from './impact.js'

class FlightScene extends Phaser.Scene {
  constructor(onCreate, tick, quality) {
    super('flight')
    this.onCreate = onCreate
    this.tick = tick
    this.quality = quality
  }

  create() {
    const width = W * this.quality, height = H * this.quality
    this.frameTexture = this.textures.createCanvas('ansi-frame', width, height)
    this.renderer = new AnsiRenderer(this.frameTexture.context, this.quality)
    this.add.image(width / 2, height / 2, 'ansi-frame')
    this.onCreate(this)
  }

  update(_time, delta) {
    this.tick(Math.min((this.game.loop.rawDelta || delta) / 1000, .25))
  }

  draw(animation, state) {
    const frame = Math.floor(state.time * 60)
    if (this.frame === frame && this.animation === animation && this.reduced === state.reduced && state.time !== 0) return
    this.frame = frame
    this.animation = animation
    this.reduced = state.reduced
    const [x, y] = cameraKick(state.blasts, state.time, state.reduced)
    this.cameras.main.setScroll(x * this.quality, y * this.quality)
    this.renderer.draw(animation, state)
    this.frameTexture.refresh()
  }
}

export function createView(mount, onCreate, tick) {
  const quality = devicePixelRatio > 1.5 ? 2 : 1.5
  return new Phaser.Game({
    type: Phaser.WEBGL,
    parent: mount,
    width: W * quality,
    height: H * quality,
    backgroundColor: '#050611',
    audio: { noAudio: true },
    disableContextMenu: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: new FlightScene(onCreate, tick, quality),
  })
}
