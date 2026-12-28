import type { Shared } from './SharedFavours'
import { cell } from '../../core/cells'
import { Destination,type Picker } from './Arrive'
import { useState } from 'react'
import { operations, otherPlayer, type Favour, type FavourAction, type Operation, type Player } from '../../core/favours'
import { favourConfig as config, questConfig } from '../../core/missions.config'
import { rewards } from '../../core/rewards.config'

type Props = {actor:Player,dispatch:(action:FavourAction)=>void}

export function FavourForm({actor,dispatch,sent,picker,shared}:Props & {shared?:Shared,picker:Picker,sent:()=>void}) {
  const [request,setRequest]=useState<string>(config.quickPicks[0])
  const [offer,setOffer]=useState<string>(config.defaultOffer)
  const [error,setError]=useState('')
  return <form className="favour-form" onSubmit={event=>{
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    const deadline=String(fields.get('deadline'))
    if (shared) {
      const place=String(fields.get('place')).trim()
      if (!place) return setError('Enter a place.')
      setError('')
      void shared.send({title:request,place,offer:offer.trim()||config.defaultOffer,
        deadline:deadline?new Date(deadline).getTime():undefined},sent)
      return
    }
    if (!picker.place) return setError('Choose a place.')
    try {
      dispatch({kind:'send',actor,draft:{id:crypto.randomUUID(),title:request,
        place:picker.place.name.slice(0,config.placeLimit),hex:cell(...picker.place.point),offer,deadline:deadline?new Date(deadline).getTime():undefined}})
      sent()
    } catch(e) { setError((e as Error).message) }
  }}>
    {shared?<p>Share a private invite with one helper.</p>:<p>For {otherPlayer(actor)} · On this device only</p>}
    {!shared && !import.meta.env.DEV && <small>Replies are available only in the development simulator. No message will be sent.</small>}
    <div className="quick-picks">{config.quickPicks.map(pick=>
      <button type="button" key={pick} aria-pressed={pick==='Custom'?!config.quickPicks.some(p=>p!=='Custom' && p===request):request===pick}
        onClick={e=>{
          setRequest(pick==='Custom'?'':pick)
          if (pick==='Custom') e.currentTarget.form?.querySelector('input')?.focus()
        }}>{pick}</button>)}</div>
    <label>Request<input required maxLength={questConfig.titleLimit} value={request}
      onChange={e=>setRequest(e.target.value)}/></label>
    {shared?<label>Place · text only<input required name="place" autoComplete="off" maxLength={config.placeLimit}
      placeholder="Main library entrance"/><small>Use a place name. Do not enter coordinates.</small></label>:<>
    <Destination {...picker}/>
    <small>The sender gets an in-app notice when the helper reaches this hex after accepting.</small></>}
    <label>Deadline · optional, local time<input name="deadline" type="datetime-local"/></label>
    <label>Offered in return<input value={offer} placeholder={config.defaultOffer} maxLength={config.offerLimit}
      onChange={e=>setOffer(e.target.value)}/></label>
    <small>Confirm delivery to give {shared?"your helper":otherPlayer(actor)} {rewards.favour} Connection Points and an IOU. Declining is free.</small>
    {error && <p role="alert">{error}</p>}
    {shared?.error && <p role="alert">{shared.error}</p>}
    <button disabled={shared?shared.busy:!picker.place}>Send favour</button>
  </form>
}

const labels:Record<Operation,string>={
  accept:'Accept',decline:'Decline',counter:'Counter',cancel:'Cancel favour',
  deliver:'Mark delivered',confirm:'Confirm delivery',redeem:'Mark redeemed',
}
const phases:Record<Favour['phase'],string>={
  sent:'Sent',accepted:'Accepted',countered:'Counter-offer',delivered:'Delivered',
  confirmed:'Confirmed',declined:'Declined',expired:'Expired',cancelled:'Cancelled',
}

export function FavourCard({actor,dispatch,f,now,iou,show,shared}:Props & {shared?:Shared,show:(hex:string)=>void,f:Favour,now:number,iou:boolean}) {
  const [reporting,setReporting]=useState(false)
  const [editing,setEditing]=useState(false)
  const [offer,setOffer]=useState('')
  const label=(player:Player)=>player==='Alex' && shared?(f.peer??'Unclaimed'):player
  const actions=operations(f,actor)
  const overdue=f.phase==='accepted' && f.deadline!==undefined && now>f.deadline
  return <article className="favour-card">
    <small>{label(f.sender)} → {label(f.helper)} · {phases[f.phase]}{f.late && ' · Fashionably late'}</small>
    <h3>{f.title}</h3>
    {f.reached && actor===f.sender && <b role="status">{f.helper} reached the destination hex.</b>}
    {f.place && <div>{f.place}</div>}
    {f.hex && <button className="quiet" onClick={()=>show(f.hex!)}>Show hex</button>}
    {f.deadline!==undefined && f.status==='active' && <small>By {new Date(f.deadline).toLocaleString()}</small>}
    <div className="promise">{f.phase==='confirmed'?'IOU':'In return'} · <b>{f.offer}</b></div>
    {f.phase==='countered' && <div>Proposed instead · <b>{f.counter}</b></div>}
    {f.phase==='confirmed' && <small>{label(f.helper)} earned {f.reward} Connection Points · {f.redeemed?'Redeemed':'Unredeemed'}</small>}
    {f.phase==='declined' && <small>No points lost.</small>}
    {overdue && <small>Late delivery is still welcome.</small>}
    {f.phase==='delivered' && actor===f.helper && <small>Waiting for {label(f.sender)} to confirm.</small>}
    {editing && actions.includes('counter') ? <form onSubmit={event=>{
      event.preventDefault()
      if (!offer.trim()) return
      dispatch({kind:'favour',actor,id:f.id,operation:'counter',offer})
      setEditing(false)
    }}>
      <label>One counter-offer<input required autoFocus value={offer} maxLength={config.offerLimit}
        onChange={e=>setOffer(e.target.value)} placeholder="What would you like in return?"/></label>
      <div className="favour-actions"><button disabled={shared?.busy||!offer.trim()}>Send counter</button>
        <button type="button" className="quiet" onClick={()=>setEditing(false)}>Back</button></div>
    </form> : <div className="favour-actions">{actions.map(operation=>
      <button key={operation} disabled={shared?.busy} className={['cancel','decline','counter'].includes(operation)?'quiet':''}
        onClick={()=>operation==='counter'?setEditing(true):dispatch({kind:'favour',actor,id:f.id,operation})}>
        {labels[operation]}{f.phase==='countered' && operation!=='cancel'?' counter':''}
      </button>)}</div>}
    {shared && f.peer!==undefined && <>
      <div className="favour-actions">
        <button className="quiet" disabled={shared.busy} onClick={()=>{
          if(confirm('Block future Favours with '+f.peer+'? Existing Favours stay available.')) void shared.block(f.id)
        }}>Block</button>
        <button className="quiet" onClick={()=>setReporting(!reporting)}>{reporting?'Cancel report':'Report'}</button>
      </div>
      {reporting && <form onSubmit={e=>{
        e.preventDefault()
        void shared.report(f.id,String(new FormData(e.currentTarget).get('reason')))
        setReporting(false)
      }}>
        <label>Reason<select name="reason">{['Spam','Harassment','Unsafe request','Other'].map(reason=>
          <option key={reason}>{reason}</option>)}</select></label>
        <button disabled={shared.busy}>Submit report</button>
      </form>}
    </>}
    {iou && f.redeemed && <small>✓ This IOU has been used.</small>}
  </article>
}
