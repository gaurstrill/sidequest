export const visitRadius = 75

export const templates = {
  favour: { name:'Favour', description:'Ask someone for a hand.', stage:2 },
  arrive: { name:'Arrive', description:'Build a weekly routine.', stage:3 },
  explore: { name:'Explore', description:'Clear new hexes or find a mystery hex.', stage:1 },
} as const
export const questConfig = {
  goals:[3,5,10], titleLimit:80, passedMs:3000,
  mystery:{ minMetres:400, maxMetres:1000, sampleMetres:30, mapZoom:14, loadMs:8000 },
} as const

export const favourConfig = {
  players:['You','Alex'],
  quickPicks:['Get me a coffee','Pick something up','Call me','Custom'],
  defaultOffer:'I owe you one',
  placeLimit:120, offerLimit:120,
} as const
