import type { Level } from '../../core/accuracy.config'
import type { Mode } from './locationMode'

export type SignalState='Finding'|'Blocked'|'Lost'|{level:Level,metres:number}
const bars:Record<Level,number>={Excellent:4,Good:3,Moderate:2,Low:1,Poor:0}

export function Signal({mode,value}:{mode:Mode,value:SignalState}){
  const fix=typeof value==='object'?value:undefined
  const label=mode==='simulated'?'Simulated':mode==='paused'?'GPS off':typeof value==='string'?value:value.level
  const count=fix?bars[fix.level]:0
  const text=label+(fix?' · ±'+fix.metres+' m':'')
  return <div className="signal" role="status" aria-label={text}>
    <span aria-hidden="true">{[1,2,3,4].map(n=><i key={n} data-lit={n<=count} style={{height:3+n*3}}/>)}</span>
    {text}
  </div>
}
