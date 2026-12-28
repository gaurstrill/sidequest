import { useEffect, useRef, useState } from 'react'
import type { Favour, FavourAction } from '../../core/favours'
import type { FavourRepository, SharedDraft } from './questStorage'

export function useSharedFavours(api?:FavourRepository) {
  const [profile,setProfile]=useState<{nickname?:string,missions:Favour[]}>({missions:[]})
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [invite,setInvite]=useState('')
  const running=useRef(false)
  async function run(action?:(server:FavourRepository)=>Promise<void>) {
    if(!api||running.current) return
    running.current=true
    setBusy(true);setError('')
    try {
      await action?.(api)
      setProfile(await api.load())
    } catch(e) {
      setError(e instanceof Error?e.message:'Unable to sync Favours.')
    } finally {
      setBusy(false)
      running.current=false
    }
  }
  useEffect(()=>{void run()},[api])
  return {...profile,busy,error,invite,clear:()=>setInvite(''),
    refresh:()=>run(), register:(nickname:string)=>run(server=>server.register(nickname)),
    claim:(code:string)=>run(server=>server.claim(code)),
    send:(draft:SharedDraft,sent:()=>void)=>run(async server=>{
      const code=await server.send(draft)
      setInvite(code)
      sent()
    }),
    dispatch:(action:FavourAction)=>{
      if(action.kind==='favour') void run(server=>server.act(action))
    }}
}

export type Shared=ReturnType<typeof useSharedFavours>
export function SharedPanel({shared:s}:{shared:Shared}) {
  return <div className="shared-panel">
    {!s.nickname?<form onSubmit={e=>{
      e.preventDefault()
      const name=String(new FormData(e.currentTarget).get('nickname')).trim()
      if(name) void s.register(name)
    }}>
      <label>Nickname<input required name="nickname" maxLength={32} autoComplete="off"/></label>
      <small>Anonymous sign-in. Clearing browser data loses access to your Favours, Connection Points and IOUs.</small>
      <button disabled={s.busy}>Continue with nickname</button>
    </form>:<>
      <div className="quest-balance"><b>{s.nickname}</b>
        <button type="button" className="quiet" disabled={s.busy} onClick={s.refresh}>Refresh</button></div>
      {s.invite && <>
        <label>Private invite code · copy before leaving
          <input readOnly value={s.invite} onFocus={e=>e.target.select()}/></label>
        <button className="quiet" onClick={s.clear}>Dismiss code</button>
      </>}
      {import.meta.env.DEV && <details><summary>Test an invite code</summary>
        <form onSubmit={e=>{
          e.preventDefault()
          void s.claim(String(new FormData(e.currentTarget).get('code')).trim())
        }}>
          <label>Single-use code<input required name="code" autoComplete="off"/></label>
          <button disabled={s.busy}>See quest</button>
        </form>
      </details>}
    </>}
    {s.error && <p role="alert">{s.error}</p>}
  </div>
}
