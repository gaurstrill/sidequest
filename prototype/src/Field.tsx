export function Crest() {
  return <svg aria-hidden="true" width="48" height="48" viewBox="0 0 48 48">
    <path fill="var(--grass)" d="M24 1 44 12v24L24 47 4 36V12Z"/>
    <path fill="var(--logoInk)" d="M36 10 28 29 11 37l8-19Z"/>
    <path fill="var(--grass)" d="m30 17-5 9-9 5 6-10Z"/>
    <path fill="var(--logoInk)" d="m12 10 1.4 4.6L18 16l-4.6 1.4L12 22l-1.4-4.6L6 16l4.6-1.4Z"/>
  </svg>
}

export function Icon({name}: {name:'map'|'profile'|'missions'|'locate'|'play'|'pause'}) {
  const paths = {
    map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2ZM9 3v15m6-12v15',
    profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2Z',
    missions:'M5 21V4l7 1 7-2v11l-7 2-7-1',
    locate:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5m-12 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    play:'M4 11 21 3l-8 18-2-8Z',
    pause:'M8 5v14m8-14v14',
  }
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]}/></svg>
}
