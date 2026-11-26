const cues = {
  hit: [310, 156, .075, 'triangle', .057],
  split: [137, 54, .2, 'triangle', .115],
  pickup: [535, 840, .1, 'sine', .046],
  charged: [248, 836, .28, 'triangle', .088],
  damage: [101, 57, .26, 'sawtooth', .060],
  lost: [124, 29, .4, 'triangle', .09],
  clear: [283, 592, .37, 'triangle', .09],
  approach: [196, 288, .55, 'sine', .085],
  boss: [124, 49, .73, 'triangle', .13],
  bossDown: [174, 525, .46, 'triangle', .12],
  module: [365, 825, .23, 'triangle', .07],
  shield: [286, 510, .19, 'sine', .07],
  shieldBlock: [700, 170, .22, 'triangle', .09],
  repair: [310, 610, .25, 'sine', .07],
}
const motifs = {
  moon: [110, 0, 165, 131, 0, 220, 165, 0],
  rings: [98, 147, 0, 185, 196, 0, 147, 0],
  ember: [82, 0, 123, 110, 164, 123, 0, 98],
}

export class FlightAudio {
  constructor(muted) {
    this.muted = muted
    this.nextBeat = 0
    this.beat = 0
  }

  unlock() {
    const Audio = window.AudioContext ?? window.webkitAudioContext
    if (this.muted || !Audio) return
    try {
      this.context ??= new Audio()
      this.context.resume().catch(() => {})
    } catch {
      // Audio availability does not affect gameplay.
    }
  }

  tone(from, to, duration, type, volume) {
    if (this.muted || this.context?.state !== 'running') return
    const context = this.context
    const now = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, now)
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration)
    gain.gain.setValueAtTime(.0001, now)
    gain.gain.linearRampToValueAtTime(volume, now + .012)
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration + .015)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + duration + .018)
  }

  play(event) {
    const cue = cues[event]
    if (cue) this.tone(...cue)
  }

  music(time, planet) {
    if (time < this.nextBeat) return
    this.nextBeat = time + (planet === 'ember' ? .325 : .38)
    const note = motifs[planet][this.beat % 8]
    if (note) this.tone(note, note, .34, 'sine', .035)
    this.beat++
  }

  reset() {
    this.nextBeat = 0
    this.beat = 0
  }

  destroy() {
    this.context?.close().catch(() => {})
  }
}
