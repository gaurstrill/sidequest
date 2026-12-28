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

export const arriveConfig = {
  quickPicks:['Office','Gym','College','Custom'],
  days:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],
  defaults:{days:[1,2,3,4,5],start:'08:00',end:'11:00',goal:3},
  dailyCap:3, verifiedFraction:0.5,
} as const
