import {useEffect,useState} from 'react'

export type Page='map'|'list'|'form'|'pick'|'new'|'explore'|'favour'|'arrive'|'me'|'settings'
export type View={page:Page,detail?:string}
export type Go=(page:Page,detail?:string)=>void
export function useScreens(invite:boolean) {
  const [view,set]=useState<View>({page:invite?'list':'map'})
  useEffect(()=>{
    history.replaceState({view},'')
    function pop(e:PopStateEvent){set(e.state?.view??{page:'map'})}
    function escape(e:KeyboardEvent){
      if(e.key!=='Escape'||document.querySelector('dialog:modal'))return
      if(history.state?.depth)history.back()
      else if(history.state?.view?.page!=='map')go('map')
    }
    window.addEventListener('popstate',pop)
    window.addEventListener('keydown',escape)
    return ()=>{window.removeEventListener('popstate',pop);window.removeEventListener('keydown',escape)}
  },[])
  function go(page:Page,detail?:string){
    const next={page,detail}
    if(history.state?.view?.page===page && history.state.view.detail===detail)return
    const old=history.state?.view
    const depth=history.state?.depth??0
    if((old?.page==='pick'&&page==='form')||(old?.detail==='picking'&&old.page===page)){
      history.back()
      return
    }
    if(old?.page===page&&old.detail&&!detail&&depth){
      history.replaceState({view:next,depth},'')
    }else history.pushState({view:next,depth:depth+1},'')
    set(next)
  }
  useEffect(()=>{
    const panel=document.querySelector<HTMLElement>('.screen[open]')
    if(panel){panel.scrollTop=0;panel.focus({preventScroll:true})}
  },[view.page])
  return {view,go}
}
