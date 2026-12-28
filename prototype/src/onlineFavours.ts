import { sharedText } from '../../core/favours.ts'
import { createClient } from '@supabase/supabase-js'
import type { Favour, FavourAction } from '../../core/favours.ts'
import type { FavourRepository, SharedDraft } from './questStorage.ts'

type Row={
  id:string, sender:string, helper:string|null, sender_name:string, helper_name:string|null,
  title:string, place:string|null, deadline:string|null, offer:string, counter:string|null,
  phase:Favour['phase'], points:number, late:boolean, redeemed:boolean
}

// Reuse the existing two-role model. The second role is displayed with the actual nickname.
// The database independently resolves the actor from the access token.
export function fromRow(row:Row, user:string):Favour {
  if (user!==row.sender && user!==row.helper) throw Error('Favour unavailable.')
  const mine=user===row.sender
  const {phase}=row
  const state=phase==='confirmed'?{phase,status:'completed' as const}:
    phase==='expired'||phase==='cancelled'||phase==='declined'?{phase,status:phase}:
      {phase,status:'active' as const}
  return {type:'favour',id:row.id,title:row.title,offer:row.offer,counter:row.counter??undefined,
    sender:mine?'You':'Alex',helper:mine?'Alex':'You',peer:mine?row.helper_name??undefined:row.sender_name,
    reward:row.points,late:row.late,redeemed:row.redeemed,place:row.place??undefined,
    deadline:row.deadline?Date.parse(row.deadline):undefined,...state}
}

// Explicit allowlist. Never serialize a quest, journal, map selection or GPS reading.
export function sendFields(d:SharedDraft) {
  return {title:sharedText(d.title),place:sharedText(d.place),offer:sharedText(d.offer),
    deadline:d.deadline===undefined?null:new Date(d.deadline).toISOString()}
}

function inviteCode(value:string) {
  if(!/^[0-9a-f]{64}$/.test(value)) throw Error('Invalid invite.')
  return value
}

export function connect(url:string,key:string):FavourRepository {
  if (!key.startsWith('sb_publishable_')) throw Error('Expected a Supabase publishable key.')
  const db=createClient(url,key,{auth:{detectSessionInUrl:false}})
  async function rpc(name:string,args:Record<string,unknown>={}) {
    const {data,error}=await db.rpc(name,args)
    if(error) throw Error(error.code==='P0001'?error.message:'Could not sync Favours. Check your connection and setup.')
    return data as string|null
  }
  async function session() {
    const {data,error}=await db.auth.getSession()
    if(error) throw Error('Could not restore your session.')
    return data.session
  }
  return {
    async register(nickname){
      if (!await session()) {
        const {error}=await db.auth.signInAnonymously()
        if (error) throw Error('Anonymous sign-in failed. Check your connection and Supabase settings.')
      }
      await rpc('sq_register',{nickname:sharedText(nickname)})
    },
    async load(){
      const current=await session()
      if (!current) return {missions:[]}
      const nickname=await rpc('sq_refresh')
      if (!nickname) return {missions:[]}
      const missions:Favour[]=[]
      for (let offset=0;;) {
        const {data,error}=await db.from('favours').select('*').order('id').range(offset,offset+499)
        if (error) throw Error('Could not load Favours.')
        if (!data.length) break
        missions.push(...data.map(row=>fromRow(row as Row,current.user.id)))
        offset+=data.length
      }
      return {nickname,missions,points:Number(await rpc('sq_balance'))}
    },
    async send(draft){
      const code=await rpc('sq_send',sendFields(draft))
      if(!code) throw Error('No invite returned.')
      return code
    },
    async act({id,operation,offer}:Extract<FavourAction,{kind:'favour'}>){
      await rpc('sq_act',{fid:id,op:operation,proposed:offer?sharedText(offer):null})
    },
    async block(fid){await rpc('sq_block',{fid})},
    async report(fid,reason){await rpc('sq_report',{fid,reason})},
    async erase(){
      if(!await session()) return
      await rpc('sq_delete_me')
      const {error}=await db.auth.signOut({scope:'local'})
      if(error) throw Error('Online data deleted. Retry to finish clearing this browser.')
    },
    async preview(code){return (await rpc('sq_preview',{code:inviteCode(code)}))!},
    async claim(code){await rpc('sq_claim',{code:inviteCode(code)})},
  }
}
