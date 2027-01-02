import {QueueOverview,TicketClock,TicketTitle} from './QueueOverview';
import {readRetryMs} from './realtime-sync';
import LoadingIndicator from './LoadingIndicator';
import {useEffect,useRef,useState} from 'react';
import {TicketOrderLines} from './KitchenOrderLines';
import SwipeOrderCard from './SwipeOrderCard';
import type {CompletionMotion} from './SwipeOrderCard';
import {takeawayTitle} from './item-fulfillment';
import {supabase} from './supabase';
import {CATALOG_SYNC_MS,LIVE_SYNC_MS} from './sync-policy';

type DrinkTicket={
 id:string;place:string;queued_at:string;done_at:string|null;ordered_by_name:string|null;
 items:{id:string;name:string;qty:number;target_qty:number;note:string;is_takeaway:boolean|null}[];
};
function useDrinkList(history:boolean,enabled:boolean,realtimeReady:boolean,revision:number,manualRevision:number,active:boolean){
 const [tickets,setTickets]=useState<DrinkTicket[]>();
 const [readError,setReadError]=useState(false);
 const lastSettled=useRef<number|null>(null);
 const lastManualRevision=useRef(manualRevision);
 // Generic order events refresh the open Nước screen, not every device's badge.
 const activeRevision=active?revision:0;
 const activeRealtime=active&&realtimeReady;

 useEffect(()=>{
  if(!supabase||!enabled)return;
  const client=supabase;
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>;
  let reading=false,failures=0;
  let manualRefresh=lastManualRevision.current!==manualRevision;
  const visible=()=>document.visibilityState==='visible';
  const read=async()=>{
   if(controller.signal.aborted||reading||!visible())return;
   reading=true;
   manualRefresh=false;
   let healthy=false;
   try{
    const {data,error}=await client.rpc('list_drink_tickets',{p_history:history}).abortSignal(controller.signal);
    if(error||!Array.isArray(data))throw Error('Could not read drink tickets');
    if(!controller.signal.aborted){
     setTickets(data as DrinkTicket[]);
     setReadError(false);
    }
    healthy=true;
   }catch{
    if(!controller.signal.aborted)setReadError(true);
   }finally{
    reading=false;
    if(!controller.signal.aborted){
     lastSettled.current=Date.now();
     lastManualRevision.current=manualRevision;
     failures=healthy?0:failures+1;
     const delay=!active||activeRealtime&&healthy?CATALOG_SYNC_MS:readRetryMs(failures)||LIVE_SYNC_MS;
     if(visible())timer=setTimeout(()=>void read(),delay);
    }
   }
  };
  const resume=(event?:Event)=>{
   clearTimeout(timer);
   if(!visible()||reading)return;
   const last=lastSettled.current,now=Date.now();
   // Returning to a visible tab also queues a Realtime reconciliation. Its
   // revision replaces this fallback, avoiding two consecutive ticket reads.
   const delay=event&&activeRealtime&&!manualRefresh?350:!active&&!manualRefresh&&last!==null&&now>=last?Math.max(0,CATALOG_SYNC_MS-(now-last)):0;
   if(delay)timer=setTimeout(()=>void read(),delay);
   else void read();
  };
  document.addEventListener('visibilitychange',resume);
  resume();
  return()=>{controller.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
 },[enabled,history,active,activeRealtime,activeRevision,manualRevision]);

 return {tickets,readError,setTickets};
}

export default function DrinksPanel({active,online,realtimeReady,revision,manualRevision,useLegacyBadge,onQueueCount}:{
 active:boolean;online:boolean;realtimeReady:boolean;revision:number;manualRevision:number;useLegacyBadge:boolean;onQueueCount:(count:number)=>void;
}){
 const [history,setHistory]=useState(false);
 const [completeError,setCompleteError]=useState(false);
 const [completing,setCompleting]=useState(false);
 const lock=useRef(false),mounted=useRef(false);
 const queue=useDrinkList(false,online&&!completing&&(active||useLegacyBadge),realtimeReady,revision,manualRevision,active);
 const done=useDrinkList(true,active&&history&&online,realtimeReady,revision,manualRevision,active);
 const queueCount=queue.tickets?.length;
 const {tickets,readError}=history?done:queue;

 useEffect(()=>{
  mounted.current=true;
  return()=>{mounted.current=false;};
 },[]);
 useEffect(()=>{
  if(useLegacyBadge&&queueCount!==undefined)onQueueCount(queueCount);
 },[queueCount,useLegacyBadge,onQueueCount]);

 async function complete(ticket:DrinkTicket,beforeRemove?:CompletionMotion){
  if(!supabase||lock.current||!navigator.onLine||history||readError)return false;
  lock.current=true;
  setCompleting(true);
  setCompleteError(false);
  try{
   const {error}=await supabase.rpc('complete_drink_ticket',{
    p_order_id:ticket.id,
    p_items:ticket.items.map(item=>({id:item.id,qty:item.target_qty}))
   });
   if(error)throw error;
   await beforeRemove?.();
   if(mounted.current)queue.setTickets(current=>current?.filter(item=>item.id!==ticket.id));
   return true;
  }catch{
   if(mounted.current)setCompleteError(true);
   return false;
  }finally{
   lock.current=false;
   if(mounted.current)setCompleting(false);
  }
 }

 if(!active)return null;

 return <div className="kitchen-page drinks-page">
  <nav className="kitchen-tabs" aria-label="Phiếu nước">
   <button aria-pressed={!history} disabled={completing} onClick={()=>{setHistory(false);setCompleteError(false);}}>
    Đang làm{queueCount!==undefined? ` (${queueCount})`:''}
   </button>
   <button aria-pressed={history} disabled={completing} onClick={()=>{setHistory(true);setCompleteError(false);}}>Lịch sử</button>
  </nav>
  {readError&&<p role="alert">Chưa đồng bộ được phiếu nước. App sẽ tự thử lại khi có kết nối.</p>}
  {completeError&&<p role="alert">Chưa xác nhận hoàn thành phiếu nước. Bạn có thể bấm Xong hoặc vuốt lại.</p>}
  {!history&&!!tickets?.length&&<p className="visually-hidden drinks-swipe-help" id="drink-swipe-help">Bấm Xong hoặc vuốt ngang để hoàn thành.</p>}
  {!history&&tickets&&<QueueOverview lines={tickets.flatMap(ticket=>ticket.items)}/>}
  <section className="kitchen-grid" aria-label={history?'Phiếu nước đã hoàn thành':'Phiếu nước đang làm'}
   aria-describedby={!history&&tickets?.length?'drink-swipe-help':undefined}>
   {!tickets&&online&&!readError&&<LoadingIndicator label="Đang tải phiếu nước"/>}
   {tickets?.length===0&&!readError&&<p className="drinks-empty">{history?'Chưa có phiếu nước đã hoàn thành.':'Chưa có món nước đang làm.'}</p>}
   {tickets?.map((ticket,index)=>{
    const title=ticket.items.every(item=>item.is_takeaway)?takeawayTitle(ticket.place):ticket.place;
    const time=new Date((history&&ticket.done_at)||ticket.queued_at)
     .toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});
    return <SwipeOrderCard key={ticket.id} disabled={history||!online||readError||completing}
     className={`kitchen-card${!history&&index===0?' first-order':''}`}
     onComplete={beforeRemove=>complete(ticket,beforeRemove)}>
     <div className="order-heading">
      <TicketTitle title={title}/>{history?<span>{time}</span>:<TicketClock at={ticket.queued_at} station="drinks"/>}
     </div>
     <TicketOrderLines showCombo lines={ticket.items} place={ticket.place} orderedBy={ticket.ordered_by_name}/>
     {!history&&<button type="button" className="primary" data-complete-ticket
      aria-label={`Xong phiếu nước ${title}`} disabled={!online||readError||completing}>Xong</button>}
    </SwipeOrderCard>;
   })}
  </section>
 </div>;
}
