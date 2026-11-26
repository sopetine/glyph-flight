export const palette = {
  ship: 0x62edff, rock: 0xff4da1, shard: 0xffdb78, planet: 0x9988ff,
}

export const animations = [
  { id: 'scan', name: 'Scanline Forge', mark: '+#@', description: 'A luminous scan writes new symbols across the planet and lights each pass with a cyan sweep.' },
  { id: 'fracture', name: 'Glyph Fracture', mark: '/%+', description: 'The planet breaks into jagged 3D plates that separate, scatter, and lock back together.' },
  { id: 'vortex', name: 'Spiral Vortex', mark: '@*o', description: 'A rotating spiral winds text around the world and pulls flying glyphs into its arms.' },
  { id: 'rain', name: 'Code Rain', mark: '101', description: 'Fast columns of cycling digits fall through the silhouette and drip off its trailing edge.' },
  { id: 'shock', name: 'Shock Rings', mark: '°O°', description: 'Expanding rings replace and push glyphs outward as they travel across the surface.' },
  { id: 'orbit', name: 'Orbital Weave', mark: 'o×+', description: 'Three rings of symbols travel in different 3D planes and pass behind and in front of the world.' },
  { id: 'trace', name: 'Photon Trace', mark: '-|/', description: 'An angular beam draws the surface in line characters and trails fading paths behind it.' },
  { id: 'fold', name: 'Gravity Fold', mark: '╱+╲', description: 'Bands of glyphs tilt on their axes, exposing the volume before snapping back into alignment.' },
  { id: 'echo', name: 'Chromatic Echo', mark: '≡*≡', description: 'Delayed silhouettes slide apart in depth and leave short-lived cyan and pink afterimages.' },
  { id: 'assembly', name: 'Nebula Assembly', mark: '·+█', description: 'A cloud of characters flies in from different depths and assembles the world cell by cell.' },
]

export const W = 400
export const H = 760
export const clipDuration = 12
export const hex = (color) => '#' + color.toString(16).padStart(6, '0')
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
export const lerp = (from, to, amount) => from + (to - from) * amount
export const smooth = (amount) => {
  const t = clamp(amount, 0, 1)
  return t * t * (3 - 2 * t)
}

export const planets = {
  moon: { name: 'Icy Moon', subtitle: 'Fracture field', rock: 0 },
  rings: { name: 'Ringed Planet', subtitle: 'Crossing debris', rock: 1 },
  ember: { name: 'Volcanic Planet', subtitle: 'Fast clusters', rock: 2 },
}
