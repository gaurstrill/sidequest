import { validHex } from './cells.ts'
import { favourConfig as config, questConfig } from './missions.config.ts'
import { rewards } from './rewards.config.ts'
import type { Journal } from './missions.ts'

export type Player = typeof config.players[number]
export type FavourDraft = {
  id:string, title:string, place?:string, hex?:string, deadline?:number, offer?:string
}
export type Favour = FavourDraft & {
  peer?:string, reached?:boolean, type:'favour', sender:Player, helper:Player, offer:string, counter?:string,
  reward:number, late:boolean, redeemed:boolean,
} & (
  | {status:'active', phase:'sent'|'countered'|'accepted'|'delivered'}
  | {status:'completed', phase:'confirmed'}
  | {status:'expired'|'cancelled'|'declined', phase:'expired'|'cancelled'|'declined'}
)
export type Operation='accept'|'decline'|'counter'|'cancel'|'deliver'|'confirm'|'redeem'
export type FavourAction =
  | {kind:'send',actor:Player,draft:FavourDraft}
  | {kind:'favour',actor:Player,id:string,operation:Operation,offer?:string}

export function otherPlayer(actor:Player):Player {
  return actor==='You'?'Alex':'You'
}

export function sendFavour(draft:FavourDraft,sender:Player,now:number):Favour {
  const {id,deadline}=draft
  const title=draft.title.trim(), place=draft.place?.trim(), offer=draft.offer?.trim()||config.defaultOffer
  if (!place || !validHex(draft.hex)) throw Error('Choose a place on the map or by search.')
  if (!id || !title || title.length>questConfig.titleLimit || offer.length>config.offerLimit ||
      (place && place.length>config.placeLimit)) throw Error('Check the request, place and offer.')
  if (deadline!==undefined && (!Number.isFinite(deadline)||deadline<=now)) throw Error('Choose a future deadline.')
  return {type:'favour',id,title,offer,deadline,place,hex:draft.hex,sender,helper:otherPlayer(sender),
    reward:rewards.favour,phase:'sent',status:'active',late:false,redeemed:false}
}

// Both the UI and the reducer use this allowlist. Counter acceptance is final.
export function operations(f:Favour,actor:Player):Operation[] {
  if (actor!==f.sender && actor!==f.helper) return []
  const sender=actor===f.sender
  switch (f.phase) {
    case 'sent': return sender?['cancel']:['accept','counter','decline']
    case 'countered': return sender?['accept','decline','cancel']:[]
    case 'accepted': return sender?['cancel']:['deliver']
    case 'delivered': return sender?['confirm']:[]
    case 'confirmed': return actor===f.helper && !f.redeemed?['redeem']:[]
    default: return []
  }
}

export function changeFavour(f:Favour,action:FavourAction|undefined,now:number):Favour {
  const late=f.deadline!==undefined && now>f.deadline
  if (!action && !late) return f
  const {place,hex,...closed}=f
  if (late && (f.phase==='sent'||f.phase==='countered'))
    return {...closed,status:'expired',phase:'expired'}
  if (action?.kind!=='favour' || action.id!==f.id || !operations(f,action.actor).includes(action.operation)) return f
  switch (action.operation) {
    case 'counter': {
      const counter=action.offer?.trim()
      if (!counter || counter.length>config.offerLimit) return f
      return {...f,status:'active',phase:'countered',counter}
    }
    case 'accept': return {...f,status:'active',phase:'accepted',offer:f.counter??f.offer}
    case 'decline': return {...closed,status:'declined',phase:'declined'}
    case 'cancel': return {...closed,status:'cancelled',phase:'cancelled'}
    case 'deliver': return {...f,status:'active',phase:'delivered',late}
    case 'confirm': return {...closed,status:'completed',phase:'confirmed'}
    case 'redeem': return {...f,redeemed:true}
  }
}

// One confirmed quest is one permanent credit and its corresponding IOU.
export function wallet(journal:Journal,player:Player) {
  const ious=journal.missions.filter((m):m is Favour=>
    m.type==='favour' && m.phase==='confirmed' && m.helper===player)
  return {ious,points:ious.reduce((n,f)=>n+f.reward,0)}
}

// Keep machine-readable latitude/longitude pairs out of free-text sharing too.
export function sharedText(value:string) {
  const text=value.trim()
  if (/(?:^|[^\d.])[+-]?\d{1,3}(?:\.\d+)?\s*[,;]\s*[+-]?\d{1,3}(?:\.\d+)?(?!\d)|[+-]?\d{1,3}\.\d+\s+[+-]?\d{1,3}\.\d+/.test(text))
    throw Error('Use a place name instead of coordinates.')
  return text
}
