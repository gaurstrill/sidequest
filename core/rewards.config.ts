export const rewards = { arrive: 5, weekly: 20, favour: 10, visit: 20, explore: 20, manual: 5 } as const
export const progression = { xpPerHex: 1, pointsPerLevel: 25 } as const

export const badges = [
  { id: 'first', name: 'First steps', metric: 'hexes', goal: 1 },
  { id: 'scout', name: 'Scout', metric: 'hexes', goal: 10 },
  { id: 'pathfinder', name: 'Pathfinder', metric: 'hexes', goal: 50 },
  { id: 'promise', name: 'Promise kept', metric: 'respect', goal: 5 },
  { id: 'reliable', name: 'Go-to explorer', metric: 'respect', goal: 100 },
] as const
