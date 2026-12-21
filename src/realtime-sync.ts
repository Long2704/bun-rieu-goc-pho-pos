export const isSessionId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
import type {SupabaseClient} from '@supabase/supabase-js';
// Only automatic read failures back off. A busy writer has its own short retry.
export function readRetryMs(failures:number){
 const delays=[5000,10000,20000,30000,60000];
 return delays[Math.min(failures,delays.length)-1]??0;
}
export function readWaitMs({count,at}:{count:number;at:number},now=Date.now()){
 const elapsed=now-at;
 return elapsed<0?0:Math.max(0,readRetryMs(count)-elapsed);
}
export type SyncKind='orders'|'catalog'|'images';
export type RealtimeStatus=Record<SyncKind,boolean>;
export const emptyRealtimeStatus=():RealtimeStatus=>({orders:false,catalog:false,images:false});
// Invalidations never carry business data. An event during a fetch stays dirty
// and causes a follow-up fetch; messages are not financial confirmations.
export function startRealtimeSync(client:SupabaseClient,images:boolean,options:{
 invalidate:(kinds:ReadonlySet<SyncKind>,sessionIds?:readonly string[])=>Promise<boolean|'busy'>;
 readWait?:()=>number;
 status:(status:RealtimeStatus)=>void;
}){
 let failures=0,failedAt=0;
 let active=true,running=false,timer:ReturnType<typeof setTimeout>|undefined;
 const ready=emptyRealtimeStatus(),dirty=new Set<SyncKind>(),sessions=new Set<string>();let fullOrders=false;
 const visible=()=>(typeof document==='undefined'||document.visibilityState==='visible') && (typeof navigator==='undefined'||navigator.onLine!==false);
 const schedule=(delay=180)=>{if(active&&visible()&&!timer&&!running)timer=setTimeout(()=>{timer=undefined;void flush();},delay);};
 const flush=async()=>{
  if(!active||!visible()||running||!dirty.size)return;
  // Keep queued changes through reconnects. Polling and realtime share the read cooldown.
  const wait=options.readWait?.()??readWaitMs({count:failures,at:failedAt});
  if(wait>0){schedule(wait);return;}
  const batch=new Set(dirty),scope=fullOrders?undefined:[...sessions];dirty.clear();sessions.clear();fullOrders=false;running=true;let ok=false,retryDelay=5000;
  try{const result=await options.invalidate(batch,scope);ok=result===true;if(result==='busy')retryDelay=180;}catch{/* Retain dirty work, fallback polling also recovers. */}
  finally{
   if(ok) failures=0;
   else if(retryDelay!==180){failedAt=Date.now();retryDelay=readRetryMs(++failures);}
   running=false;if(active){if(!ok){batch.forEach(kind=>dirty.add(kind));if(batch.has('orders')){if(scope===undefined)fullOrders=true;else scope.forEach(id=>sessions.add(id));}}if(sessions.size>30){fullOrders=true;sessions.clear();}if(dirty.size)schedule(ok?180:retryDelay);}}
 };
 const enqueue=(kind:SyncKind,payload?:unknown)=>{if(active){
  dirty.add(kind);
  if(kind==='orders'){
   const data=payload as {version?:unknown;session_id?:unknown}|undefined;
   if(!fullOrders&&data?.version===2&&isSessionId(data.session_id))sessions.add(data.session_id);
   else {fullOrders=true;sessions.clear();}
   if(sessions.size>30){fullOrders=true;sessions.clear();}
  }
  schedule();
 }};
 const kinds:SyncKind[]=images?['orders','catalog','images']:['orders','catalog'];
 const channels=kinds.map(kind=>client.channel(`pos:${kind}`,{config:{private:true}})
  .on('broadcast',{event:'invalidate'},message=>enqueue(kind,message?.payload))
  .subscribe(status=>{
   if(!active)return;
   ready[kind]=status==='SUBSCRIBED';options.status({...ready});
   // Read after every join, including rejoin, to cover changes while disconnected.
   if(status==='SUBSCRIBED')enqueue(kind);
  }));
 const resume=()=>{
  if(timer)clearTimeout(timer);
  timer=undefined;
  if(!visible())return;
  enqueue('orders');
  enqueue('catalog');
 };
 if(typeof document!=='undefined')document.addEventListener('visibilitychange',resume);
 if(typeof window!=='undefined')window.addEventListener('online',resume);
 return()=>{if(typeof window!=='undefined')window.removeEventListener('online',resume);if(typeof document!=='undefined')document.removeEventListener('visibilitychange',resume);active=false;if(timer)clearTimeout(timer);dirty.clear();channels.forEach(channel=>{void client.removeChannel(channel);});};
}
