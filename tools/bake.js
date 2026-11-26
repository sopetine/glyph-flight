import {
  AmbientLight, CanvasTexture, DirectionalLight, Group, IcosahedronGeometry,
  Mesh, MeshStandardMaterial, OrthographicCamera, Scene, SphereGeometry,
  TorusGeometry, WebGLRenderer,
} from 'three'
import { EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { AsciiEffect } from '@niccolofanton/morphing-ascii-shader'

const renderer = new WebGLRenderer({ preserveDrawingBuffer: true })
const camera = new OrthographicCamera(-1.35, 1.35, 1.35, -1.35, 0.1, 20)
camera.position.z = 5

const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })

function terrain(kind) {
  const map = canvas(256, 128)
  const context = map.getContext('2d')
  const data = context.createImageData(256, 128)
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 256; x++) {
      const u = x / 256 * Math.PI * 2
      const v = y / 128 * Math.PI
      const drift = Math.sin(u * 3 + v * 5) + 0.65 * Math.cos(u * 8 - v * 7)
      const detail = Math.sin(u * 21 + v * 23) * Math.cos(v * 17 - u * 10)
      let shade = 152 + 42 * drift + 20 * detail
      if (kind === 'moon') shade = 180 + 35 * drift + 25 * detail - 75 * Number(drift > 0.9)
      if (kind === 'rings') shade = 174 + 58 * Math.sin(v * 22 + 0.55 * drift) + 12 * detail
      if (kind === 'ember') shade = 115 + 38 * drift + 85 * Number(Math.abs(drift + 0.35 * detail) < 0.15)
      const index = (y * 256 + x) * 4
      data.data.set([shade, shade, shade, 255], index)
    }
  }
  context.putImageData(data, 0, 0)
  return new CanvasTexture(map)
}

function makePlanet(kind) {
  const group = new Group()
  const radius = kind === 'rings' ? 0.67 : 1.05
  const world = new Mesh(new SphereGeometry(radius, 48, 32), new MeshStandardMaterial({
    map: terrain(kind), roughness: 1,
  }))
  group.add(world)
  if (kind === 'rings') {
    for (const [distance, thickness, color] of [[0.95, 0.025, 0x666666], [1.05, 0.036, 0xaaaaaa], [1.17, 0.021, 0x999999]]) {
      const ring = new Mesh(new TorusGeometry(distance, thickness, 8, 80), new MeshStandardMaterial({ color }))
      ring.rotation.x = 1.18
      ring.rotation.y = -0.26
      group.add(ring)
    }
  }
  return { group, world }
}

function makeRock(variant) {
  const geometry = new IcosahedronGeometry(0.98, 1)
  const positions = geometry.getAttribute('position')
  const phase = variant * 2.7
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
    const irregular = 1 + 0.21 * Math.sin(8 * x + 5 * y - 7 * z + phase)
    positions.setXYZ(i, x * irregular * 1.12, y * irregular * (0.87 + variant * 0.055), z * irregular)
  }
  geometry.computeVertexNormals()
  const object = new Mesh(geometry, new MeshStandardMaterial({
    color: 0xbbbbbb, roughness: 1, flatShading: true,
  }))
  return { group: object, world: object }
}

function bake(name, frameSize, model, planet, crescent = false) {
  const scene = new Scene()
  scene.add(new AmbientLight(0xffffff, crescent ? .08 : 1))
  const key = new DirectionalLight(0xffffff, crescent ? 3.8 : 2)
  key.position.set(-2.8, 2.4, crescent ? -3.4 : 3)
  scene.add(key)
  const fill = new DirectionalLight(0x888888, crescent ? 0 : .4)
  fill.position.set(3, -1, 3)
  scene.add(fill)
  scene.add(model.group)

  const composer = new EffectComposer(renderer)
  composer.setSize(frameSize, frameSize)
  composer.addPass(new RenderPass(scene, camera))
  const effect = new AsciiEffect({
    charset: ' .:-+*#%@',
    edgeChars: '-|/\\',
    cellSize: planet ? 10 : 14,
    colorMode: 3,
    invert: true,
    glyphScale: 1.57,
    whiteCutoff: 1.01,
    contrast: 1.04,
    gamma: 1.07,
    edgeThreshold: 0.72,
    colorVar: 0,
    noise: 0,
  })
  composer.addPass(new EffectPass(camera, effect))
  const output = canvas(frameSize * 6, frameSize * 4)
  const context = output.getContext('2d', { willReadFrequently: true })
  const facets = canvas(frameSize * 6, frameSize * 4)
  const facetContext = facets.getContext('2d', { willReadFrequently: true })
  const low = canvas(frameSize / 4, frameSize / 4)
  const lowContext = low.getContext('2d')
  facetContext.imageSmoothingEnabled = false
  model.group.rotation.z = planet ? -0.16 : 0.29
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2
    model.world.rotation.y = angle
    model.world.rotation.x = planet ? 0.15 : 0.25 + 0.5 * Math.sin(angle)
    composer.render(1 / 12)
    const x = i % 6 * frameSize, y = Math.floor(i / 6) * frameSize
    context.drawImage(renderer.domElement, x, y)
    renderer.render(scene, camera)
    lowContext.drawImage(renderer.domElement, 0, 0, low.width, low.height)
    facetContext.drawImage(low, x, y, frameSize, frameSize)
  }
  const image = context.getImageData(0, 0, output.width, output.height)
  const shape = facetContext.getImageData(0, 0, output.width, output.height).data
  for (let i = 0; i < image.data.length; i += 4) {
    // The shader emits opaque pixels. Use luminosity as alpha over a low-resolution faceted silhouette.
    const light = Math.max(0, image.data[i] - 8)
    const base = shape[i] > 10 ? Math.ceil(shape[i] / 48) * (planet ? 8 : 14) : 0
    image.data[i + 3] = Math.min(255, base + 290 * (light / 255) ** 0.68)
    image.data[i] = image.data[i + 1] = image.data[i + 2] = 255
  }
  context.putImageData(image, 0, 0)
  composer.dispose()
  return [name, output.toDataURL('image/png')]
}

window.bakeAtlases = () => [
  ...['moon', 'rings', 'ember'].map((name) => bake(name, 240, makePlanet(name), true)),
  bake('rings-crescent', 240, makePlanet('rings'), true, true),
  ...[0, 1, 2].map((variant) => bake('rock-' + variant, 120, makeRock(variant), false)),
]
