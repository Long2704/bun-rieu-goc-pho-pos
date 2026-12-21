import {useSyncExternalStore} from 'react';

// One local clock for all mounted table counters. Never polls the server.
const listeners=new Set<()=>void>();
let now=Date.now(),timer:ReturnType<typeof setInterval>|undefined;

function update(){now=Date.now();for(const listener of listeners)listener();}
function stop(){if(timer!==undefined){clearInterval(timer);timer=undefined;}}
function visible(){
 stop();
 if(document.visibilityState!=='hidden'){
  update();timer=setInterval(update,1000);
 }
}
function subscribe(listener:()=>void){
 listeners.add(listener);
 if(listeners.size===1){document.addEventListener('visibilitychange',visible);visible();}
 return()=>{listeners.delete(listener);if(!listeners.size){stop();document.removeEventListener('visibilitychange',visible);}};
}
// React only renders when the displayed value changes, even with a shared 1s tick.
const identity=(time:number)=>time;
export default function useVisibleClock(select:(time:number)=>number=identity){
 const snapshot=()=>select(now);
 return useSyncExternalStore(subscribe,snapshot,snapshot);
}
