export const rewards = { arrive: 5, weekly: 20, favour: 10, visit: 20, explore: 20, manual: 5 } as const
export const progression = { xpPerHex: 1, pointsPerLevel: 25, stepIncrease: 5 } as const

export const badges = [
  { id: 'first', name: 'First steps', metric: 'hexes', goal: 1 },
  { id: 'scout', name: 'Scout', metric: 'hexes', goal: 10 },
  { id: 'pathfinder', name: 'Pathfinder', metric: 'hexes', goal: 50 },
  { id: 'promise', name: 'Promise kept', metric: 'respect', goal: 5 },
  { id: 'reliable', name: 'Go-to explorer', metric: 'respect', goal: 100 },
] as const

export const ranks = [
  {name:'E',level:1}, {name:'D',level:10}, {name:'C',level:20},
  {name:'B',level:35}, {name:'A',level:50}, {name:'S',level:75},
] as const
export const dispatchConfig = {
  verified:10, reported:5, bonus:15, exploreGoals:[1,2],
  routine:['Finish a familiar routine','Complete one planned errand'],
  indoor:['Put one item back in its place','Write down a plan for tomorrow','Clear a small space on your desk','Sort three loose items'],
  levelMs:2300, rankMs:4800,
} as const

export const riftRules = {
  startHour:6, endHour:21, starter:25, goal:3, nearbyRings:1,
  bands:{
    E:{minMetres:300,maxMetres:500,reward:20},
    D:{minMetres:500,maxMetres:1000,reward:35},
    C:{minMetres:1000,maxMetres:2000,reward:60},
  },
} as const
