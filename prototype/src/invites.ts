// Only the fragment carries the bearer code. HTTP unfurlers receive the generic site.
export function inviteLink(base:string,code?:string) {
  const url=new URL(base)
  url.search=''
  url.hash=code?'invite='+code:'quests'
  return url.href
}
export function whatsapp(base:string,code?:string) {
  const text=code?'A Sidequest Favour for you. Open privately: ':'Your Sidequest Favour has an update. '
  return 'https://wa.me/?text='+encodeURIComponent(text+inviteLink(base,code))
}
export const questLink=(hash:string)=>hash.startsWith('#invite=')||hash==='#quests'
