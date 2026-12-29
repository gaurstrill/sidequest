export const navigation = {
  arrivalMetres:30, offRouteMetres:{Walking:30,Driving:50,Cycling:50},
  rerouteReadings:3, rerouteWaitMs:15_000, headingMinMetres:3,
  guidanceZoom:17, simulationMs:1000, detourMetres:85, clockMs:1000,
  debounceMs: 400, minimumQuery: 3, maximumQuery: 150, results: 5,
  requestTimeoutMs: 20_000, etaRefreshMs: 30_000,
  shapeSamples: 101, shapeToleranceMetres: 25, shapeOverlap: .95, themeFadeMs: 300,
  alternativesMetres: 100_000, maxRoutes: 3,
  profiles: { Driving: 'driving-car', Walking: 'foot-walking', Cycling: 'cycling-regular' },
} as const
