# Glyph Flight

[Play Glyph Flight on GitHub Pages](https://sopetine.github.io/glyph-flight/)

A portrait ASCII arcade game for iPhone Safari. The opening gallery plays the same
12-second encounter across ten ANSI animation styles. Select an animation and tap
**Play**. The route picker offers a one-minute Test Flight with three bosses and three 6:30 routes with six bosses each.
Drag below the ship to steer. Shots fire automatically, and collecting shards
charges a temporary spread shot. Friendly couriers drop green hull repairs.
An armored boss appears in each stage with a stage-specific attack. Defeating
a boss earns points and restores one hull point if you need it. Surviving to the exit and defeating all three bosses earn different results. Weapon capsules swap between Pulse Repeater, Arc Scatter, Rail Lance, and Nova
Cannon. Collect a weapon again to upgrade it, and collect shield cells to absorb
hits. The Flight Log stores eight achievements in the browser. The selected
animation opens the run, followed by the nine others in a shuffled order.

## Open the game

- Open `dist/index.html` from a completed build. It is a single file with inline
  assets and opens the gallery first.
- To play from an iPhone on the same network as the Mac, run
  `python3 -m http.server 4188 --bind 0.0.0.0 --directory dist` after building.
  In iPhone Safari, open the Mac’s Wi-Fi address on port 4188.

## Build and test

```sh
pnpm install
pnpm test
pnpm build
pnpm dev
```

Run `python3 tools/browser-test.py` while the dev server is running to verify
the gallery, phone layout, launch, touch input, and pause/resume.
The Python tools use Playwright with Chromium installed.

The preview and flight share a live 3D renderer and one ANSI palette. It projects
glyphs from the planetary surface and faceted models, changes the symbols as motion
evolves, and adds local depth-scaled glow and light on nearby surfaces. Major blasts
shake the playfield while the HUD stays steady. Reduce Motion disables the shake. Near surfaces
mask the glow and glyphs behind them. The icy moon, ringed planet, and volcanic
stage have distinct background particles, lighting palettes, and enemy craft. Scenery is randomized per launch and uses independent depth,
parallax, desaturation, and blur. The 1.5× to 2× canvas keeps foreground glyphs sharp. Perspective, depth-sorted models,
and 3D distance checks carry through to gameplay. Phaser 4.2.1 manages the canvas,
timing, and camera. Personal bests and settings use local storage.

Safari does not expose programmable iPhone gameplay haptics. The game uses audio,
glyph particles, and optional shake for impact feedback.


The public site is published from the `gh-pages` branch. Build with
`pnpm build`, then publish `dist/index.html` at the root of that branch.
