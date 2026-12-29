import { discipline } from '../../core/dispatch.ts'
import type { Favour,FavourAction } from '../../core/favours.ts'
import { encode, decode, legacyKey, migrateProgress, progressKey, readJournal } from '../../core/progress.ts'
import type { Journal } from '../../core/missions.ts'

type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>

export function saveProgress(store:Store,raw:string) {
  // The old copy remains available if the v3 write fails.
  store.setItem(progressKey,raw)
  store.removeItem(legacyKey)
  store.removeItem('sidequest.cells.z18.v1')
}

export function loadProgress(getStore:()=>Store,now:number) {
  let raw:string|null=null
  let saved=true
  let previousLevel:number|undefined
  let arrivals=0
  try {
    const store=getStore()
    const current=store.getItem(progressKey)
    const original=current ?? store.getItem(legacyKey)
    const prior=original && JSON.parse(original)
    if(prior&&!prior.dispatch) previousLevel=prior.level
    arrivals=discipline(readJournal(original))
    raw=migrateProgress(original,now)
    if (raw!==current || store.getItem(legacyKey)!==null) saveProgress(store,raw)
  } catch { saved=false }
  const journal=readJournal(raw)
  if(arrivals) journal.discipline=arrivals
  return {cells:decode(raw),journal,saved,previousLevel}
}

// The UI deals in journal snapshots. Only this adapter knows the storage
// format, key migration or device storage API.
export type SharedDraft={title:string,place:string,offer:string,deadline?:number}
export interface FavourRepository {
  register(nickname:string):Promise<void>
  load():Promise<{nickname?:string,points?:number,missions:Favour[]}>
  send(draft:SharedDraft):Promise<string>
  act(action:Extract<FavourAction,{kind:'favour'}>):Promise<void>
  block(fid:string):Promise<void>
  report(fid:string,reason:string):Promise<void>
  erase():Promise<void>
  preview(code:string):Promise<string>
  claim(code:string):Promise<void>
}

export interface QuestRepository {
  favours?:FavourRepository
  load(now:number):ReturnType<typeof loadProgress>
  save(cells:ReadonlySet<string>,journal:Journal):void
}

export const deviceQuests:QuestRepository={
  load:now=>loadProgress(()=>localStorage,now),
  save:(cells,journal)=>saveProgress(localStorage,encode(cells,journal)),
}

export const trainingKey='sidequest.training.v1'
export function trainingRepository(getStore:()=>Store):QuestRepository {
  return {
    load(now){
      let raw:string|null=null
      let saved=true
      try { raw=migrateProgress(getStore().getItem(trainingKey),now) }
      catch {saved=false}
      return {cells:decode(raw),journal:readJournal(raw),saved,previousLevel:undefined}
    },
    save(cells,journal){getStore().setItem(trainingKey,encode(cells,journal))},
  }
}

export function clearProgress(store:Store) {
  for(const key of [progressKey,trainingKey,legacyKey,'sidequest.cells.z18.v1','sidequest.locationMode','sidequest.introSeen','sidequest.theme'])
    store.removeItem(key)
}
