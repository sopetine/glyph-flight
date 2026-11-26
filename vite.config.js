import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const require = createRequire(import.meta.url)
const phaserRequire = createRequire(require.resolve('phaser'))
const licenseFiles = [
  join(dirname(phaserRequire.resolve('eventemitter3')), 'LICENSE'),
  'node_modules/phaser/LICENSE.md',
  'node_modules/@niccolofanton/morphing-ascii-shader/LICENSE',
  'src/fonts/Chakra-LICENSE.txt',
  'src/fonts/Plex-LICENSE.txt',
]

export default defineConfig({
  plugins: [
    {
      name: 'standalone-license-notices',
      apply: 'build',
      transformIndexHtml: () => [{
        tag: 'script',
        attrs: { type: 'text/plain', id: 'third-party-notices' },
        children: licenseFiles.map((path) => readFileSync(path, 'utf8')).join('\n\n'),
        injectTo: 'body',
      }],
    },
    viteSingleFile(),
  ],
  server: { host: '0.0.0.0', port: 5177, strictPort: true },
  preview: { host: '0.0.0.0', port: 4177, strictPort: true },
})
