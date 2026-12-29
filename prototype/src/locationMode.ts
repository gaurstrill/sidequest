export type Mode = 'gps' | 'simulated' | 'paused'
const introKey='sidequest.introSeen'

export function introSeen() {
  try { return localStorage.getItem(introKey)==='yes' } catch { return false }
}
export function rememberIntro() {
  try { localStorage.setItem(introKey,'yes') } catch { /* Session only. */ }
}
export function openingMode():Mode {
  return introSeen()?'gps':'paused'
}

export const blocked='Location is blocked. Open this site’s settings in your browser, allow Location, then try again.'
export const unavailable="Your device can't provide a location right now."
export function watchGps(receive:PositionCallback, fail:(message:string)=>void) {
  let listening=true
  let id:number|undefined
  try {
    id=navigator.geolocation.watchPosition(
      fix=>{if(listening) receive(fix)},
      error=>{
        if(!listening) return
        if(error.code===1) fail(blocked)
        else if(error.code===3) fail('This is taking longer than usual. Still trying…')
        else fail(unavailable)
      },
      {enableHighAccuracy:true, maximumAge:0, timeout:15000},
    )
  } catch { fail(unavailable) }
  return ()=>{
    listening=false
    if(id!==undefined) navigator.geolocation.clearWatch(id)
  }
}
