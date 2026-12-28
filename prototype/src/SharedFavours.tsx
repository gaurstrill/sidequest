import { useEffect, useRef, useState } from 'react'
import type { FavourAction } from '../../core/favours'
import type { FavourRepository, SharedDraft } from './questStorage'
import { inviteLink, whatsapp } from './invites'

export function useSharedFavours(api?:FavourRepository) {
  const [profile,setProfile]=useState<Awaited<ReturnType<FavourRepository['load']>>>({missions:[]})
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [invite,setInvite]=useState('')
  const [notice,setNotice]=useState('')
  const [tell,setTell]=useState(false)
  const [incoming,setIncoming]=useState(()=>location.hash.startsWith('#invite=')?location.hash.slice(8):undefined)
  const [sender,setSender]=useState('')
  const running=useRef(false)
  function dismiss(){
    if(incoming!==undefined) history.replaceState(null,'',inviteLink(location.href))
    setIncoming(undefined);setSender('');setError('')
  }
  async function run(action?:(server:FavourRepository)=>Promise<void>) {
    if(!api||running.current) return
    running.current=true
    setBusy(true);setError('')
    try {
      if(action) {setNotice('');setTell(false);await action(api)}
      setProfile(await api.load())
    } catch(e) {
      setError(e instanceof Error?e.message:'Unable to sync Favours.')
    } finally {
      setBusy(false)
      running.current=false
    }
  }
  useEffect(()=>{
    const refresh=()=>{
      if(document.visibilityState==='hidden')return
      void run(incoming===undefined?undefined:async server=>setSender(await server.preview(incoming)))
    }
    refresh()
    window.addEventListener('focus',refresh)
    window.addEventListener('pageshow',refresh)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      window.removeEventListener('focus',refresh)
      window.removeEventListener('pageshow',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[api,incoming])
  return {...profile,busy,error,invite,notice,tell,incoming,sender,dismiss,clear:()=>setInvite(''),
    refresh:()=>run(), register:(nickname:string)=>run(server=>server.register(nickname)),
    claim:(name:string)=>run(async server=>{
      if(incoming===undefined||!sender)return
      if(!profile.nickname) await server.register(name)
      await server.claim(incoming)
      dismiss();setNotice('Favour added to Active.');setTell(true)
    }),
    send:(draft:SharedDraft,sent:()=>void)=>run(async server=>{
      setInvite(await server.send(draft));sent()
    }),
    dispatch:(action:FavourAction)=>{
      if(action.kind==='favour') void run(async server=>{
        await server.act(action)
        setInvite('');setTell(true)
        setNotice(action.operation==='confirm'?'Quest passed! Helper credited.':'Favour updated.')
      })
    },
    block:(id:string)=>run(async server=>{
      await server.block(id);setNotice('Blocked. You can no longer exchange new Favours.')
    }),
    report:(id:string,reason:string)=>run(async server=>{
      await server.report(id,reason);setNotice('Report received. Thank you.')
    }),
    async erase(){
      if(!api)return
      if(running.current) throw Error('Please wait for sync to finish and try again.')
      running.current=true
      try {
        await api.erase()
        setProfile({missions:[]});setInvite('');setNotice('');setTell(false);dismiss()
      } finally {running.current=false}
    }}
}

export type Shared=ReturnType<typeof useSharedFavours>
export function SharedPanel({shared:s}:{shared:Shared}) {
  const arriving=s.incoming!==undefined
  const [copied,setCopied]=useState(false)
  useEffect(()=>setCopied(false),[s.invite])
  return <div className="shared-panel">
    {arriving && <div className="promise">
      <h3>{s.sender?s.sender+' sent you a Favour':'Private invitation'}</h3>
      <small>No location required. Only open invitations you trust.</small>
      <button className="quiet" disabled={s.busy} onClick={s.dismiss}>Dismiss invitation</button>
    </div>}
    {(!s.nickname||arriving) && (!arriving||s.sender)?<form onSubmit={e=>{
      e.preventDefault()
      const name=String(new FormData(e.currentTarget).get('nickname')??'').trim()
      if(!s.nickname&&!name)return
      void (arriving?s.claim(name):s.register(name))
    }}>
      {!s.nickname && <>
        <label>Nickname<input required name="nickname" maxLength={32} autoComplete="off"/></label>
        <small>Anonymous sign-in. Clearing browser data loses access to your Favours, Connection Points and IOUs.</small>
      </>}
      <button disabled={s.busy}>{arriving?'See quest':'Continue with nickname'}</button>
    </form>:!arriving&&<div className="quest-balance"><b>{s.nickname}</b>
      <button type="button" className="quiet" disabled={s.busy} onClick={s.refresh}>Refresh</button></div>}
    {s.invite && <div className="promise">
      <a className="share" href={whatsapp(location.href,s.invite)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
      <small>Anyone with this link can claim it once. Expires in 48 hours or at the deadline. Copy before leaving.</small>
      <input aria-label="Private invite link" readOnly value={inviteLink(location.href,s.invite)} onFocus={e=>e.target.select()}/>
      <div className="favour-actions">
        <button onClick={async()=>{
          try{await navigator.clipboard.writeText(inviteLink(location.href,s.invite));setCopied(true)}
          catch{window.alert('Select and copy the link above.')}
        }}>{copied?'Copied':'Copy link'}</button>
        <button className="quiet" onClick={s.clear}>Dismiss</button>
      </div>
    </div>}
    {s.notice && <p role="status">{s.notice}</p>}
    {s.tell && <a className="share" href={whatsapp(location.href)} target="_blank" rel="noreferrer">Tell them on WhatsApp</a>}
    {s.error && <p role="alert">{s.error}</p>}
  </div>
}
