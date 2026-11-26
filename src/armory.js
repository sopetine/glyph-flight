export const weapons = {
  pulse: { name: 'Pulse Repeater', mark: '+', color: 5, rate: .18, speed: 610, angles: [0], damage: 1 },
  arc: { name: 'Arc Scatter', mark: 'W', color: 2, rate: .26, speed: 565, angles: [-.18, 0, .18], damage: 1 },
  rail: { name: 'Rail Lance', mark: 'I', color: 6, rate: .30, speed: 815, angles: [0], damage: 2, piercing: true },
  nova: { name: 'Nova Cannon', mark: 'O', color: 4, rate: .32, speed: 490, angles: [0], damage: 2, explosive: true },
}

export const modules = ['arc', 'rail', 'nova', 'pulse']

export const awards = {
  fracture: ['First Fracture', 'Split your first large asteroid.'],
  salvage: ['Field Salvage', 'Install a weapon capsule.'],
  tune: ['Fine Tuning', 'Reach level II with any weapon.'],
  aegis: ['Aegis', 'Let a shield absorb a collision.'],
  arsenal: ['Arsenal', 'Use all four weapons in one run.'],
  ace: ['Boss Hunter', 'Defeat your first boss.'],
  sweep: ['Clean Sweep', 'Defeat every boss on a route.'],
  ghost: ['Ghost Flight', 'Reach an exit without losing hull.'],
}
