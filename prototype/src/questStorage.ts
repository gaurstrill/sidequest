import { decode, legacyKey, migrateProgress, progressKey, readJournal } from '../../core/progress.ts'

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
