import {useLayoutEffect,useRef} from 'react';

// Keep offsets in this component only. The mobile layout can scroll the document
// while the desktop layout uses an inner pane.
export default function useScrollMemory(selector:string,active:boolean,key:string,scope:string){
 const capture=useRef<(()=>void)|null>(null);
 const positions=useRef(new Map<string,number>());
 useLayoutEffect(()=>{positions.current.clear();},[scope]);
 useLayoutEffect(()=>{
  if(!active)return;
  let node=document.querySelector<HTMLElement>(selector);
  if(!node)return;
  while(node && node!==document.body && !/^(auto|scroll)$/.test(getComputedStyle(node).overflowY))node=node.parentElement;
  const scroller=node && node!==document.body?node:document.scrollingElement;
  if(!scroller)return;
  const target=scroller===document.scrollingElement?window:scroller;
  const remember=()=>positions.current.set(key,scroller.scrollTop);
  scroller.scrollTop=positions.current.get(key)??0;
  capture.current=remember;
  target.addEventListener('scroll',remember,{passive:true});
  return ()=>{capture.current=null;target.removeEventListener('scroll',remember);};
 },[selector,active,key,scope]);
 return ()=>capture.current?.();
}
