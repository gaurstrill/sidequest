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
  try {
    const store=getStore()
    const current=store.getItem(progressKey)
    raw=migrateProgress(current ?? store.getItem(legacyKey),now)
    if (raw!==current || store.getItem(legacyKey)!==null) saveProgress(store,raw)
  } catch { saved=false }
  return {cells:decode(raw),journal:readJournal(raw),saved}
}

// The UI deals in journal snapshots. Only this adapter knows the storage
// format, key migration or device storage API.
export interface QuestRepository {
  load(now:number):ReturnType<typeof loadProgress>
  save(cells:ReadonlySet<string>,journal:Journal):void
}

export const deviceQuests:QuestRepository={
  load:now=>loadProgress(()=>localStorage,now),
  save:(cells,journal)=>saveProgress(localStorage,encode(cells,journal)),
}
