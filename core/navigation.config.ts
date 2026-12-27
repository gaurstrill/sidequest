export const navigation = {
  debounceMs: 400, minimumQuery: 3, maximumQuery: 150, results: 5,
  requestTimeoutMs: 20_000, etaRefreshMs: 30_000,
  alternativesMetres: 100_000, maxRoutes: 3,
  profiles: { Driving: 'driving-car', Walking: 'foot-walking', Cycling: 'cycling-regular' },
} as const
