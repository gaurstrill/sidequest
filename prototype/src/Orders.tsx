import {orders,today,allPaid} from '../../core/dispatch'
import {dispatchConfig as rules} from '../../core/rewards.config'
import type {useJournal} from './Missions'
import type {Go} from './screens'
export function Orders({model,detail,go}:{model:ReturnType<typeof useJournal>,detail?:string,go:Go}){
  const day=model.journal.dispatch??today(Date.now())
  return <>
    <h3>Today <small>{Object.keys(day.paid).length} / 3</small></h3>
    {orders(day).map(({kind,goal,title})=>{
      const paid=day.paid[kind]
      const toggle=()=>go('list',detail===kind?undefined:kind)
      function act(action:'reportOrder'|'swap'){
        model.dispatch({kind:action,order:kind,date:day.date})
        toggle()
      }
      return <div key={kind}>
        <button className="item" aria-expanded={detail===kind} onClick={toggle}>
          <i>{paid?'✓':kind==='Explore'?'◎':kind==='Routine'?'◷':'⌂'}</i>
          <span>{title}<small>{kind}{kind==='Explore'?' · '+day.explored+'/'+goal:''} · {paid?'Earned '+paid:kind==='Indoor'?rules.reported:rules.verified} RP</small></span>
        </button>
        {detail===kind&&<article>{paid?'Paid today':<>
          <p>{kind==='Routine'?'Complete an Arrive quest or report it yourself.':kind==='Indoor'?'Mark this done when you finish.':'Only new hexes count. Stay in safe public areas.'}</p>
          <nav>{kind==='Explore'?<button onClick={()=>go('map')}>Show on map</button>:<button onClick={()=>act('reportOrder')}>Done · +{rules.reported} RP</button>}
          {!day.swapped&&<button onClick={()=>act('swap')}>Swap</button>}</nav></>}</article>}
      </div>
    })}
    <p>{allPaid(day)?'Bonus paid':'Finish all three'} · +{rules.bonus} RP · Resets at midnight</p>
  </>
}
